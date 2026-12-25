package com.tou.server.account.service;

import com.tou.server.account.entity.SysUser;
import com.tou.server.common.redis.RedisHelper;
import com.tou.server.common.wechat.WechatApiClient;
import com.tou.server.common.wechat.WechatMiniappProperties;
import com.tou.server.common.wechat.WechatTokenService;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 唯一主页小程序 URL Link 生成（GET /api/users/me/homepage/urllink）：
 * 生成的 https://wxaurl.cn/ 链接在微信内点开直接唤起小程序收卡页（无需经过 H5）。
 * 按 public_token 缓存 29 天（微信侧最长 30 天过期），无权限时返回空链接，由前端回退 H5 主页地址。
 */
@Service
public class HomepageUrllinkService {

    private static final String RECEIVE_PATH = "/pages/receive/index";
    /** 微信要求失效时间在 1 分钟 ~ 30 天之间，30 天整会被 85401 拒绝，取 29 天留余量 */
    private static final long EXPIRE_SECONDS = 29L * 24 * 3600;
    private static final Duration CACHE_TTL = Duration.ofDays(28);

    private final AccountService accountService;
    private final WechatMiniappProperties properties;
    private final WechatApiClient wechatApiClient;
    private final WechatTokenService wechatTokenService;
    private final RedisHelper redis;

    public HomepageUrllinkService(AccountService accountService,
                                  WechatMiniappProperties properties,
                                  WechatApiClient wechatApiClient,
                                  WechatTokenService wechatTokenService,
                                  RedisHelper redis) {
        this.accountService = accountService;
        this.properties = properties;
        this.wechatApiClient = wechatApiClient;
        this.wechatTokenService = wechatTokenService;
        this.redis = redis;
    }

    public Map<String, Object> generateForUser(Long userId) {
        SysUser user = accountService.getById(userId);
        String token = accountService.ensurePublicToken(user);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("mock", false);
        data.put("url_link", "");
        String cacheKey = "tou:urllink:u:" + token;
        String cached = redis.get(cacheKey);
        if (cached != null && !cached.isBlank()) {
            data.put("url_link", cached);
            return data;
        }
        String envVersion = properties.getEnvVersion() == null || properties.getEnvVersion().isBlank()
                ? "release" : properties.getEnvVersion();
        long expireTime = Instant.now().getEpochSecond() + EXPIRE_SECONDS;
        try {
            String urlLink = wechatApiClient.generateUrllink(
                    wechatTokenService.getAccessToken(), RECEIVE_PATH, "token=" + token, envVersion, expireTime);
            redis.set(cacheKey, urlLink, CACHE_TTL);
            data.put("url_link", urlLink);
        } catch (WechatApiClient.UrllinkPermissionDeniedException e) {
            data.put("no_urllink_permission", true);
        }
        return data;
    }
}
