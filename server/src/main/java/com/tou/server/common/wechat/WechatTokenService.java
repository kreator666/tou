package com.tou.server.common.wechat;

import com.tou.server.common.redis.RedisHelper;
import org.springframework.stereotype.Service;

import java.time.Duration;

/**
 * 微信小程序 access_token 统一获取与缓存（stable_token）：
 * Redis 优先、进程内内存兜底，提前 5 分钟过期，供 URL Scheme 与虚拟支付共用，避免多处各自刷新互相失效。
 */
@Service
public class WechatTokenService {

    private static final String ACCESS_TOKEN_KEY = "tou:wx:access_token";
    private static final long TOKEN_REFRESH_AHEAD_SECONDS = 300L;

    private final WechatApiClient wechatApiClient;
    private final RedisHelper redis;

    private volatile String memoryAccessToken;
    private volatile long memoryAccessTokenExpireAt;

    public WechatTokenService(WechatApiClient wechatApiClient, RedisHelper redis) {
        this.wechatApiClient = wechatApiClient;
        this.redis = redis;
    }

    public synchronized String getAccessToken() {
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
