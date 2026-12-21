package com.tou.server.order.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.audit.service.AuditService;
import com.tou.server.card.entity.CardWriteTask;
import com.tou.server.card.entity.PhysicalCard;
import com.tou.server.card.mapper.CardWriteTaskMapper;
import com.tou.server.card.mapper.PhysicalCardMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.PageResult;
import com.tou.server.common.PublicTokenGenerator;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.common.wechat.pay.WechatPayService;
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
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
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
 * 订单服务：服务端按 SKU 计价（ADR-005）+ 设计快照冻结 + 支付（mock 开发用 / 微信支付 v3 JSAPI 正式）
 */
@Slf4j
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
    private final SysUserMapper sysUserMapper;
    private final WechatPayService wechatPayService;
    private final ObjectProvider<OrderService> selfProvider;

    public OrderService(OrdersMapper ordersMapper, PaymentRecordMapper paymentMapper,
                        PhysicalCardMapper cardMapper, CardWriteTaskMapper writeTaskMapper,
                        AftersaleMapper aftersaleMapper, DesignService designService,
                        ProfileService profileService, ConfigService configService,
                        ProductSkuMapper productSkuMapper,
                        AuditService auditService, ObjectMapper objectMapper,
                        SysUserMapper sysUserMapper,
                        WechatPayService wechatPayService, ObjectProvider<OrderService> selfProvider) {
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
        this.sysUserMapper = sysUserMapper;
        this.wechatPayService = wechatPayService;
        this.selfProvider = selfProvider;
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
     * 正式链路见 payWithWechat，支付结果以 /api/pay/wechat/notify 回调为准。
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

        PhysicalCard card = createCardWithWriteTask(order);

        auditService.log(SecurityUtils.actor(), "order.mock_pay", "order:" + orderId,
                "{\"trade_no\":\"" + record.getTradeNo() + "\",\"amount\":" + total
                        + ",\"card_id\":" + card.getCardId() + "}");
        return toView(order);
    }

    /**
     * 微信支付 v3 JSAPI 下单：校验归属与状态，预写 WECHAT 待支付流水，返回 wx.requestPayment 参数。
     * 支付结果以 /api/pay/wechat/notify 回调为准（handleWechatNotify）。
     */
    @Transactional
    public Map<String, Object> payWithWechat(Long userId, Long orderId) {
        Orders order = mustGet(orderId, userId);
        if (!"待支付".equals(order.getPaymentStatus())) {
            throw new BizException(400, "订单当前状态不可支付");
        }
        SysUser user = sysUserMapper.selectById(userId);
        if (user == null) {
            throw BizException.notFound("用户");
        }
        String openid = user.getWechatOpenid();
        if (openid == null || openid.isBlank()) {
            throw new BizException(400, "请先用微信登录后再支付");
        }
        BigDecimal total = order.getAmount().add(order.getFreight());
        int totalFen = toFen(total);

        Map<String, Object> prepay = wechatPayService.createJsapiPrepay(
                order.getOrderNo(), openid.trim(), totalFen, "透TOU实体名片透卡 x" + order.getQty());

        // 预写待支付流水：同订单重复下单只保留一条待支付记录（out_trade_no=订单号不变，微信侧幂等）
        PaymentRecord record = paymentMapper.selectOne(new LambdaQueryWrapper<PaymentRecord>()
                .eq(PaymentRecord::getOrderId, orderId)
                .eq(PaymentRecord::getChannel, "WECHAT")
                .eq(PaymentRecord::getStatus, "待支付")
                .last("LIMIT 1"));
        if (record == null) {
            record = new PaymentRecord();
            record.setOrderId(orderId);
            record.setChannel("WECHAT");
            record.setTradeNo(order.getOrderNo());
            record.setAmount(total);
            record.setStatus("待支付");
            paymentMapper.insert(record);
        }

        auditService.log(SecurityUtils.actor(), "order.wechat_prepay", "order:" + orderId,
                "{\"order_no\":\"" + order.getOrderNo() + "\",\"amount\":" + total + "}");
        return prepay;
    }

    /**
     * 微信支付回调（匿名）：验签解密 → 幂等推进订单与流水。
     * 验签/解密失败返回 401（微信重推）；trade_state 非 SUCCESS 直接确认；
     * 落库失败返回 FAIL 供微信重推。成功返回 {"code":"SUCCESS"}。
     */
    public ResponseEntity<Map<String, Object>> handleWechatNotify(String timestamp, String nonce,
                                                                  String signature, String serial,
                                                                  String rawBody) {
        if (rawBody == null || rawBody.isBlank()
                || timestamp == null || nonce == null || signature == null || serial == null) {
            log.warn("微信支付回调缺少验签头或报文");
            return wechatNotifyResponse(HttpStatus.UNAUTHORIZED, "签名参数缺失");
        }
        com.wechat.pay.java.service.payments.model.Transaction txn;
        try {
            txn = wechatPayService.parseNotify(timestamp, nonce, signature, serial, rawBody);
        } catch (BizException e) {
            return wechatNotifyResponse(HttpStatus.UNAUTHORIZED, e.getMessage());
        }

        String outTradeNo = txn.getOutTradeNo();
        if (txn.getTradeState() == null
                || !"SUCCESS".equals(txn.getTradeState().name())) {
            log.info("微信支付回调非成功状态，仅确认: outTradeNo={}, tradeState={}",
                    outTradeNo, txn.getTradeState());
            return wechatNotifyResponse(HttpStatus.OK, null);
        }

        boolean done;
        try {
            done = selfProvider.getObject().markWechatPaid(
                    outTradeNo, txn.getTransactionId(), txn.getSuccessTime(),
                    txn.getAmount() != null ? txn.getAmount().getTotal() : null,
                    rawBody);
        } catch (Exception e) {
            log.warn("微信支付回调落库失败 outTradeNo={}: {}", outTradeNo, e.getMessage());
            return wechatNotifyResponse(HttpStatus.OK, "订单处理异常，将重试");
        }
        if (!done) {
            return wechatNotifyResponse(HttpStatus.OK, "订单处理失败，将重试");
        }
        return wechatNotifyResponse(HttpStatus.OK, null);
    }

    /**
     * 事务内幂等标记微信支付成功：行级锁锁定订单，仅首个调用推进状态；
     * 校验回调金额与订单应付一致；流水写成功（trade_no=微信 transaction_id，支付时间在回调原文内）；
     * 生成实体卡 + 写卡任务（与 mockPay 同一后续状态机：已支付/待审核）。
     *
     * @return true=已确认成功（含本次处理与此前已处理）；false=订单不存在/金额不符/状态异常（需重试或人工介入）
     */
    @Transactional
    public boolean markWechatPaid(String outTradeNo, String transactionId, String successTime,
                                  Integer totalFen, String rawJson) {
        Orders order = ordersMapper.selectOne(new LambdaQueryWrapper<Orders>()
                .eq(Orders::getOrderNo, outTradeNo)
                .last("FOR UPDATE"));
        if (order == null) {
            log.warn("微信支付回调订单不存在: outTradeNo={}", outTradeNo);
            return false;
        }
        if ("已支付".equals(order.getPaymentStatus())) {
            return true;
        }
        if (!"待支付".equals(order.getPaymentStatus())) {
            log.warn("微信支付回调订单状态异常: outTradeNo={}, paymentStatus={}",
                    outTradeNo, order.getPaymentStatus());
            return false;
        }
        int expectFen = toFen(order.getAmount().add(order.getFreight()));
        if (totalFen == null || totalFen != expectFen) {
            log.warn("微信支付回调金额不符: outTradeNo={}, notifyFen={}, expectFen={}",
                    outTradeNo, totalFen, expectFen);
            return false;
        }

        order.setPaymentStatus("已支付");
        order.setFulfillmentStatus("待审核");
        order.setUpdatedAt(LocalDateTime.now());
        ordersMapper.updateById(order);

        // 待支付流水 → 成功；无预写记录则补插（极端：回调先于下单接口落库完成）
        PaymentRecord record = paymentMapper.selectOne(new LambdaQueryWrapper<PaymentRecord>()
                .eq(PaymentRecord::getOrderId, order.getOrderId())
                .eq(PaymentRecord::getChannel, "WECHAT")
                .orderByAsc(PaymentRecord::getId)
                .last("LIMIT 1"));
        if (record == null) {
            record = new PaymentRecord();
            record.setOrderId(order.getOrderId());
            record.setChannel("WECHAT");
            record.setAmount(order.getAmount().add(order.getFreight()));
        }
        record.setTradeNo(transactionId != null && !transactionId.isBlank() ? transactionId : outTradeNo);
        record.setStatus("成功");
        record.setCallbackRaw(rawJson);
        if (record.getId() == null) {
            paymentMapper.insert(record);
        } else {
            paymentMapper.updateById(record);
        }

        PhysicalCard card = createCardWithWriteTask(order);

        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("out_trade_no", outTradeNo);
        detail.put("transaction_id", transactionId);
        detail.put("amount", record.getAmount());
        detail.put("paid_at", String.valueOf(successTime));
        detail.put("card_id", card.getCardId());
        auditService.log("system:wechat_pay", "order.wechat_pay", "order:" + order.getOrderId(),
                toJson(detail));
        return true;
    }

    /** 生成实体卡：新 public_token（128bit base62） */
    // ADR-008：出厂自动绑定下单用户的默认名片并置 active——收卡即碰即用，不再手动激活
    private PhysicalCard createCardWithWriteTask(Orders order) {
        PhysicalCard card = new PhysicalCard();
        card.setCardNo(genCardNo());
        card.setOrderId(order.getOrderId());
        card.setPublicToken(PublicTokenGenerator.generate());
        card.setNdefVersion("NTAG213");
        Profile bindProfile = profileService.getMineEntity(order.getUserId());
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
        task.setOrderId(order.getOrderId());
        task.setCardId(card.getCardId());
        task.setWritePayload(buildWritePayload(order.getUserId(), card.getPublicToken()));
        task.setStatus("待写入");
        writeTaskMapper.insert(task);
        return card;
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

    /** 元 → 分（订单金额须精确到分） */
    private int toFen(BigDecimal yuan) {
        try {
            return yuan.multiply(BigDecimal.valueOf(100)).intValueExact();
        } catch (ArithmeticException e) {
            throw new BizException(500, "订单金额异常");
        }
    }

    /** 微信支付回调应答：成功 {"code":"SUCCESS"}；失败带 message，401 语义供微信重推 */
    private ResponseEntity<Map<String, Object>> wechatNotifyResponse(HttpStatus status, String message) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("code", message == null ? "SUCCESS" : "FAIL");
        if (message != null) {
            body.put("message", message);
        }
        return ResponseEntity.status(status).body(body);
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException("JSON 序列化失败", e);
        }
    }

    private String nullToEmpty(String s) {
        return s == null ? "" : s;
    }
}
