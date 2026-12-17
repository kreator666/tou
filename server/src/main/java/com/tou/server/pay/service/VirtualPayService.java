package com.tou.server.pay.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.account.service.AccountService;
import com.tou.server.audit.service.AuditService;
import com.tou.server.common.BizException;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.common.wechat.WechatApiClient;
import com.tou.server.common.wechat.WechatTokenService;
import com.tou.server.common.wechat.WechatVirtualPayProperties;
import com.tou.server.pay.VirtualPaySigner;
import com.tou.server.pay.entity.VirtualPayOrder;
import com.tou.server.pay.mapper.VirtualPayOrderMapper;
import com.tou.server.product.entity.ProductSku;
import com.tou.server.product.mapper.ProductSkuMapper;
import com.tou.server.product.service.ProductSkuService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import org.xml.sax.InputSource;

import javax.xml.parsers.DocumentBuilderFactory;
import java.io.StringReader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * 微信小程序虚拟支付（米大师 2.0）：
 * 下单双签名（prepare）→ wx.requestVirtualPayment → 发货推送（notify）/ 主动查单（query）→
 * 事务内行级锁幂等发放会员 → 尽力通知微信已发货（notify_provide_goods）。
 */
@Slf4j
@Service
public class VirtualPayService {

    public static final String STATUS_CREATED = "CREATED";
    public static final String STATUS_PAID = "PAID";
    public static final String STATUS_DELIVERED = "DELIVERED";
    public static final String STATUS_CLOSED = "CLOSED";
    public static final String STATUS_REFUNDED = "REFUNDED";

    private static final String MEMBER_FOREVER = "forever";
    private static final String DELIVER_EVENT = "xpay_goods_deliver_notify";
    private static final Set<String> VIRTUAL_CATEGORIES = Set.of("membership", "virtual_goods");
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final DateTimeFormatter ORDER_NO_TIME = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
    private static final int MAX_ORDER_LIST = 50;

    private final VirtualPayOrderMapper orderMapper;
    private final ProductSkuMapper productSkuMapper;
    private final SysUserMapper userMapper;
    private final WechatApiClient wechatApiClient;
    private final WechatTokenService wechatTokenService;
    private final WechatVirtualPayProperties virtualPayProperties;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;
    private final ObjectProvider<VirtualPayService> selfProvider;

    public VirtualPayService(VirtualPayOrderMapper orderMapper,
                             ProductSkuMapper productSkuMapper,
                             SysUserMapper userMapper,
                             WechatApiClient wechatApiClient,
                             WechatTokenService wechatTokenService,
                             WechatVirtualPayProperties virtualPayProperties,
                             AuditService auditService,
                             ObjectMapper objectMapper,
                             ObjectProvider<VirtualPayService> selfProvider) {
        this.orderMapper = orderMapper;
        this.productSkuMapper = productSkuMapper;
        this.userMapper = userMapper;
        this.wechatApiClient = wechatApiClient;
        this.wechatTokenService = wechatTokenService;
        this.virtualPayProperties = virtualPayProperties;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
        this.selfProvider = selfProvider;
    }

    /**
     * 下单准备：校验 SKU 与登录态，生成 signData / pay_sig / signature 并落库 CREATED 订单。
     * body: {sku_id, code}
     */
    public Map<String, Object> prepare(Long userId, Map<String, Object> body) {
        if (body == null) {
            throw new BizException(400, "请求体不能为空");
        }
        String skuId = requireText(body.get("sku_id"), "sku_id 不能为空");
        String code = requireText(body.get("code"), "code 不能为空");

        ProductSku sku = productSkuMapper.selectById(skuId);
        if (sku == null || !ProductSkuService.STATUS_ENABLED.equals(sku.getStatus())) {
            throw new BizException(400, "商品不存在或已下架");
        }
        if (!VIRTUAL_CATEGORIES.contains(sku.getCategory())) {
            throw new BizException(400, "该商品不支持虚拟支付");
        }
        if (sku.getVirtualProductId() == null || sku.getVirtualProductId().isBlank()) {
            throw new BizException(400, "商品未配置虚拟道具 ID");
        }
        if (sku.getUnitPrice() == null || sku.getUnitPrice().signum() <= 0) {
            throw new BizException(400, "商品价格异常");
        }
        int goodsPrice;
        try {
            goodsPrice = sku.getUnitPrice().multiply(BigDecimal.valueOf(100)).intValueExact();
        } catch (ArithmeticException e) {
            throw new BizException(400, "商品价格须精确到分");
        }
        if (!virtualPayProperties.isConfigured()) {
            throw new BizException(500, "虚拟支付未配置");
        }

        WechatApiClient.WechatSession session = wechatApiClient.jscode2session(code);
        if (session.sessionKey() == null || session.sessionKey().isBlank()) {
            throw new BizException(400, "微信登录态获取失败，请重试");
        }
        SysUser user = userMapper.selectById(userId);
        if (user == null) {
            throw BizException.notFound("用户");
        }
        bindOrCheckOpenid(user, session.openid());

        String outTradeNo = genOutTradeNo();
        int env = virtualPayProperties.getEnv();
        Map<String, Object> signMap = new LinkedHashMap<>();
        signMap.put("offerId", virtualPayProperties.getOfferId());
        signMap.put("buyQuantity", 1);
        signMap.put("env", env);
        signMap.put("currencyType", "CNY");
        signMap.put("productId", sku.getVirtualProductId());
        signMap.put("goodsPrice", goodsPrice);
        signMap.put("outTradeNo", outTradeNo);
        signMap.put("attach", String.valueOf(userId));
        String signData = toJson(signMap);

        String paySig = VirtualPaySigner.hmacSha256Hex(
                virtualPayProperties.getActiveAppKey(), "requestVirtualPayment&" + signData);
        String signature = VirtualPaySigner.hmacSha256Hex(session.sessionKey(), signData);

        OffsetDateTime now = OffsetDateTime.now();
        VirtualPayOrder order = new VirtualPayOrder();
        order.setOutTradeNo(outTradeNo);
        order.setUserId(userId);
        order.setOpenid(session.openid());
        order.setSkuId(skuId);
        order.setProductId(sku.getVirtualProductId());
        order.setGoodsPrice(goodsPrice);
        order.setEnv(env);
        order.setStatus(STATUS_CREATED);
        order.setCreatedAt(now);
        order.setUpdatedAt(now);
        orderMapper.insert(order);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("out_trade_no", outTradeNo);
        data.put("sign_data", signData);
        data.put("pay_sig", paySig);
        data.put("signature", signature);
        data.put("mode", "short_series_goods");
        return data;
    }

    /**
     * 主动查单：校验归属后向微信 query_order 确认支付状态，已支付则事务内幂等发货并尽力通知已发货。
     * body: {out_trade_no}
     */
    public Map<String, Object> query(Long userId, Map<String, Object> body) {
        String outTradeNo = body == null ? null : requireText(body.get("out_trade_no"), "out_trade_no 不能为空");
        VirtualPayOrder order = mustGetOwned(outTradeNo, userId);
        if (!STATUS_DELIVERED.equals(order.getStatus())) {
            if (!virtualPayProperties.isConfigured()) {
                throw new BizException(500, "虚拟支付未配置");
            }
            order = confirmAndSync(order);
        }
        return toQueryView(order);
    }

    /** 当前用户虚拟支付订单列表（创建时间倒序，最多 50 条） */
    public List<VirtualPayOrder> listOrders(Long userId) {
        return orderMapper.selectList(new LambdaQueryWrapper<VirtualPayOrder>()
                .eq(VirtualPayOrder::getUserId, userId)
                .orderByDesc(VirtualPayOrder::getCreatedAt)
                .orderByDesc(VirtualPayOrder::getOutTradeNo)
                .last("LIMIT " + MAX_ORDER_LIST));
    }

    /**
     * 后台按单号同步订单：无归属校验，调微信 query_order 核实支付状态，
     * 已支付未发货则幂等补发货（发货审计 actor 为当前管理员），返回会员开通结果。
     */
    public Map<String, Object> adminSync(String outTradeNo) {
        VirtualPayOrder order = orderMapper.selectById(outTradeNo);
        if (order == null) {
            throw BizException.notFound("订单");
        }
        if (!STATUS_DELIVERED.equals(order.getStatus())) {
            if (!virtualPayProperties.isConfigured()) {
                throw new BizException(500, "虚拟支付未配置");
            }
            order = confirmAndSync(order);
        }
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("out_trade_no", order.getOutTradeNo());
        detail.put("status", order.getStatus());
        auditService.log(SecurityUtils.actor(), "virtual_pay.admin_sync",
                "virtual_pay_order:" + order.getOutTradeNo(), toJson(detail));
        return toQueryView(order);
    }

    /**
     * 微信发货推送（匿名）：兼容 XML / JSON、大小写字段与 CDATA。
     * 匿名回调不可直接信任报文，先调微信 query_order 核实已支付再幂等发货，失败返回非 0 ErrCode 供微信重试。
     */
    public ResponseEntity<String> handleNotify(String rawBody) {
        String trimmed = rawBody == null ? "" : rawBody.trim();
        boolean isJson = trimmed.startsWith("{");
        if (trimmed.isEmpty()) {
            log.warn("虚拟支付推送报文为空");
            return notifyResponse(isJson, -1, "empty body");
        }

        NotifyMessage msg;
        try {
            msg = isJson ? parseJsonNotify(trimmed) : parseXmlNotify(trimmed);
        } catch (Exception e) {
            log.warn("虚拟支付推送解析失败: {}", e.getMessage());
            return notifyResponse(isJson, -1, "parse failed");
        }

        String event = msg.event();
        if (event != null && !event.isBlank() && !DELIVER_EVENT.equalsIgnoreCase(event)) {
            log.info("忽略非发货虚拟支付推送事件: event={}, outTradeNo={}", event, msg.outTradeNo());
            return notifyResponse(isJson, 0, "success");
        }
        if (msg.outTradeNo() == null || msg.outTradeNo().isBlank()) {
            log.warn("虚拟支付推送缺少 OutTradeNo: event={}", event);
            return notifyResponse(isJson, -1, "missing OutTradeNo");
        }

        VirtualPayOrder order = orderMapper.selectById(msg.outTradeNo().trim());
        if (order == null) {
            log.warn("虚拟支付推送订单不存在: outTradeNo={}", msg.outTradeNo());
            return notifyResponse(isJson, -1, "order not found");
        }
        if (STATUS_DELIVERED.equals(order.getStatus())) {
            return notifyResponse(isJson, 0, "success");
        }
        if (!virtualPayProperties.isConfigured()) {
            log.warn("虚拟支付未配置，无法核实推送订单: outTradeNo={}", order.getOutTradeNo());
            return notifyResponse(isJson, -1, "virtual pay not configured");
        }

        try {
            VirtualPayOrder synced = confirmAndSync(order);
            if (!STATUS_DELIVERED.equals(synced.getStatus())
                    && !STATUS_REFUNDED.equals(synced.getStatus())
                    && !STATUS_CLOSED.equals(synced.getStatus())) {
                log.warn("虚拟支付推送核实后仍未支付: outTradeNo={}, status={}", order.getOutTradeNo(), synced.getStatus());
                return notifyResponse(isJson, -1, "order not paid");
            }
        } catch (Exception e) {
            log.warn("虚拟支付推送发货失败 outTradeNo={}: {}", order.getOutTradeNo(), e.getMessage());
            return notifyResponse(isJson, -1, "deliver failed");
        }
        return notifyResponse(isJson, 0, "success");
    }

    /**
     * 事务内幂等发货：行级锁锁定订单与用户，仅首个将订单推进到 DELIVERED 的调用发放会员。
     *
     * @return true=本次调用实际完成发货；false=已发货或订单不存在/已关闭
     */
    @Transactional
    public boolean deliverPaidOrder(String outTradeNo, String wxOrderId, Long paidTimeEpochSeconds) {
        VirtualPayOrder order = orderMapper.selectOne(new LambdaQueryWrapper<VirtualPayOrder>()
                .eq(VirtualPayOrder::getOutTradeNo, outTradeNo)
                .last("FOR UPDATE"));
        if (order == null || STATUS_DELIVERED.equals(order.getStatus())) {
            return false;
        }
        if (STATUS_CLOSED.equals(order.getStatus()) || STATUS_REFUNDED.equals(order.getStatus())) {
            log.warn("虚拟支付订单已关闭或退款，跳过发货: outTradeNo={}, status={}", outTradeNo, order.getStatus());
            return false;
        }
        SysUser user = userMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                .eq(SysUser::getUserId, order.getUserId())
                .last("FOR UPDATE"));
        if (user == null) {
            throw BizException.notFound("订单用户");
        }

        OffsetDateTime now = OffsetDateTime.now();
        OffsetDateTime paidAt = paidTimeEpochSeconds != null && paidTimeEpochSeconds > 0
                ? OffsetDateTime.ofInstant(Instant.ofEpochSecond(paidTimeEpochSeconds), ZoneId.systemDefault())
                : now;
        order.setStatus(STATUS_DELIVERED);
        if (wxOrderId != null && !wxOrderId.isBlank()) {
            order.setWxOrderId(wxOrderId);
        }
        order.setPaidAt(paidAt);
        order.setDeliveredAt(now);
        order.setUpdatedAt(now);
        orderMapper.updateById(order);

        MembershipGrant grant = grantMembership(user, order.getSkuId(), now);
        if (grant.changed()) {
            userMapper.update(null, new LambdaUpdateWrapper<SysUser>()
                    .eq(SysUser::getUserId, user.getUserId())
                    .set(SysUser::getMemberType, grant.memberType())
                    .set(SysUser::getMemberSince, grant.memberSince())
                    .set(SysUser::getMemberExpireAt, grant.memberExpireAt())
                    .set(SysUser::getUpdatedAt, LocalDateTime.now()));
        }

        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("out_trade_no", outTradeNo);
        detail.put("user_id", order.getUserId());
        detail.put("sku_id", order.getSkuId());
        detail.put("product_id", order.getProductId());
        detail.put("goods_price", order.getGoodsPrice());
        detail.put("wx_order_id", order.getWxOrderId());
        detail.put("member_type", grant.memberType());
        detail.put("member_expire_at", grant.memberExpireAt());
        String actor = SecurityUtils.actor();
        auditService.log("anonymous".equals(actor) ? "system:virtual_pay" : actor,
                "virtual_pay.deliver", "virtual_pay_order:" + outTradeNo, toJson(detail));
        return true;
    }

    /** 查单并按微信侧状态同步本地订单；已支付时幂等发货后尽力通知已发货 */
    private VirtualPayOrder confirmAndSync(VirtualPayOrder order) {
        WechatApiClient.VirtualOrder wxOrder = queryWxOrder(order);
        int wxStatus = wxOrder.status();
        if (wxStatus == 2 || wxStatus == 3 || wxStatus == 4) {
            boolean delivered = selfProvider.getObject().deliverPaidOrder(
                    order.getOutTradeNo(), wxOrder.wxOrderId(), wxOrder.paidTime());
            VirtualPayOrder fresh = orderMapper.selectById(order.getOutTradeNo());
            if (delivered || wxStatus == 2 || wxStatus == 3) {
                tryNotifyProvideGoods(fresh);
            }
            return fresh;
        }
        if (wxStatus == 5 || wxStatus == 8) {
            markStatus(order.getOutTradeNo(), STATUS_REFUNDED);
        } else if (wxStatus == 6) {
            markStatus(order.getOutTradeNo(), STATUS_CLOSED);
        }
        return orderMapper.selectById(order.getOutTradeNo());
    }

    private WechatApiClient.VirtualOrder queryWxOrder(VirtualPayOrder order) {
        Map<String, Object> req = new LinkedHashMap<>();
        req.put("openid", order.getOpenid());
        req.put("env", order.getEnv());
        req.put("order_id", order.getOutTradeNo());
        String bodyJson = toJson(req);
        String paySig = VirtualPaySigner.hmacSha256Hex(
                virtualPayProperties.getActiveAppKey(), "/xpay/query_order&" + bodyJson);
        String accessToken = wechatTokenService.getAccessToken();
        return wechatApiClient.queryVirtualOrder(accessToken, paySig, bodyJson);
    }

    /** 查单补发货后尽力通知微信已发货；失败仅记 warn，不回滚已发会员 */
    private void tryNotifyProvideGoods(VirtualPayOrder order) {
        try {
            Map<String, Object> req = new LinkedHashMap<>();
            req.put("offer_id", virtualPayProperties.getOfferId());
            req.put("order_id", order.getOutTradeNo());
            req.put("env", order.getEnv());
            String bodyJson = toJson(req);
            String paySig = VirtualPaySigner.hmacSha256Hex(
                    virtualPayProperties.getActiveAppKey(), "/xpay/notify_provide_goods&" + bodyJson);
            String accessToken = wechatTokenService.getAccessToken();
            wechatApiClient.notifyProvideGoods(accessToken, paySig, bodyJson);
        } catch (Exception e) {
            log.warn("微信 notify_provide_goods 通知失败（不影响已发会员）outTradeNo={}: {}",
                    order.getOutTradeNo(), e.getMessage());
        }
    }

    private MembershipGrant grantMembership(SysUser user, String skuId, OffsetDateTime now) {
        if ("memberForever".equals(skuId)) {
            return new MembershipGrant(true, MEMBER_FOREVER, now, null);
        }
        if ("member-monthly".equals(skuId) || "member-yearly".equals(skuId)) {
            if (MEMBER_FOREVER.equals(user.getMemberType())) {
                return new MembershipGrant(false, user.getMemberType(), user.getMemberSince(), user.getMemberExpireAt());
            }
            boolean monthly = "member-monthly".equals(skuId);
            OffsetDateTime base = user.getMemberExpireAt() != null && user.getMemberExpireAt().isAfter(now)
                    ? user.getMemberExpireAt() : now;
            OffsetDateTime expireAt = base.plusDays(monthly ? 30L : 365L);
            OffsetDateTime since = user.getMemberSince() != null ? user.getMemberSince() : now;
            return new MembershipGrant(true, monthly ? "monthly" : "yearly", since, expireAt);
        }
        return new MembershipGrant(false, user.getMemberType(), user.getMemberSince(), user.getMemberExpireAt());
    }

    private void bindOrCheckOpenid(SysUser user, String openid) {
        String bound = user.getWechatOpenid();
        if (bound == null || bound.isBlank()) {
            try {
                userMapper.update(null, new LambdaUpdateWrapper<SysUser>()
                        .eq(SysUser::getUserId, user.getUserId())
                        .set(SysUser::getWechatOpenid, openid)
                        .set(SysUser::getUpdatedAt, LocalDateTime.now()));
            } catch (DuplicateKeyException e) {
                throw new BizException(400, "该微信已绑定其他账号，请使用微信登录");
            }
        } else if (!bound.equals(openid)) {
            throw new BizException(400, "微信账号与当前登录账号不一致，请重新登录");
        }
    }

    private void markStatus(String outTradeNo, String status) {
        orderMapper.update(null, new LambdaUpdateWrapper<VirtualPayOrder>()
                .eq(VirtualPayOrder::getOutTradeNo, outTradeNo)
                .ne(VirtualPayOrder::getStatus, STATUS_DELIVERED)
                .set(VirtualPayOrder::getStatus, status)
                .set(VirtualPayOrder::getUpdatedAt, OffsetDateTime.now()));
    }

    private VirtualPayOrder mustGetOwned(String outTradeNo, Long userId) {
        VirtualPayOrder order = orderMapper.selectById(outTradeNo);
        if (order == null || !order.getUserId().equals(userId)) {
            throw BizException.notFound("订单");
        }
        return order;
    }

    private Map<String, Object> toQueryView(VirtualPayOrder order) {
        SysUser user = userMapper.selectById(order.getUserId());
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("out_trade_no", order.getOutTradeNo());
        view.put("status", order.getStatus());
        view.put("paid", STATUS_PAID.equals(order.getStatus()) || STATUS_DELIVERED.equals(order.getStatus()));
        view.put("member_type", user != null ? user.getMemberType() : null);
        view.put("member_expire_at", user != null ? user.getMemberExpireAt() : null);
        view.put("is_member", user != null && AccountService.isMember(user));
        return view;
    }

    private NotifyMessage parseJsonNotify(String body) throws Exception {
        JsonNode root = objectMapper.readTree(body);
        String event = findJsonText(root, "event");
        String outTradeNo = findJsonText(root, "outtradeno", "out_trade_no", "order_id");
        for (String wrapper : List.of("data", "order")) {
            JsonNode nested = root.path(wrapper);
            if (nested.isObject()) {
                if (event == null) {
                    event = findJsonText(nested, "event");
                }
                if (outTradeNo == null) {
                    outTradeNo = findJsonText(nested, "outtradeno", "out_trade_no", "order_id");
                }
            }
        }
        return new NotifyMessage(event, outTradeNo);
    }

    private String findJsonText(JsonNode node, String... names) {
        Iterator<Map.Entry<String, JsonNode>> fields = node.fields();
        while (fields.hasNext()) {
            Map.Entry<String, JsonNode> entry = fields.next();
            String key = entry.getKey().toLowerCase(Locale.ROOT);
            for (String name : names) {
                if (key.equals(name) && entry.getValue().isValueNode() && !entry.getValue().isNull()) {
                    String value = entry.getValue().asText(null);
                    if (value != null && !value.isBlank()) {
                        return value.trim();
                    }
                }
            }
        }
        return null;
    }

    private NotifyMessage parseXmlNotify(String xml) throws Exception {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(false);
        factory.setCoalescing(true);
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
        factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
        Document doc = factory.newDocumentBuilder().parse(new InputSource(new StringReader(xml)));

        String event = null;
        String outTradeNo = null;
        NodeList elements = doc.getElementsByTagName("*");
        for (int i = 0; i < elements.getLength(); i++) {
            Element el = (Element) elements.item(i);
            String tag = el.getTagName();
            int colon = tag.indexOf(':');
            if (colon >= 0) {
                tag = tag.substring(colon + 1);
            }
            String key = tag.toLowerCase(Locale.ROOT);
            String text = el.getTextContent();
            if (text == null || text.isBlank()) {
                continue;
            }
            if (event == null && key.equals("event")) {
                event = text.trim();
            } else if (outTradeNo == null && (key.equals("outtradeno") || key.equals("out_trade_no") || key.equals("order_id"))) {
                outTradeNo = text.trim();
            }
        }
        return new NotifyMessage(event, outTradeNo);
    }

    private ResponseEntity<String> notifyResponse(boolean isJson, int errCode, String errMsg) {
        if (isJson) {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("ErrCode", errCode);
            body.put("ErrMsg", errMsg);
            return ResponseEntity.ok()
                    .contentType(new MediaType(MediaType.APPLICATION_JSON, StandardCharsets.UTF_8))
                    .body(toJson(body));
        }
        String xml = "<xml><ErrCode>" + errCode + "</ErrCode><ErrMsg>" + errMsg + "</ErrMsg></xml>";
        return ResponseEntity.ok()
                .contentType(new MediaType(MediaType.APPLICATION_XML, StandardCharsets.UTF_8))
                .body(xml);
    }

    private String genOutTradeNo() {
        return "VP" + LocalDateTime.now().format(ORDER_NO_TIME)
                + String.format("%06d", RANDOM.nextInt(1000000));
    }

    private String requireText(Object raw, String blankMessage) {
        if (raw == null || String.valueOf(raw).isBlank()) {
            throw new BizException(400, blankMessage);
        }
        return String.valueOf(raw).trim();
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException("JSON 序列化失败", e);
        }
    }

    private record NotifyMessage(String event, String outTradeNo) {
    }

    private record MembershipGrant(boolean changed, String memberType,
                                   OffsetDateTime memberSince, OffsetDateTime memberExpireAt) {
    }
}
