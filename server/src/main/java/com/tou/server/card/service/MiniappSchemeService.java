package com.tou.server.card.service;

import com.tou.server.common.BizException;
import com.tou.server.common.redis.RedisHelper;
import com.tou.server.common.wechat.WechatApiClient;
import com.tou.server.common.wechat.WechatMiniappProperties;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 小程序收卡页 URL Scheme 生成（POST /api/p/{token}/scheme）：
 * 未配置 appid/secret 或显式开启 mock 时返回本地收卡路径；
 * 真接口模式缓存 stable_token（Redis 优先、内存兜底）并调用 generatescheme。
 */
@Service
public class MiniappSchemeService {

    private static final String RECEIVE_PATH = "/pages/receive/index";
    private static final String ACCESS_TOKEN_KEY = "tou:wx:access_token";
    private static final long TOKEN_REFRESH_AHEAD_SECONDS = 300L;
    private static final long SCHEME_EXPIRE_SECONDS = 30L * 24 * 3600;

    private final PublicCardService publicCardService;
    private final WechatMiniappProperties properties;
    private final WechatApiClient wechatApiClient;
    private final RedisHelper redis;

    private volatile String memoryAccessToken;
    private volatile long memoryAccessTokenExpireAt;

    public MiniappSchemeService(PublicCardService publicCardService,
                                WechatMiniappProperties properties,
                                WechatApiClient wechatApiClient,
                                RedisHelper redis) {
        this.publicCardService = publicCardService;
        this.properties = properties;
        this.wechatApiClient = wechatApiClient;
        this.redis = redis;
    }

    public Map<String, Object> generateScheme(String token, String clientIp) {
        publicCardService.getCardData(token);
        if (!redis.tryAcquire("tou:scheme:limit:" + clientIp + ":" + token, 20, 60)) {
            throw new BizException(429, "操作过于频繁，请稍后再试");
        }

        String query = "token=" + token;
        Map<String, Object> data = new LinkedHashMap<>();
        String accessToken = resolveAccessToken();
        long expireTime = Instant.now().getEpochSecond() + SCHEME_EXPIRE_SECONDS;
        String envVersion = properties.getEnvVersion() == null || properties.getEnvVersion().isBlank()
                ? "release" : properties.getEnvVersion();
        data.put("mock", false);
        data.put("path", RECEIVE_PATH);
        data.put("query", query);
        data.put("env_version", envVersion);
        try {
            String scheme = wechatApiClient.generateScheme(accessToken, RECEIVE_PATH, query, envVersion, expireTime);
            data.put("scheme", scheme);
        } catch (WechatApiClient.SchemePermissionDeniedException e) {
            data.put("scheme", "");
            data.put("no_scheme_permission", true);
        }
        return data;
    }

    private synchronized String resolveAccessToken() {
        String cached = redis.get(ACCESS_TOKEN_KEY);
        if (cached != null && !cached.isBlank()) {
            return cached;
        }
        long now = System.currentTimeMillis();
        if (memoryAccessToken != null && now < memoryAccessTokenExpireAt) {
            return memoryAccessToken;
        }
        WechatApiClient.WechatAccessToken fresh = wechatApiClient.stableAccessToken();
        long ttlSeconds = Math.max(60L, fresh.expiresIn() - TOKEN_REFRESH_AHEAD_SECONDS);
        redis.set(ACCESS_TOKEN_KEY, fresh.accessToken(), Duration.ofSeconds(ttlSeconds));
        memoryAccessToken = fresh.accessToken();
        memoryAccessTokenExpireAt = now + ttlSeconds * 1000L;
        return fresh.accessToken();
    }
}
