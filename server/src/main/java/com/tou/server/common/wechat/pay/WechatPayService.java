package com.tou.server.common.wechat.pay;

import com.tou.server.common.BizException;
import com.tou.server.common.wechat.WechatMiniappProperties;
import com.wechat.pay.java.core.RSAAutoCertificateConfig;
import com.wechat.pay.java.core.RSAPublicKeyConfig;
import com.wechat.pay.java.core.notification.NotificationParser;
import com.wechat.pay.java.core.notification.RequestParam;
import com.wechat.pay.java.core.util.PemUtil;
import com.wechat.pay.java.service.payments.jsapi.JsapiServiceExtension;
import com.wechat.pay.java.service.payments.jsapi.model.Amount;
import com.wechat.pay.java.service.payments.jsapi.model.Payer;
import com.wechat.pay.java.service.payments.jsapi.model.PrepayRequest;
import com.wechat.pay.java.service.payments.jsapi.model.PrepayWithRequestPaymentResponse;
import com.wechat.pay.java.service.payments.model.Transaction;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 微信支付 v3（JSAPI 小程序支付）：
 * 新商户（无 RSA 平台证书）用微信支付公钥模式（RSAPublicKeyConfig，public-key-id + 公钥 PEM）；
 * 老商户回退平台证书自动管理（RSAAutoCertificateConfig，依赖 APIv3 密钥，无需手动下载）。
 * 两种模式都产出 JsapiServiceExtension（下单）与 NotificationParser（回调验签解密）。
 * 初始化失败不拖垮应用，仅置未就绪态，调用处返回 503 语义错误；密钥类配置禁止打印日志。
 */
@Slf4j
@Service
public class WechatPayService {

    private final WechatPayProperties payProperties;
    private final WechatMiniappProperties miniappProperties;

    private volatile JsapiServiceExtension jsapiService;
    private volatile NotificationParser notificationParser;
    private volatile boolean ready = false;

    public WechatPayService(WechatPayProperties payProperties, WechatMiniappProperties miniappProperties) {
        this.payProperties = payProperties;
        this.miniappProperties = miniappProperties;
    }

    /**
     * 已配置则初始化 SDK；未配置或初始化失败仅记录日志，服务保持未就绪态（绝不影响应用启动）。
     * public-key-id 与 public-key-path 均配置 → 公钥模式；仅配一项告警并回退证书模式；否则证书模式。
     */
    @PostConstruct
    void init() {
        if (!payProperties.isConfigured()) {
            log.info("微信支付未配置（wechat.pay.* 为空），JSAPI 支付不可用");
            return;
        }
        boolean publicKeyMode = payProperties.hasPublicKey();
        if (!publicKeyMode && (hasText(payProperties.getPublicKeyId()) || hasText(payProperties.getPublicKeyPath()))) {
            log.warn("微信支付公钥配置不完整（public-key-id / public-key-path 需同时配置），回退平台证书模式");
        }
        try {
            if (publicKeyMode) {
                RSAPublicKeyConfig config = new RSAPublicKeyConfig.Builder()
                        .merchantId(payProperties.getMchid())
                        .privateKey(PemUtil.loadPrivateKeyFromPath(payProperties.getPrivateKeyPath()))
                        .merchantSerialNumber(payProperties.getCertSerialNo())
                        .publicKeyId(payProperties.getPublicKeyId())
                        .publicKey(PemUtil.loadPublicKeyFromPath(payProperties.getPublicKeyPath()))
                        .apiV3Key(payProperties.getApiv3Key())
                        .build();
                this.jsapiService = new JsapiServiceExtension.Builder().config(config).build();
                this.notificationParser = new NotificationParser(config);
                log.info("微信支付初始化完成（公钥模式 publicKeyId={}）", payProperties.getPublicKeyId());
            } else {
                RSAAutoCertificateConfig config = new RSAAutoCertificateConfig.Builder()
                        .merchantId(payProperties.getMchid())
                        .privateKey(PemUtil.loadPrivateKeyFromPath(payProperties.getPrivateKeyPath()))
                        .merchantSerialNumber(payProperties.getCertSerialNo())
                        .apiV3Key(payProperties.getApiv3Key())
                        .build();
                this.jsapiService = new JsapiServiceExtension.Builder().config(config).build();
                this.notificationParser = new NotificationParser(config);
                log.info("微信支付初始化完成（平台证书自动管理模式）");
            }
            this.ready = true;
        } catch (Exception e) {
            this.ready = false;
            log.error("微信支付初始化失败，支付功能不可用（请检查 wechat.pay 配置，如新商户需在商户平台申请微信支付公钥）: {}",
                    e.getMessage(), e);
        }
    }

    /** 配置齐全且 SDK 初始化成功 */
    public boolean isReady() {
        return ready && jsapiService != null && notificationParser != null;
    }

    /**
     * JSAPI 下单：以订单号为 out_trade_no，返回可直接给 wx.requestPayment 的参数。
     *
     * @param orderNo  商户订单号（orders.order_no）
     * @param openid   支付用户微信 openid（sys_user.wechat_openid）
     * @param totalFen 总金额（单位分）
     */
    public Map<String, Object> createJsapiPrepay(String orderNo, String openid, int totalFen, String description) {
        requireReady();
        PrepayRequest request = new PrepayRequest();
        Amount amount = new Amount();
        amount.setTotal(totalFen);
        amount.setCurrency("CNY");
        request.setAmount(amount);
        request.setAppid(miniappProperties.getAppid());
        request.setMchid(payProperties.getMchid());
        request.setDescription(description);
        request.setNotifyUrl(payProperties.getNotifyUrl());
        request.setOutTradeNo(orderNo);
        Payer payer = new Payer();
        payer.setOpenid(openid);
        request.setPayer(payer);

        try {
            PrepayWithRequestPaymentResponse response = jsapiService.prepayWithRequestPayment(request);
            Map<String, Object> params = new LinkedHashMap<>();
            params.put("timeStamp", response.getTimeStamp());
            params.put("nonceStr", response.getNonceStr());
            params.put("package", response.getPackageVal());
            params.put("signType", response.getSignType());
            params.put("paySign", response.getPaySign());
            return params;
        } catch (Exception e) {
            log.warn("微信 JSAPI 下单失败 orderNo={}: {}", orderNo, e.getMessage());
            throw new BizException(502, "微信支付下单失败，请稍后重试");
        }
    }

    /**
     * 解析支付结果回调：Wechatpay 头验签 + 报文解密。
     *
     * @throws BizException 401 验签/解密失败（微信会重推，调用方返回 FAIL）
     */
    public Transaction parseNotify(String timestamp, String nonce, String signature, String serial, String body) {
        requireReady();
        RequestParam requestParam = new RequestParam.Builder()
                .serialNumber(serial)
                .nonce(nonce)
                .signature(signature)
                .timestamp(timestamp)
                .body(body)
                .build();
        try {
            return notificationParser.parse(requestParam, Transaction.class);
        } catch (Exception e) {
            log.warn("微信支付回调验签/解密失败: {}", e.getMessage());
            throw new BizException(401, "微信支付回调验签失败");
        }
    }

    /** 未就绪抛 503 语义业务异常（调用方转 R 错误信封，前端提示明确文案） */
    private void requireReady() {
        if (!isReady()) {
            throw new BizException(503, "微信支付未就绪：检查商户平台公钥配置");
        }
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
