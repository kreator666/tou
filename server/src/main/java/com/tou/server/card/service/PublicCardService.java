package com.tou.server.card.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.account.service.AccountService;
import com.tou.server.card.entity.PhysicalCard;
import com.tou.server.card.entity.VisitorEvent;
import com.tou.server.card.mapper.PhysicalCardMapper;
import com.tou.server.card.mapper.VisitorEventMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.redis.RedisHelper;
import com.tou.server.media.entity.Media;
import com.tou.server.media.mapper.MediaMapper;
import com.tou.server.profile.ProfileSchema;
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
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 落地页公开数据服务（GET /api/p/{token}）：
 * 三级解析——① 实体卡 token（按卡状态）→ ② 用户唯一主页 token（当前名片，无 active 取最新）
 * → ③ 旧名片 token（按 ACTIVE 语义）；
 * 按 visibility=private 与 share_fields 白名单双重过滤；Redis 缓存 60s（卡/用户/名片分 key）。
 * 响应键严格按 H5 契约驼峰。
 */
@Service
public class PublicCardService {

    private static final String CACHE_CARD = "tou:p:card:";
    private static final String CACHE_USER = AccountService.CACHE_USER_PREFIX;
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
     * 名片公开数据：解析顺序 ① physical_card.public_token ② sys_user.public_token ③ profile.public_token。
     * 均未命中抛 404。
     */
    public Map<String, Object> getCardData(String token) {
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

        SysUser user = userMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                .eq(SysUser::getPublicToken, token));
        if (user != null) {
            String cacheKey = CACHE_USER + token;
            Map<String, Object> cached = readCache(cacheKey);
            if (cached != null) {
                return cached;
            }
            Profile profile = resolveUserProfile(user.getUserId());
            if (profile == null) {
                throw new BizException(404, "该用户暂无公开名片");
            }
            Map<String, Object> data = buildData(profile, "ACTIVE");
            writeCache(cacheKey, data);
            return data;
        }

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

    /** 用户当前使用名片：is_active 优先，无 active 取最近更新的一张 */
    private Profile resolveUserProfile(Long userId) {
        List<Profile> list = profileMapper.selectList(new LambdaQueryWrapper<Profile>()
                .eq(Profile::getUserId, userId)
                .orderByDesc(Profile::getIsActive)
                .orderByDesc(Profile::getUpdatedAt)
                .orderByDesc(Profile::getProfileId)
                .last("LIMIT 1"));
        return list.isEmpty() ? null : list.get(0);
    }

    /** 组装落地页数据（驼峰契约） */
    private Map<String, Object> buildData(Profile profile, String cardStatus) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("profile", buildProfileView(profile));
        data.put("themeToken", buildThemeToken(profile));
        data.put("animConfig", buildAnimConfig(profile));
        data.put("dynamicConfig", buildJson(profile != null ? profile.getDynamicConfig() : null));
        data.put("cardStatus", cardStatus);
        data.put("orientation", profile != null ? profile.getOrientation() : "portrait");
        data.put("layoutMode", profile != null ? profile.getLayoutMode() : "free");
        data.put("layoutPreset", profile != null ? profile.getLayoutPreset() : "oversized");
        data.put("themeKey", profile != null ? profile.getThemeKey() : "flow");
        data.put("surfaceConfig", buildJson(profile != null ? profile.getSurfaceConfig() : null));
        data.put("layoutItems", buildJson(profile != null ? profile.getLayoutItems() : null));
        data.put("avatarConfig", buildJson(profile != null ? profile.getAvatarConfig() : null));
        data.put("showPrefixes", profile != null && Boolean.TRUE.equals(profile.getShowPrefixes()));
        data.put("backArt", buildJson(profile != null ? profile.getBackArt() : null));
        data.put("ownerUserToken", resolveOwnerUserToken(profile));
        data.put("shareFields", resolveShareFields(profile));
        return data;
    }

    private String resolveOwnerUserToken(Profile profile) {
        if (profile == null) {
            return null;
        }
        SysUser user = userMapper.selectById(profile.getUserId());
        return user != null ? user.getPublicToken() : null;
    }

    /**
     * 分享白名单：未配置返回 null（不过滤）；配置了则返回规范化后的字段集合（空数组回退默认 ["name","role"]）。
     */
    private List<String> resolveShareFields(Profile profile) {
        if (profile == null || profile.getShareFields() == null || profile.getShareFields().isBlank()) {
            return null;
        }
        List<String> raw = parseStringList(profile.getShareFields());
        if (raw.isEmpty()) {
            return ProfileSchema.DEFAULT_SHARE_FIELDS;
        }
        return raw.stream().map(PublicCardService::canonicalField).distinct().toList();
    }

    private Set<String> shareFieldSet(Profile p) {
        List<String> fields = resolveShareFields(p);
        return fields == null ? null : Set.copyOf(fields);
    }

    private static String canonicalField(String field) {
        return field == null ? "" : ProfileSchema.LEGACY_FIELD_ALIASES.getOrDefault(field, field);
    }

    private Object buildJson(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(json, JsonNode.class);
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

    /**
     * 名片视图：先以公共信息资产补齐空字段，再按 visibility=private 与 share_fields 白名单过滤。
     */
    private Map<String, Object> buildProfileView(Profile p) {
        Map<String, Object> view = new LinkedHashMap<>();
        if (p == null) {
            view.put("displayName", null);
            view.put("title", null);
            view.put("company", null);
            view.put("bio", null);
            view.put("avatar", null);
            view.put("contacts", List.of());
            return view;
        }
        SysUser owner = userMapper.selectById(p.getUserId());
        Map<String, Object> assets = parseObjMap(owner != null ? owner.getIdentityAssets() : null);
        Map<String, String> visibility = parseMap(p.getVisibility());
        Set<String> allowed = shareFieldSet(p);

        putScalar(view, allowed, "name", "displayName", "displayName", firstNonBlank(p.getDisplayName(), strVal(assets.get("name"))), null);
        putScalar(view, allowed, "role", "title", "title", firstNonBlank(p.getTitle(), strVal(assets.get("role"))), visibility.get("title"));
        putScalar(view, allowed, "org", "company", "company", firstNonBlank(p.getCompany(), strVal(assets.get("org"))), visibility.get("company"));
        putScalar(view, allowed, "bio", "bio", "bio", firstNonBlank(p.getBio(), strVal(assets.get("bio"))), visibility.get("bio"));
        putScalar(view, allowed, "avatar", "avatar", "avatar", firstNonBlank(p.getAvatar(), strVal(assets.get("avatar"))), visibility.get("avatar"));

        List<Map<String, Object>> contacts = new ArrayList<>();
        for (Map<String, Object> c : parseList(p.getContacts())) {
            if ("private".equals(c.get("visibility"))) {
                continue;
            }
            Object type = c.get("type");
            if (allowed == null || allowed.contains(canonicalField(type == null ? "" : String.valueOf(type)))) {
                contacts.add(c);
            }
        }
        view.put("contacts", contacts);
        return view;
    }

    private void putScalar(Map<String, Object> view, Set<String> allowed, String field,
                           String key, String legacyKey, String value, String visibility) {
        if (allowed != null && !allowed.contains(field)) {
            return;
        }
        view.put(key, "private".equals(visibility) ? null : value);
        if (!legacyKey.equals(key)) {
            view.put(legacyKey, "private".equals(visibility) ? null : value);
        }
    }

    private String firstNonBlank(String a, String b) {
        return a != null && !a.isBlank() ? a : b;
    }

    private String strVal(Object v) {
        return v == null ? null : String.valueOf(v);
    }

    /** 主题 token：{name, vars}——token_config 层级 JSON 拍平为 CSS 变量 */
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

    private String mapStatus(String activationStatus) {
        return switch (activationStatus == null ? "" : activationStatus) {
            case "active" -> "ACTIVE";
            case "lost" -> "LOST";
            default -> "INACTIVE";
        };
    }

    /** 写访客事件（埋点）：实体卡 token、用户主页 token、名片 token 均可上报 */
    public void recordEvent(String token, String action, String ua, String ip) {
        if (!redis.tryAcquire("tou:evt:" + token + ":" + ip, 30, 60)) {
            throw new BizException(429, "操作过于频繁");
        }
        Long cardCount = cardMapper.selectCount(new LambdaQueryWrapper<PhysicalCard>()
                .eq(PhysicalCard::getPublicToken, token));
        if (cardCount == 0) {
            Long userCount = userMapper.selectCount(new LambdaQueryWrapper<SysUser>()
                    .eq(SysUser::getPublicToken, token));
            if (userCount == 0) {
                Long profileCount = profileMapper.selectCount(new LambdaQueryWrapper<Profile>()
                        .eq(Profile::getPublicToken, token));
                if (profileCount == 0) {
                    throw new BizException(404, "卡片不存在或链接已失效");
                }
            }
        }
        VisitorEvent event = new VisitorEvent();
        event.setToken(token);
        event.setUa(ua != null && ua.length() > 500 ? ua.substring(0, 500) : ua);
        event.setEnv(parseEnv(ua));
        event.setAction(action == null || action.isBlank() ? "view" : action);
        eventMapper.insert(event);
    }

    private String parseEnv(String ua) {
        if (ua == null) {
            return "browser";
        }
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

    private List<String> parseStringList(String json) {
        try {
            List<Object> list = objectMapper.readValue(json, List.class);
            return list == null ? List.of()
                    : list.stream().filter(v -> v != null).map(String::valueOf).collect(Collectors.toList());
        } catch (Exception e) {
            return List.of();
        }
    }
}
