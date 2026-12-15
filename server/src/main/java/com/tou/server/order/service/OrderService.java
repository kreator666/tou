package com.tou.server.order.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.audit.service.AuditService;
import com.tou.server.card.entity.CardWriteTask;
import com.tou.server.card.entity.PhysicalCard;
import com.tou.server.card.mapper.CardWriteTaskMapper;
import com.tou.server.card.mapper.PhysicalCardMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.PageResult;
import com.tou.server.common.PublicTokenGenerator;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.config.service.ConfigService;
import com.tou.server.design.entity.CardDesign;
import com.tou.server.design.service.DesignService;
import com.tou.server.order.entity.Aftersale;
import com.tou.server.order.entity.Orders;
import com.tou.server.order.entity.PaymentRecord;
import com.tou.server.order.mapper.AftersaleMapper;
import com.tou.server.order.mapper.OrdersMapper;
import com.tou.server.order.mapper.PaymentRecordMapper;
import com.tou.server.product.entity.ProductSku;
import com.tou.server.product.mapper.ProductSkuMapper;
import com.tou.server.product.service.ProductSkuService;
import com.tou.server.profile.entity.Profile;
import com.tou.server.profile.service.ProfileService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 订单服务：服务端按 SKU 计价（ADR-005）+ 设计快照冻结 + 模拟支付（ADR-003 出厂前写卡）
 */
@Service
public class OrderService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final OrdersMapper ordersMapper;
    private final PaymentRecordMapper paymentMapper;
    private final PhysicalCardMapper cardMapper;
    private final CardWriteTaskMapper writeTaskMapper;
    private final AftersaleMapper aftersaleMapper;
    private final DesignService designService;
    private final ProfileService profileService;
    private final ConfigService configService;
    private final ProductSkuMapper productSkuMapper;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    public OrderService(OrdersMapper ordersMapper, PaymentRecordMapper paymentMapper,
                        PhysicalCardMapper cardMapper, CardWriteTaskMapper writeTaskMapper,
                        AftersaleMapper aftersaleMapper, DesignService designService,
                        ProfileService profileService, ConfigService configService,
                        ProductSkuMapper productSkuMapper,
                        AuditService auditService, ObjectMapper objectMapper) {
        this.ordersMapper = ordersMapper;
        this.paymentMapper = paymentMapper;
        this.cardMapper = cardMapper;
        this.writeTaskMapper = writeTaskMapper;
        this.aftersaleMapper = aftersaleMapper;
        this.designService = designService;
        this.profileService = profileService;
        this.configService = configService;
        this.productSkuMapper = productSkuMapper;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    /**
     * 下单：服务端按 product_sku 当时单价计价（未传 sku 默认 pvc-frost，兼容旧值 standard 回退 sys_config），冻结设计快照。
     * body: {design_id, sku?, qty, shipping_address:{receiver,phone,region,detail}}
     */
    @Transactional
    public Map<String, Object> create(Long userId, Map<String, Object> body) {
        Long designId = body.get("design_id") != null
                ? Long.valueOf(String.valueOf(body.get("design_id"))) : null;
        if (designId == null) {
            throw new BizException(400, "design_id 不能为空");
        }
        int qty = parseQty(body.get("qty"));
        if (qty < 1 || qty > 9999) {
            throw new BizException(400, "数量须在 1-9999 之间");
        }
        CardDesign design = designService.mustGet(designId, userId);

        String skuId = body.get("sku") != null && !String.valueOf(body.get("sku")).isBlank()
                ? String.valueOf(body.get("sku")).trim() : "pvc-frost";
        BigDecimal unitPrice = resolveUnitPrice(skuId);
        BigDecimal freight = configService.getDecimal("freight", "8.00");
        BigDecimal amount = unitPrice.multiply(BigDecimal.valueOf(qty));

        Orders order = new Orders();
        order.setOrderNo(genOrderNo());
        order.setUserId(userId);
        order.setDesignId(designId);
        order.setSku(skuId);
        order.setQty(qty);
        order.setAmount(amount);
        order.setFreight(freight);
        order.setPaymentStatus("待支付");
        order.setFulfillmentStatus("待支付");
        order.setDesignSnapshot(buildDesignSnapshot(design));
        order.setShippingAddress(maskAddress(body.get("shipping_address")));
        ordersMapper.insert(order);

        auditService.log(SecurityUtils.actor(), "order.create", "order:" + order.getOrderId(),
                "{\"order_no\":\"" + order.getOrderNo() + "\",\"amount\":" + amount + "}");
        return toView(order);
    }

    /**
     * dev 模拟支付成功：payment_status→已支付，fulfillment→待审核；
     * 生成 payment_record + physical_card（新 public_token）+ card_write_task（ADR-003 出厂前写卡）。
     * TODO(正式环境)：微信支付——下单返回 prepay 参数，支付结果以 /api/pay/wechat/notify 回调为准。
     */
    @Transactional
    public Map<String, Object> mockPay(Long userId, Long orderId) {
        Orders order = mustGet(orderId, userId);
        if (!"待支付".equals(order.getPaymentStatus())) {
            throw new BizException(400, "订单当前状态不可支付");
        }
        BigDecimal total = order.getAmount().add(order.getFreight());
        order.setPaymentStatus("已支付");
        order.setFulfillmentStatus("待审核");
        order.setUpdatedAt(LocalDateTime.now());
        ordersMapper.updateById(order);

        // 支付流水
        PaymentRecord record = new PaymentRecord();
        record.setOrderId(orderId);
        record.setChannel("MOCK");
        record.setTradeNo("MOCK" + System.currentTimeMillis());
        record.setAmount(total);
        record.setStatus("成功");
        record.setCallbackRaw("{\"mock\":true}");
        paymentMapper.insert(record);

        // 生成实体卡：新 public_token（128bit base62）
        // ADR-008：出厂自动绑定下单用户的默认名片并置 active——收卡即碰即用，不再手动激活
        PhysicalCard card = new PhysicalCard();
        card.setCardNo(genCardNo());
        card.setOrderId(orderId);
        card.setPublicToken(PublicTokenGenerator.generate());
        card.setNdefVersion("NTAG213");
        Profile bindProfile = profileService.getMineEntity(userId);
        if (bindProfile != null) {
            card.setProfileId(bindProfile.getProfileId());
            card.setActivationStatus("active");
        } else {
            // 极端情况：下单时无名片（下单流程要求先建名片，此分支仅兜底），保留出厂中间态
            card.setActivationStatus("inactive");
        }
        cardMapper.insert(card);

        // 写卡任务：URI 记录 + 可选 Text 记录（NTAG213 容量内）
        CardWriteTask task = new CardWriteTask();
        task.setOrderId(orderId);
        task.setCardId(card.getCardId());
        task.setWritePayload(buildWritePayload(order.getUserId(), card.getPublicToken()));
        task.setStatus("待写入");
        writeTaskMapper.insert(task);

        auditService.log(SecurityUtils.actor(), "order.mock_pay", "order:" + orderId,
                "{\"trade_no\":\"" + record.getTradeNo() + "\",\"amount\":" + total
                        + ",\"card_id\":" + card.getCardId() + "}");
        return toView(order);
    }

    /** 当前用户订单分页 */
    public PageResult<Map<String, Object>> pageMine(Long userId, long page, long size) {
        Page<Orders> p = ordersMapper.selectPage(new Page<>(page, size),
                new LambdaQueryWrapper<Orders>()
                        .eq(Orders::getUserId, userId)
                        .orderByDesc(Orders::getCreatedAt));
        List<Map<String, Object>> list = p.getRecords().stream().map(this::toView).toList();
        return new PageResult<>(list, p.getTotal(), page, size);
    }

    /** 订单详情（仅本人） */
    public Map<String, Object> detail(Long userId, Long orderId) {
        return toView(mustGet(orderId, userId));
    }

    /** 申请售后：创建售后单，订单进入售后中 */
    @Transactional
    public Map<String, Object> applyAftersale(Long userId, Long orderId, String type, String reason) {
        Orders order = mustGet(orderId, userId);
        if (!"已发货".equals(order.getFulfillmentStatus()) && !"已签收".equals(order.getFulfillmentStatus())) {
            throw new BizException(400, "订单当前状态不支持售后");
        }
        Aftersale aftersale = new Aftersale();
        aftersale.setOrderId(orderId);
        aftersale.setType(type == null || type.isBlank() ? "错印" : type);
        aftersale.setReason(reason);
        aftersale.setStatus("待核验");
        // 关联该订单的卡片
        List<PhysicalCard> cards = cardMapper.selectList(new LambdaQueryWrapper<PhysicalCard>()
                .eq(PhysicalCard::getOrderId, orderId));
        if (!cards.isEmpty()) {
            aftersale.setCardId(cards.get(0).getCardId());
        }
        aftersaleMapper.insert(aftersale);
        order.setFulfillmentStatus("售后中");
        order.setUpdatedAt(LocalDateTime.now());
        ordersMapper.updateById(order);
        auditService.log(SecurityUtils.actor(), "aftersale.apply", "order:" + orderId,
                "{\"aftersale_id\":" + aftersale.getAftersaleId() + ",\"type\":\"" + aftersale.getType() + "\"}");
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("aftersale_id", aftersale.getAftersaleId());
        view.put("status", aftersale.getStatus());
        return view;
    }

    public Orders mustGet(Long orderId, Long userId) {
        Orders order = ordersMapper.selectById(orderId);
        if (order == null || !order.getUserId().equals(userId)) {
            throw BizException.notFound("订单");
        }
        return order;
    }

    /** 设计快照：支付后冻结，禁止改稿（PRD 6.5）；网格模式的 orientation/kind 冗余至快照顶层便于制卡读取 */
    @SuppressWarnings("unchecked")
    private String buildDesignSnapshot(CardDesign design) {
        try {
            Map<String, Object> artwork = objectMapper.readValue(design.getArtwork(), Map.class);
            Map<String, Object> snapshot = new LinkedHashMap<>();
            snapshot.put("design_id", design.getDesignId());
            snapshot.put("template_id", design.getTemplateId());
            snapshot.put("artwork", artwork);
            if (artwork.get("orientation") != null) {
                snapshot.put("orientation", artwork.get("orientation"));
            }
            if (artwork.get("kind") != null) {
                snapshot.put("kind", artwork.get("kind"));
            }
            return objectMapper.writeValueAsString(snapshot);
        } catch (Exception e) {
            throw new BizException(500, "设计快照生成失败");
        }
    }

    /** 写卡数据：NDEF[URI: https://{short-domain}/c/{token}] + 可选 Text 记录 */
    private String buildWritePayload(Long userId, String token) {
        try {
            Map<String, Object> payload = new LinkedHashMap<>();
            // TODO(生产)：短域名 t.* 确定后替换，当前用 h5_base_url 拼接
            payload.put("uri", configService.get("h5_base_url", "http://localhost:5173") + "/c/" + token);
            Profile profile = profileService.getMineEntity(userId);
            if (profile != null) {
                // 可选 Text 记录：姓名|职位|公司（≤60 字节）
                String text = String.join("|",
                        nullToEmpty(profile.getDisplayName()),
                        nullToEmpty(profile.getTitle()),
                        nullToEmpty(profile.getCompany()));
                if (text.getBytes().length <= 60) {
                    payload.put("text", text);
                }
            }
            return objectMapper.writeValueAsString(payload);
        } catch (Exception e) {
            throw new BizException(500, "写卡数据生成失败");
        }
    }

    /** 地址脱敏存储：手机号中间四位打码 */
    @SuppressWarnings("unchecked")
    private String maskAddress(Object address) {
        if (address == null) {
            return null;
        }
        try {
            Map<String, Object> addr = objectMapper.convertValue(address, Map.class);
            Object phone = addr.get("phone");
            if (phone != null) {
                String p = String.valueOf(phone);
                if (p.length() >= 7) {
                    addr.put("phone", p.substring(0, 3) + "****" + p.substring(p.length() - 4));
                }
            }
            return objectMapper.writeValueAsString(addr);
        } catch (Exception e) {
            throw new BizException(400, "收货地址格式错误");
        }
    }

    /** 订单视图：JSONB 字段还原为对象 */
    public Map<String, Object> toView(Orders order) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("order_id", order.getOrderId());
        view.put("order_no", order.getOrderNo());
        view.put("user_id", order.getUserId());
        view.put("design_id", order.getDesignId());
        view.put("sku", order.getSku());
        view.put("qty", order.getQty());
        view.put("amount", order.getAmount());
        view.put("freight", order.getFreight());
        view.put("total", order.getAmount().add(order.getFreight()));
        view.put("payment_status", order.getPaymentStatus());
        view.put("fulfillment_status", order.getFulfillmentStatus());
        view.put("shipping_address", parseJson(order.getShippingAddress()));
        view.put("design_snapshot", parseJson(order.getDesignSnapshot()));
        view.put("logistics_no", order.getLogisticsNo());
        view.put("reject_reason", order.getRejectReason());
        view.put("created_at", order.getCreatedAt());
        view.put("updated_at", order.getUpdatedAt());
        return view;
    }

    private Object parseJson(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(json, Object.class);
        } catch (Exception e) {
            return null;
        }
    }

    /** 下单数量：未传默认 1，非整数或越界由调用方统一校验为 1-9999 */
    private int parseQty(Object raw) {
        if (raw == null) {
            return 1;
        }
        try {
            return new BigDecimal(String.valueOf(raw).trim()).intValueExact();
        } catch (ArithmeticException | NumberFormatException e) {
            throw new BizException(400, "数量须在 1-9999 之间");
        }
    }

    /** 计价：命中上架 SKU 取其单价；未命中或已下架时兼容旧值 standard 回退 sys_config.card_unit_price */
    private BigDecimal resolveUnitPrice(String skuId) {
        ProductSku sku = productSkuMapper.selectById(skuId);
        if (sku != null && ProductSkuService.STATUS_ENABLED.equals(sku.getStatus())) {
            return sku.getUnitPrice();
        }
        if ("standard".equals(skuId)) {
            return configService.getDecimal("card_unit_price", "39.00");
        }
        throw new BizException(400, "所选商品不存在或已下架");
    }

    private String genOrderNo() {
        return "TOU" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyMMddHHmmss"))
                + String.format("%04d", RANDOM.nextInt(10000));
    }

    private String genCardNo() {
        return "NO" + String.format("%08d", RANDOM.nextInt(100000000));
    }

    private String nullToEmpty(String s) {
        return s == null ? "" : s;
    }
}
