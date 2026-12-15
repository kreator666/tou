package com.tou.server.common.wechat;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 微信米大师虚拟支付配置（wechat.virtual-pay，预留）：offer-id / sandbox-app-key / prod-app-key / env（0 正式 / 1 沙箱）
 * 注意：AppKey 仅用于服务端签名，禁止打印到日志。
 */
@Component
public class WechatVirtualPayProperties {

    private final String offerId;
    private final String sandboxAppKey;
    private final String prodAppKey;
    /** 环境：0 正式 / 1 沙箱 */
    private final int env;

    public WechatVirtualPayProperties(
            @Value("${wechat.virtual-pay.offer-id:}") String offerId,
            @Value("${wechat.virtual-pay.sandbox-app-key:}") String sandboxAppKey,
            @Value("${wechat.virtual-pay.prod-app-key:}") String prodAppKey,
            @Value("${wechat.virtual-pay.env:0}") int env) {
        this.offerId = offerId;
        this.sandboxAppKey = sandboxAppKey;
        this.prodAppKey = prodAppKey;
        this.env = env;
    }

    public String getOfferId() {
        return offerId;
    }

    public String getSandboxAppKey() {
        return sandboxAppKey;
    }

    public String getProdAppKey() {
        return prodAppKey;
    }

    public int getEnv() {
        return env;
    }

    /** 当前环境对应的 AppKey（不输出日志） */
    public String getActiveAppKey() {
        return env == 1 ? sandboxAppKey : prodAppKey;
    }

    /** offerId 与当前环境 AppKey 均非空时视为已配置 */
    public boolean isConfigured() {
        return hasText(offerId) && hasText(getActiveAppKey());
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
