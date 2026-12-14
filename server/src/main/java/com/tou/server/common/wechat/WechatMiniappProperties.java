package com.tou.server.common.wechat;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 微信小程序配置（wechat.miniapp）：appid/secret/env-version/api-base-url
 */
@Component
public class WechatMiniappProperties {

    private final String appid;
    private final String secret;
    private final String envVersion;
    /** 微信开放平台 API 地址（默认官方地址，联调可指向本地桩服务） */
    private final String apiBaseUrl;

    public WechatMiniappProperties(
            @Value("${wechat.miniapp.appid:}") String appid,
            @Value("${wechat.miniapp.secret:}") String secret,
            @Value("${wechat.miniapp.env-version:release}") String envVersion,
            @Value("${wechat.miniapp.api-base-url:https://api.weixin.qq.com}") String apiBaseUrl) {
        this.appid = appid;
        this.secret = secret;
        this.envVersion = envVersion;
        this.apiBaseUrl = apiBaseUrl;
    }

    public String getAppid() {
        return appid;
    }

    public String getSecret() {
        return secret;
    }

    public String getEnvVersion() {
        return envVersion;
    }

    public String getApiBaseUrl() {
        return apiBaseUrl;
    }
}
