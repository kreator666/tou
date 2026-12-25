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

    /** 微信 xpay「数据不存在」：下单仅落本地、用户未实际走到微信支付侧时查单返回 */
    private static final int WX_ERR_ORDER_NOT_FOUND = 268490002;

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

    public record WechatSession(String openid, String unionid, String sessionKey) {
    }

    public record WechatAccessToken(String accessToken, long expiresIn) {
    }

    /** 米大师订单查询结果：status 0 初始化 / 1 未支付 / 2 已支付待发货 / 3 发货中 / 4 已发货 / 5、8 已退款 / 6 已关闭 */
    public record VirtualOrder(String orderId, int status, String wxOrderId, Long paidTime) {
    }

    /** 个人主体或未认证小程序无 URL Scheme 生成权限（85407 / 48001） */
    public static class SchemePermissionDeniedException extends RuntimeException {
    }

    /** 未认证小程序无 URL Link 生成权限（48001 / 85407 / 85099） */
    public static class UrllinkPermissionDeniedException extends RuntimeException {
    }

    /** code 换 openid/unionid/session_key；errcode != 0 或缺少 openid 时抛 400 */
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
            return new WechatSession(openid, textOrNull(node, "unionid"), textOrNull(node, "session_key"));
        } catch (BizException e) {
            throw e;
        } catch (Exception e) {
            log.warn("微信 jscode2session 请求异常: {}", e.getMessage());
            throw new BizException(400, "微信登录失败，请重试");
        }
    }

    /** 米大师 2.0 主动查单：bodyJson 为已参与 pay_sig 签名的原始请求体 */
    public VirtualOrder queryVirtualOrder(String accessToken, String paySig, String bodyJson) {
        String url = baseUrl() + "/xpay/query_order?access_token=" + enc(accessToken) + "&pay_sig=" + enc(paySig);
        try {
            JsonNode node = send(post(url, bodyJson));
            int errcode = node.path("errcode").asInt(0);
            if (errcode != 0) {
                log.warn("微信 xpay/query_order 失败: errcode={}, errmsg={}", errcode, node.path("errmsg").asText(""));
                if (errcode == WX_ERR_ORDER_NOT_FOUND) {
                    throw new BizException(502, "微信侧无此订单（支付未实际发起）");
                }
                throw new BizException(502, "微信订单查询失败: " + errcode + " " + node.path("errmsg").asText(""));
            }
            JsonNode order = node.path("order");
            if (!order.isObject()) {
                log.warn("微信 xpay/query_order 缺少 order 字段");
                throw new BizException(502, "微信订单查询失败: 响应缺少 order");
            }
            long paidTime = order.path("paid_time").asLong(0L);
            return new VirtualOrder(
                    textOrNull(order, "order_id"),
                    order.path("status").asInt(0),
                    textOrNull(order, "wx_order_id"),
                    paidTime > 0 ? paidTime : null);
        } catch (BizException e) {
            throw e;
        } catch (Exception e) {
            log.warn("微信 xpay/query_order 请求异常: {}", e.getMessage());
            throw new BizException(502, "微信订单查询失败");
        }
    }

    /** 米大师 2.0 通知已发货：bodyJson 为已参与 pay_sig 签名的原始请求体 */
    public void notifyProvideGoods(String accessToken, String paySig, String bodyJson) {
        String url = baseUrl() + "/xpay/notify_provide_goods?access_token=" + enc(accessToken) + "&pay_sig=" + enc(paySig);
        try {
            JsonNode node = send(post(url, bodyJson));
            int errcode = node.path("errcode").asInt(0);
            if (errcode != 0) {
                log.warn("微信 xpay/notify_provide_goods 失败: errcode={}, errmsg={}", errcode, node.path("errmsg").asText(""));
                throw new BizException(502, "微信发货通知失败");
            }
        } catch (BizException e) {
            throw e;
        } catch (Exception e) {
            log.warn("微信 xpay/notify_provide_goods 请求异常: {}", e.getMessage());
            throw new BizException(502, "微信发货通知失败");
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

    /** 生成小程序 URL Link，返回 url_link（https://wxaurl.cn/...，微信内点开直接唤起小程序） */
    public String generateUrllink(String accessToken, String path, String query, String envVersion, long expireTime) {
        // expire_type：0=失效时间戳（expire_time，最长 30 天）；1=失效间隔「天数」（expire_interval）。
        // 注意官方 expire_type 枚举与直觉相反，且 1 的单位是天不是秒，误用会被 85401 拒绝
        String body = toJson(Map.of(
                "path", path,
                "query", query,
                "env_version", envVersion,
                "expire_type", 0,
                "expire_time", expireTime));
        try {
            JsonNode node = send(post(baseUrl() + "/wxa/generate_urllink?access_token=" + enc(accessToken), body));
            int errcode = node.path("errcode").asInt(0);
            String urlLink = textOrNull(node, "url_link");
            if (errcode == 48001 || errcode == 85407 || errcode == 85099) {
                log.warn("微信 generate_urllink 无权限: errcode={}, errmsg={}", errcode, node.path("errmsg").asText(""));
                throw new UrllinkPermissionDeniedException();
            }
            if (errcode != 0 || urlLink == null) {
                log.warn("微信 generate_urllink 失败: errcode={}, errmsg={}", errcode, node.path("errmsg").asText(""));
                throw new BizException(502, "生成小程序链接失败");
            }
            return urlLink;
        } catch (BizException | UrllinkPermissionDeniedException e) {
            throw e;
        } catch (Exception e) {
            log.warn("微信 generate_urllink 请求异常: {}", e.getMessage());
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
