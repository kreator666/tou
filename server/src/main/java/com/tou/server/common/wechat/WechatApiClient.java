package com.tou.server.common.wechat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.common.BizException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

/**
 * 微信开放平台服务端 API 客户端（JDK HttpClient，连接/请求均 5s 超时）
 */
@Slf4j
@Component
public class WechatApiClient {

    private static final Duration TIMEOUT = Duration.ofSeconds(5);

    private final WechatMiniappProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public WechatApiClient(WechatMiniappProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(TIMEOUT)
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    public record WechatSession(String openid, String unionid) {
    }

    public record WechatAccessToken(String accessToken, long expiresIn) {
    }

    /** 个人主体或未认证小程序无 URL Scheme 生成权限（85407 / 48001） */
    public static class SchemePermissionDeniedException extends RuntimeException {
    }

    /** code 换 openid/unionid；errcode != 0 或缺少 openid 时抛 400 */
    public WechatSession jscode2session(String code) {
        String url = baseUrl() + "/sns/jscode2session?appid=" + enc(properties.getAppid())
                + "&secret=" + enc(properties.getSecret())
                + "&js_code=" + enc(code)
                + "&grant_type=authorization_code";
        try {
            JsonNode node = send(HttpRequest.newBuilder(URI.create(url))
                    .timeout(TIMEOUT)
                    .header("Accept", "application/json")
                    .GET()
                    .build());
            int errcode = node.path("errcode").asInt(0);
            String openid = textOrNull(node, "openid");
            if (errcode != 0 || openid == null) {
                log.warn("微信 jscode2session 失败: errcode={}, errmsg={}", errcode, node.path("errmsg").asText(""));
                throw new BizException(400, "微信登录失败，请重试");
            }
            return new WechatSession(openid, textOrNull(node, "unionid"));
        } catch (BizException e) {
            throw e;
        } catch (Exception e) {
            log.warn("微信 jscode2session 请求异常: {}", e.getMessage());
            throw new BizException(400, "微信登录失败，请重试");
        }
    }

    /** 获取稳定版 access_token */
    public WechatAccessToken stableAccessToken() {
        String body = toJson(Map.of(
                "grant_type", "client_credential",
                "appid", properties.getAppid(),
                "secret", properties.getSecret()));
        try {
            JsonNode node = send(post(baseUrl() + "/cgi-bin/stable_token", body));
            int errcode = node.path("errcode").asInt(0);
            String token = textOrNull(node, "access_token");
            if (errcode != 0 || token == null) {
                log.warn("微信 stable_token 失败: errcode={}, errmsg={}", errcode, node.path("errmsg").asText(""));
                throw new BizException(502, "生成小程序链接失败");
            }
            long expiresIn = node.path("expires_in").asLong(7200L);
            return new WechatAccessToken(token, expiresIn > 0 ? expiresIn : 7200L);
        } catch (BizException e) {
            throw e;
        } catch (Exception e) {
            log.warn("微信 stable_token 请求异常: {}", e.getMessage());
            throw new BizException(502, "生成小程序链接失败");
        }
    }

    /** 生成小程序 URL Scheme，返回 openlink（weixin://dl/business/?t=...） */
    public String generateScheme(String accessToken, String path, String query, String envVersion, long expireTime) {
        String body = toJson(Map.of(
                "jump_wxa", Map.of("path", path, "query", query, "env_version", envVersion),
                "is_expire", true,
                "expire_time", expireTime));
        try {
            JsonNode node = send(post(baseUrl() + "/wxa/generatescheme?access_token=" + enc(accessToken), body));
            int errcode = node.path("errcode").asInt(0);
            String openlink = textOrNull(node, "openlink");
            if (errcode == 85407 || errcode == 48001) {
                log.warn("微信 generatescheme 无权限: errcode={}, errmsg={}", errcode, node.path("errmsg").asText(""));
                throw new SchemePermissionDeniedException();
            }
            if (errcode != 0 || openlink == null) {
                log.warn("微信 generatescheme 失败: errcode={}, errmsg={}", errcode, node.path("errmsg").asText(""));
                throw new BizException(502, "生成小程序链接失败");
            }
            return openlink;
        } catch (BizException | SchemePermissionDeniedException e) {
            throw e;
        } catch (Exception e) {
            log.warn("微信 generatescheme 请求异常: {}", e.getMessage());
            throw new BizException(502, "生成小程序链接失败");
        }
    }

    private HttpRequest post(String url, String jsonBody) {
        return HttpRequest.newBuilder(URI.create(url))
                .timeout(TIMEOUT)
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                .build();
    }

    private JsonNode send(HttpRequest request) throws Exception {
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() != 200) {
            throw new IllegalStateException("HTTP " + response.statusCode());
        }
        return objectMapper.readTree(response.body());
    }

    private String baseUrl() {
        String base = properties.getApiBaseUrl();
        if (base == null || base.isBlank()) {
            base = "https://api.weixin.qq.com";
        }
        return base.endsWith("/") ? base.substring(0, base.length() - 1) : base;
    }

    private static String enc(String value) {
        return URLEncoder.encode(value == null ? "" : value, StandardCharsets.UTF_8);
    }

    private static String textOrNull(JsonNode node, String field) {
        String value = node.path(field).asText(null);
        return value == null || value.isBlank() ? null : value;
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException("JSON 序列化失败", e);
        }
    }
}
