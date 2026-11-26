package com.tou.server.card.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.card.entity.PhysicalCard;
import com.tou.server.card.entity.VisitorEvent;
import com.tou.server.card.mapper.PhysicalCardMapper;
import com.tou.server.card.mapper.VisitorEventMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.redis.RedisHelper;
import com.tou.server.media.entity.Media;
import com.tou.server.media.mapper.MediaMapper;
import com.tou.server.profile.entity.Profile;
import com.tou.server.profile.mapper.ProfileMapper;
import com.tou.server.theme.entity.Theme;
import com.tou.server.theme.mapper.ThemeMapper;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 落地页公开数据服务（GET /api/p/{token}）：
 * ADR-008 双解析——先查实体卡 token（按卡状态走），未命中再查名片 token（按 ACTIVE 语义）；
 * Redis 缓存 60s（卡 token 与名片 token 分 key 前缀）；字段级可见性过滤；themeToken 拍平为 CSS 变量。
 * 响应键严格按 H5 契约驼峰：{profile, themeToken, animConfig, cardStatus}
 */
@Service
public class PublicCardService {

    /** 卡 token 缓存前缀 */
    private static final String CACHE_CARD = "tou:p:card:";
    /** 名片 token 缓存前缀 */
    private static final String CACHE_PROFILE = "tou:p:profile:";

    private final PhysicalCardMapper cardMapper;
    private final ProfileMapper profileMapper;
    private final SysUserMapper userMapper;
    private final ThemeMapper themeMapper;
    private final MediaMapper mediaMapper;
    private final VisitorEventMapper eventMapper;
    private final RedisHelper redis;
    private final ObjectMapper objectMapper;

    public PublicCardService(PhysicalCardMapper cardMapper, ProfileMapper profileMapper,
                             SysUserMapper userMapper, ThemeMapper themeMapper,
                             MediaMapper mediaMapper, VisitorEventMapper eventMapper,
                             RedisHelper redis, ObjectMapper objectMapper) {
        this.cardMapper = cardMapper;
        this.profileMapper = profileMapper;
        this.userMapper = userMapper;
        this.themeMapper = themeMapper;
        this.mediaMapper = mediaMapper;
        this.eventMapper = eventMapper;
        this.redis = redis;
        this.objectMapper = objectMapper;
    }

    /**
     * 名片公开数据：token 不存在抛业务错误。
     * 解析顺序（ADR-008）：
     * 1. physical_card.public_token 命中 → 按卡状态（active→ACTIVE / lost→LOST / 其他→INACTIVE）
     * 2. profile.public_token 命中 → 名片即时可用，直接按 ACTIVE 语义返回
     * 3. 都未命中 → 404
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> getCardData(String token) {
        // 1. 实体卡 token
        PhysicalCard card = cardMapper.selectOne(new LambdaQueryWrapper<PhysicalCard>()
                .eq(PhysicalCard::getPublicToken, token));
        if (card != null) {
            String cacheKey = CACHE_CARD + token;
            Map<String, Object> cached = readCache(cacheKey);
            if (cached != null) {
                return cached;
            }
            Profile profile = card.getProfileId() != null
                    ? profileMapper.selectById(card.getProfileId()) : null;
            Map<String, Object> data = buildData(profile, mapStatus(card.getActivationStatus()));
            writeCache(cacheKey, data);
            return data;
        }
        // 2. 名片 token：电子版名片随时可展示分享，不依赖实体卡
        Profile profile = profileMapper.selectOne(new LambdaQueryWrapper<Profile>()
                .eq(Profile::getPublicToken, token));
        if (profile != null) {
            String cacheKey = CACHE_PROFILE + token;
            Map<String, Object> cached = readCache(cacheKey);
            if (cached != null) {
                return cached;
            }
            Map<String, Object> data = buildData(profile, "ACTIVE");
            writeCache(cacheKey, data);
            return data;
        }
        throw new BizException(404, "卡片不存在或链接已失效");
    }

    /** 组装落地页数据 */
    private Map<String, Object> buildData(Profile profile, String cardStatus) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("profile", buildProfileView(profile));
        data.put("themeToken", buildThemeToken(profile));
        data.put("animConfig", buildAnimConfig(profile));
        // 动态展示区配置（ADR-006 修订）：无配置返回 null
        data.put("dynamicConfig", buildDynamicConfig(profile));
        data.put("cardStatus", cardStatus);
        return data;
    }

    /** 动态展示区配置：JSONB 原样下发为对象 */
    private Object buildDynamicConfig(Profile p) {
        if (p == null || p.getDynamicConfig() == null || p.getDynamicConfig().isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(p.getDynamicConfig(), JsonNode.class);
        } catch (Exception e) {
            return null;
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> readCache(String key) {
        String cached = redis.get(key);
        if (cached == null) {
            return null;
        }
        try {
            return objectMapper.readValue(cached, Map.class);
        } catch (Exception e) {
            return null;
        }
    }

    private void writeCache(String key, Map<String, Object> data) {
        try {
            redis.set(key, objectMapper.writeValueAsString(data), Duration.ofSeconds(60));
        } catch (Exception ignored) {
            // 序列化失败不缓存
        }
    }

    /** 名片视图：private 字段不下发；contacts 按可见性过滤 */
    private Map<String, Object> buildProfileView(Profile p) {
        Map<String, Object> view = new LinkedHashMap<>();
        if (p == null) {
            // 卡未激活：无名片数据
            view.put("displayName", null);
            view.put("title", null);
            view.put("company", null);
            view.put("bio", null);
            view.put("avatar", null);
            view.put("contacts", List.of());
            return view;
        }
        // 字段级可见性：visibility JSON 中标记 private 的字段不下发
        Map<String, String> visibility = parseMap(p.getVisibility());
        view.put("displayName", p.getDisplayName());
        view.put("title", visible(p.getTitle(), visibility.get("title")));
        view.put("company", visible(p.getCompany(), visibility.get("company")));
        view.put("bio", visible(p.getBio(), visibility.get("bio")));
        view.put("avatar", visible(p.getAvatar(), visibility.get("avatar")));
        // contacts 过滤 visibility=private
        List<Map<String, Object>> contacts = new ArrayList<>();
        for (Map<String, Object> c : parseList(p.getContacts())) {
            if (!"private".equals(c.get("visibility"))) {
                contacts.add(c);
            }
        }
        view.put("contacts", contacts);
        return view;
    }

    private Object visible(String value, String visibility) {
        return "private".equals(visibility) ? null : value;
    }

    /** 主题 token：{name, vars}——token_config 层级 JSON 拍平为 CSS 变量（--color-primary 等） */
    private Map<String, Object> buildThemeToken(Profile p) {
        if (p == null) {
            return null;
        }
        SysUser user = userMapper.selectById(p.getUserId());
        if (user == null || user.getThemeId() == null) {
            return null;
        }
        Theme theme = themeMapper.selectById(user.getThemeId());
        if (theme == null || !"ENABLED".equals(theme.getAvailability())) {
            return null;
        }
        Map<String, Object> token = new LinkedHashMap<>();
        token.put("name", theme.getCode());
        Map<String, String> vars = new LinkedHashMap<>();
        Map<String, Object> config = parseObjMap(theme.getTokenConfig());
        for (Map.Entry<String, Object> group : config.entrySet()) {
            if (group.getValue() instanceof Map<?, ?> items) {
                for (Map.Entry<?, ?> item : items.entrySet()) {
                    vars.put("--" + group.getKey() + "-" + camelToKebab(String.valueOf(item.getKey())),
                            String.valueOf(item.getValue()));
                }
            }
        }
        token.put("vars", vars);
        return token;
    }

    /** 动画配置：取名片 anim 媒体的 anim_config（无则 null，前端降级静态头像） */
    private Object buildAnimConfig(Profile p) {
        if (p == null) {
            return null;
        }
        List<Media> list = mediaMapper.selectList(new LambdaQueryWrapper<Media>()
                .eq(Media::getProfileId, p.getProfileId())
                .eq(Media::getType, "anim")
                .orderByAsc(Media::getSort)
                .last("LIMIT 1"));
        if (list.isEmpty() || list.get(0).getAnimConfig() == null) {
            return null;
        }
        try {
            return objectMapper.readValue(list.get(0).getAnimConfig(), JsonNode.class);
        } catch (Exception e) {
            return null;
        }
    }

    /** 卡状态映射：active→ACTIVE / lost→LOST / 其他→INACTIVE */
    private String mapStatus(String activationStatus) {
        return switch (activationStatus == null ? "" : activationStatus) {
            case "active" -> "ACTIVE";
            case "lost" -> "LOST";
            default -> "INACTIVE";
        };
    }

    /** 写访客事件（埋点）：卡 token 与名片 token 均可上报，UA 粗分环境 */
    public void recordEvent(String token, String action, String ua, String ip) {
        // IP 级频控：防刷埋点（PRD 八 /c/{token} 频控）
        if (!redis.tryAcquire("tou:evt:" + token + ":" + ip, 30, 60)) {
            throw new BizException(429, "操作过于频繁");
        }
        // ADR-008：卡 token 或名片 token 均视为有效落地页
        Long cardCount = cardMapper.selectCount(new LambdaQueryWrapper<PhysicalCard>()
                .eq(PhysicalCard::getPublicToken, token));
        if (cardCount == 0) {
            Long profileCount = profileMapper.selectCount(new LambdaQueryWrapper<Profile>()
                    .eq(Profile::getPublicToken, token));
            if (profileCount == 0) {
                throw new BizException(404, "卡片不存在或链接已失效");
            }
        }
        VisitorEvent event = new VisitorEvent();
        event.setToken(token);
        event.setUa(ua != null && ua.length() > 500 ? ua.substring(0, 500) : ua);
        event.setEnv(parseEnv(ua));
        event.setAction(action == null || action.isBlank() ? "view" : action);
        eventMapper.insert(event);
    }

    /** UA 粗分：微信内 / 浏览器（App 唤起为预留分支） */
    private String parseEnv(String ua) {
        if (ua == null) {
            return "browser";
        }
        // TODO(App 预留)：检测自有 App UA 标识，分流 App 唤起分支
        return ua.contains("MicroMessenger") ? "wechat" : "browser";
    }

    private String camelToKebab(String s) {
        return s.replaceAll("([a-z])([A-Z])", "$1-$2").toLowerCase();
    }

    @SuppressWarnings("unchecked")
    private Map<String, String> parseMap(String json) {
        if (json == null || json.isBlank()) {
            return Map.of();
        }
        try {
            return objectMapper.readValue(json, Map.class);
        } catch (Exception e) {
            return Map.of();
        }
    }

    /** 解析层级 JSON 为 Map<String,Object>（主题 token_config 用） */
    @SuppressWarnings("unchecked")
    private Map<String, Object> parseObjMap(String json) {
        if (json == null || json.isBlank()) {
            return Map.of();
        }
        try {
            return objectMapper.readValue(json, Map.class);
        } catch (Exception e) {
            return Map.of();
        }
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> parseList(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, List.class);
        } catch (Exception e) {
            return List.of();
        }
    }
}
