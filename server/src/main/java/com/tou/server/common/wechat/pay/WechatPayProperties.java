package com.tou.server.common.wechat.pay;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 微信支付 v3 配置（wechat.pay）：商户号 / APIv3 密钥 / 商户 API 证书序列号 / 商户私钥路径 / 微信支付公钥 / 回调地址。
 * 注意：APIv3 密钥与商户私钥仅服务端持有，禁止打印到日志。
 * 新商户（无 RSA 平台证书）必须配置 public-key-id + public-key-path（微信支付公钥模式）；
 * 两项都配置时启用公钥模式，否则回退平台证书自动管理模式（老商户）。
 */
@Component
public class WechatPayProperties {

    private final String mchid;
    private final String apiv3Key;
    private final String certSerialNo;
    private final String privateKeyPath;
    private final String publicKeyId;
    private final String publicKeyPath;
    private final String notifyUrl;

    public WechatPayProperties(
            @Value("${wechat.pay.mchid:}") String mchid,
            @Value("${wechat.pay.apiv3-key:}") String apiv3Key,
            @Value("${wechat.pay.cert-serial-no:}") String certSerialNo,
            @Value("${wechat.pay.private-key-path:}") String privateKeyPath,
            @Value("${wechat.pay.public-key-id:}") String publicKeyId,
            @Value("${wechat.pay.public-key-path:}") String publicKeyPath,
            @Value("${wechat.pay.notify-url:https://comedyclaw.cn/api/pay/wechat/notify}") String notifyUrl) {
        this.mchid = mchid;
        this.apiv3Key = apiv3Key;
        this.certSerialNo = certSerialNo;
        this.privateKeyPath = privateKeyPath;
        this.publicKeyId = publicKeyId;
        this.publicKeyPath = publicKeyPath;
        this.notifyUrl = notifyUrl;
    }

    public String getMchid() {
        return mchid;
    }

    public String getApiv3Key() {
        return apiv3Key;
    }

    public String getCertSerialNo() {
        return certSerialNo;
    }

    public String getPrivateKeyPath() {
        return privateKeyPath;
    }

    public String getPublicKeyId() {
        return publicKeyId;
    }

    public String getPublicKeyPath() {
        return publicKeyPath;
    }

    public String getNotifyUrl() {
        return notifyUrl;
    }

    /** 商户号 / APIv3 密钥 / 证书序列号 / 私钥路径均非空时视为已配置 */
    public boolean isConfigured() {
        return hasText(mchid) && hasText(apiv3Key) && hasText(certSerialNo) && hasText(privateKeyPath);
    }

    /** public-key-id 与 public-key-path 均非空时启用微信支付公钥模式（新商户无平台证书，必须） */
    public boolean hasPublicKey() {
        return hasText(publicKeyId) && hasText(publicKeyPath);
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
