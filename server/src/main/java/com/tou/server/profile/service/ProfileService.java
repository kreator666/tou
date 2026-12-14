package com.tou.server.profile.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.account.service.AccountService;
import com.tou.server.card.entity.PhysicalCard;
import com.tou.server.card.mapper.PhysicalCardMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.PublicTokenGenerator;
import com.tou.server.common.redis.RedisHelper;
import com.tou.server.profile.ProfileSchema;
import com.tou.server.profile.entity.Profile;
import com.tou.server.profile.mapper.ProfileMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 名片服务：多名片 CRUD / 当前名片切换 / 字段级可见性与 V7 版式校验；
 * 响应中 contacts/visibility 及 V7 JSONB 字段以 JSON 对象下发（非字符串）
 */
@Service
public class ProfileService {

    private static final Set<String> DYNAMIC_MODES = Set.of("canvas", "video", "template");

    private final ProfileMapper profileMapper;
    private final PhysicalCardMapper cardMapper;
    private final SysUserMapper userMapper;
    private final AccountService accountService;
    private final RedisHelper redis;
    private final ObjectMapper objectMapper;

    public ProfileService(ProfileMapper profileMapper, PhysicalCardMapper cardMapper,
                          SysUserMapper userMapper, AccountService accountService,
                          RedisHelper redis, ObjectMapper objectMapper) {
        this.profileMapper = profileMapper;
        this.cardMapper = cardMapper;
        this.userMapper = userMapper;
        this.accountService = accountService;
        this.redis = redis;
        this.objectMapper = objectMapper;
    }

    /** 当前用户全部名片：is_active 优先，其次 updated_at 倒序 */
    public List<Map<String, Object>> listMine(Long userId) {
        return profileMapper.selectList(new LambdaQueryWrapper<Profile>()
                        .eq(Profile::getUserId, userId)
                        .orderByDesc(Profile::getIsActive)
                        .orderByDesc(Profile::getUpdatedAt)
                        .orderByDesc(Profile::getProfileId))
                .stream().map(this::toView).toList();
    }

    /**
     * 创建名片：支持从公共信息资产初始化；用户首张名片自动设为当前名片；
     * 创建即生成公开 token（ADR-008）
     */
    @Transactional
    public Map<String, Object> create(Long userId, Map<String, Object> body) {
        Long count = profileMapper.selectCount(new LambdaQueryWrapper<Profile>()
                .eq(Profile::getUserId, userId));
        boolean first = count == 0;
        boolean activate = first || boolValue(body, "is_active", "isActive");

        Profile p = new Profile();
        p.setUserId(userId);
        if (!hasAny(body, "display_name", "displayName", "name")) {
            Map<String, Object> assets = accountService.getAssets(userId);
            p.setDisplayName(strVal(assets.get("name")));
            p.setTitle(strVal(assets.get("role")));
            p.setCompany(strVal(assets.get("org")));
            p.setBio(strVal(assets.get("bio")));
            p.setAvatar(strVal(assets.get("avatar")));
            List<Map<String, Object>> contacts = assets.entrySet().stream()
                    .filter(e -> !List.of("name", "role", "org", "bio", "avatar").contains(e.getKey()))
                    .filter(e -> e.getValue() != null && !String.valueOf(e.getValue()).isBlank())
                    .map(e -> {
                        Map<String, Object> c = new LinkedHashMap<String, Object>();
                        c.put("type", e.getKey());
                        c.put("value", String.valueOf(e.getValue()));
                        c.put("visibility", "public");
                        return c;
                    }).toList();
            if (!contacts.isEmpty()) {
                p.setContacts(toJson(contacts));
            }
        }
        applyFields(p, body);
        requireDisplayName(p.getDisplayName());

        p.setIsActive(activate);
        p.setIsDefault(first);
        p.setPublicToken(PublicTokenGenerator.generate());
        if (activate) {
            clearOtherActive(userId, null);
        }
        profileMapper.insert(p);
        if (activate && !first) {
            syncDefaultFlag(p.getProfileId(), userId);
        }
        evictUserCache(userId);
        return toView(p);
    }

    /** 当前用户名片（优先 is_active，其次 is_default 与最新更新），无名片返回 null */
    public Map<String, Object> mine(Long userId) {
        Profile p = getMineEntity(userId);
        return p == null ? null : toView(p);
    }

    /** 当前用户名片实体（公开解析、激活绑卡、下单快照等内部使用） */
    public Profile getMineEntity(Long userId) {
        List<Profile> list = profileMapper.selectList(new LambdaQueryWrapper<Profile>()
                .eq(Profile::getUserId, userId)
                .orderByDesc(Profile::getIsActive)
                .orderByDesc(Profile::getIsDefault)
                .orderByDesc(Profile::getUpdatedAt)
                .orderByDesc(Profile::getProfileId)
                .last("LIMIT 1"));
        return list.isEmpty() ? null : list.get(0);
    }

    /** 编辑名片（含字段级可见性与 V7 版式配置），仅允许本人名片 */
    @Transactional
    public Map<String, Object> update(Long userId, Long profileId, Map<String, Object> body) {
        Profile p = mustOwn(userId, profileId);
        applyFields(p, body);
        requireDisplayName(p.getDisplayName());
        p.setUpdatedAt(LocalDateTime.now());
        profileMapper.updateById(p);
        if (boolValue(body, "is_active", "isActive")) {
            clearOtherActive(userId, profileId);
            syncDefaultFlag(profileId, userId);
            evictUserCache(userId);
        }
        evictCardCache(profileId);
        return toView(p);
    }

    /** 切换当前使用名片：事务内互斥置位，唯一主页 URL 不变、内容随切换更新 */
    @Transactional
    public Map<String, Object> activate(Long userId, Long profileId) {
        Profile p = mustOwn(userId, profileId);
        clearOtherActive(userId, profileId);
        p.setIsActive(true);
        p.setIsDefault(true);
        p.setUpdatedAt(LocalDateTime.now());
        profileMapper.updateById(p);
        syncDefaultFlag(profileId, userId);
        evictUserCache(userId);
        return toView(p);
    }

    /** 删除名片（允许删到 0 张）；删除当前名片时自动将最近更新的剩余名片设为当前 */
    @Transactional
    public void delete(Long userId, Long profileId) {
        Profile p = mustOwn(userId, profileId);
        Long boundCards = cardMapper.selectCount(new LambdaQueryWrapper<PhysicalCard>()
                .eq(PhysicalCard::getProfileId, profileId));
        if (boundCards != null && boundCards > 0) {
            throw new BizException(400, "该名片已绑定实体卡，无法删除");
        }
        boolean wasActive = Boolean.TRUE.equals(p.getIsActive());
        profileMapper.deleteById(profileId);
        evictCardCache(p);
        if (wasActive) {
            List<Profile> rest = profileMapper.selectList(new LambdaQueryWrapper<Profile>()
                    .eq(Profile::getUserId, userId)
                    .orderByDesc(Profile::getUpdatedAt)
                    .orderByDesc(Profile::getProfileId)
                    .last("LIMIT 1"));
            if (!rest.isEmpty()) {
                Profile next = rest.get(0);
                next.setIsActive(true);
                next.setIsDefault(true);
                next.setUpdatedAt(LocalDateTime.now());
                profileMapper.updateById(next);
                clearOtherDefault(userId, next.getProfileId());
            }
            evictUserCache(userId);
        }
    }

    private Profile mustOwn(Long userId, Long profileId) {
        Profile p = profileMapper.selectById(profileId);
        if (p == null || !p.getUserId().equals(userId)) {
            throw BizException.notFound("名片");
        }
        return p;
    }

    private void clearOtherActive(Long userId, Long keepProfileId) {
        LambdaUpdateWrapper<Profile> wrapper = new LambdaUpdateWrapper<Profile>()
                .eq(Profile::getUserId, userId)
                .set(Profile::getIsActive, false)
                .set(Profile::getIsDefault, false);
        if (keepProfileId != null) {
            wrapper.ne(Profile::getProfileId, keepProfileId);
        }
        profileMapper.update(null, wrapper);
    }

    private void syncDefaultFlag(Long profileId, Long userId) {
        profileMapper.update(null, new LambdaUpdateWrapper<Profile>()
                .eq(Profile::getUserId, userId)
                .ne(Profile::getProfileId, profileId)
                .set(Profile::getIsDefault, false));
        profileMapper.update(null, new LambdaUpdateWrapper<Profile>()
                .eq(Profile::getProfileId, profileId)
                .set(Profile::getIsDefault, true));
    }

    private void clearOtherDefault(Long userId, Long keepProfileId) {
        profileMapper.update(null, new LambdaUpdateWrapper<Profile>()
                .eq(Profile::getUserId, userId)
                .ne(Profile::getProfileId, keepProfileId)
                .set(Profile::getIsDefault, false));
    }

    private void requireDisplayName(String displayName) {
        if (displayName == null || displayName.isBlank()) {
            throw new BizException(400, "display_name 不能为空");
        }
        if (displayName.length() > 64) {
            throw new BizException(400, "display_name 长度不能超过 64 字符");
        }
    }

    /** 名片变更后失效落地页缓存（绑定卡片的卡 token + 名片自身 token + 用户主页 token） */
    private void evictCardCache(Long profileId) {
        Profile p = profileMapper.selectById(profileId);
        if (p != null) {
            evictCardCache(p);
        }
    }

    private void evictCardCache(Profile p) {
        List<PhysicalCard> cards = cardMapper.selectList(new LambdaQueryWrapper<PhysicalCard>()
                .eq(PhysicalCard::getProfileId, p.getProfileId()));
        for (PhysicalCard c : cards) {
            redis.evict("tou:p:card:" + c.getPublicToken());
        }
        if (p.getPublicToken() != null) {
            redis.evict("tou:p:profile:" + p.getPublicToken());
        }
        evictUserCache(p.getUserId());
    }

    private void evictUserCache(Long userId) {
        SysUser user = userMapper.selectById(userId);
        if (user != null && user.getPublicToken() != null) {
            redis.evict(AccountService.CACHE_USER_PREFIX + user.getPublicToken());
        }
    }

    /** 应用请求字段（蛇形/驼峰键均兼容，由 Map 原样读取） */
    private void applyFields(Profile p, Map<String, Object> body) {
        if (hasAny(body, "display_name", "displayName", "name")) {
            p.setDisplayName(str(body, "display_name", "displayName", "name"));
        }
        if (body.containsKey("title")) {
            p.setTitle(str(body, "title"));
        } else if (body.containsKey("role")) {
            p.setTitle(str(body, "role"));
        }
        if (body.containsKey("company")) {
            p.setCompany(str(body, "company"));
        } else if (body.containsKey("org")) {
            p.setCompany(str(body, "org"));
        }
        if (body.containsKey("bio")) {
            p.setBio(str(body, "bio"));
        }
        if (body.containsKey("avatar")) {
            p.setAvatar(str(body, "avatar"));
        }
        if (body.containsKey("contacts")) {
            p.setContacts(toJson(body.get("contacts")));
        }
        if (body.containsKey("visibility")) {
            p.setVisibility(toJson(body.get("visibility")));
        }
        if (hasAny(body, "dynamic_config", "dynamicConfig")) {
            Object cfg = body.containsKey("dynamic_config")
                    ? body.get("dynamic_config") : body.get("dynamicConfig");
            validateDynamicConfig(cfg);
            p.setDynamicConfig(cfg == null ? null : toJson(cfg));
        }
        if (body.containsKey("orientation")) {
            p.setOrientation(ProfileSchema.requireEnum(
                    body.get("orientation"), ProfileSchema.ORIENTATIONS, "orientation"));
        }
        if (hasAny(body, "layout_mode", "layoutMode")) {
            Object v = hasAny(body, "layout_mode") ? body.get("layout_mode") : body.get("layoutMode");
            p.setLayoutMode(ProfileSchema.requireEnum(v, ProfileSchema.LAYOUT_MODES, "layout_mode"));
        }
        if (hasAny(body, "layout_preset", "layoutPreset")) {
            Object v = hasAny(body, "layout_preset") ? body.get("layout_preset") : body.get("layoutPreset");
            p.setLayoutPreset(ProfileSchema.requireEnum(v, ProfileSchema.LAYOUT_PRESETS, "layout_preset"));
        }
        if (hasAny(body, "theme_key", "themeKey")) {
            Object v = hasAny(body, "theme_key") ? body.get("theme_key") : body.get("themeKey");
            p.setThemeKey(ProfileSchema.requireEnum(v, ProfileSchema.THEME_KEYS, "theme_key"));
        }
        if (hasAny(body, "surface_config", "surfaceConfig")) {
            Object cfg = hasAny(body, "surface_config") ? body.get("surface_config") : body.get("surfaceConfig");
            ProfileSchema.validateSurfaceConfig(cfg);
            p.setSurfaceConfig(cfg == null ? null : toJson(cfg));
        }
        if (hasAny(body, "layout_items", "layoutItems")) {
            Object items = hasAny(body, "layout_items") ? body.get("layout_items") : body.get("layoutItems");
            ProfileSchema.validateLayoutItems(items);
            p.setLayoutItems(items == null ? null : toJson(items));
        }
        if (hasAny(body, "avatar_config", "avatarConfig")) {
            Object cfg = hasAny(body, "avatar_config") ? body.get("avatar_config") : body.get("avatarConfig");
            ProfileSchema.validateAvatarConfig(cfg);
            p.setAvatarConfig(cfg == null ? null : toJson(cfg));
        }
        if (hasAny(body, "show_prefixes", "showPrefixes")) {
            Object v = hasAny(body, "show_prefixes") ? body.get("show_prefixes") : body.get("showPrefixes");
            if (!(v instanceof Boolean b)) {
                throw new BizException(400, "show_prefixes 须为布尔值");
            }
            p.setShowPrefixes(b);
        }
        if (hasAny(body, "share_fields", "shareFields")) {
            Object v = hasAny(body, "share_fields") ? body.get("share_fields") : body.get("shareFields");
            ProfileSchema.validateShareFields(v);
            p.setShareFields(toJson(v));
        }
        if (hasAny(body, "back_art", "backArt")) {
            Object art = hasAny(body, "back_art") ? body.get("back_art") : body.get("backArt");
            ProfileSchema.validateBackArt(art);
            p.setBackArt(art == null ? null : toJson(art));
        }
    }

    /**
     * 动态展示区配置校验（ADR-006 修订）：
     * mode 必填且枚举合法；video 模式必须有 video_url；
     * decorations ≤10 个，x/y ∈ [0,1]，scale ∈ [0.5,2]；
     * text_pos / person_pos x/y ∈ [0,1]；show_person 须为布尔。非法抛 400。
     */
    @SuppressWarnings("unchecked")
    private void validateDynamicConfig(Object cfg) {
        if (cfg == null) {
            return;
        }
        if (!(cfg instanceof Map)) {
            throw new BizException(400, "dynamic_config 必须为 JSON 对象");
        }
        Map<String, Object> map = (Map<String, Object>) cfg;
        Object mode = map.get("mode");
        if (mode == null || !DYNAMIC_MODES.contains(String.valueOf(mode))) {
            throw new BizException(400, "dynamic_config.mode 须为 canvas / video / template");
        }
        if ("video".equals(mode)
                && (map.get("video_url") == null || String.valueOf(map.get("video_url")).isBlank())) {
            throw new BizException(400, "video 模式必须提供 video_url");
        }
        Object decorations = map.get("decorations");
        if (decorations != null) {
            if (!(decorations instanceof List)) {
                throw new BizException(400, "decorations 必须为数组");
            }
            List<?> list = (List<?>) decorations;
            if (list.size() > 10) {
                throw new BizException(400, "decorations 最多 10 个");
            }
            for (Object item : list) {
                if (!(item instanceof Map)) {
                    throw new BizException(400, "decorations 元素必须为对象");
                }
                Map<String, Object> deco = (Map<String, Object>) item;
                ProfileSchema.numberIn(deco.get("x"), 0, 1, "decorations.x");
                ProfileSchema.numberIn(deco.get("y"), 0, 1, "decorations.y");
                ProfileSchema.numberIn(deco.getOrDefault("scale", 1), 0.5, 2, "decorations.scale");
            }
        }
        Object textPos = map.get("text_pos");
        if (textPos != null) {
            if (!(textPos instanceof Map)) {
                throw new BizException(400, "text_pos 必须为对象");
            }
            Map<?, ?> tp = (Map<?, ?>) textPos;
            ProfileSchema.numberIn(tp.get("x"), 0, 1, "text_pos.x");
            ProfileSchema.numberIn(tp.get("y"), 0, 1, "text_pos.y");
        }
        Object personPos = map.get("person_pos");
        if (personPos != null) {
            if (!(personPos instanceof Map)) {
                throw new BizException(400, "person_pos 必须为对象");
            }
            Map<?, ?> pp = (Map<?, ?>) personPos;
            ProfileSchema.numberIn(pp.get("x"), 0, 1, "person_pos.x");
            ProfileSchema.numberIn(pp.get("y"), 0, 1, "person_pos.y");
        }
        Object showPerson = map.get("show_person");
        if (showPerson != null && !(showPerson instanceof Boolean)) {
            throw new BizException(400, "show_person 须为布尔值");
        }
    }

    private String str(Map<String, Object> body, String... keys) {
        for (String k : keys) {
            Object v = body.get(k);
            if (v != null) {
                return String.valueOf(v);
            }
        }
        return null;
    }

    private boolean hasAny(Map<String, Object> body, String... keys) {
        for (String k : keys) {
            if (body.containsKey(k)) {
                return true;
            }
        }
        return false;
    }

    private boolean boolValue(Map<String, Object> body, String... keys) {
        for (String k : keys) {
            Object v = body.get(k);
            if (v != null) {
                return Boolean.parseBoolean(String.valueOf(v));
            }
        }
        return false;
    }

    private String strVal(Object v) {
        return v == null ? null : String.valueOf(v);
    }

    private String toJson(Object v) {
        try {
            return objectMapper.writeValueAsString(v);
        } catch (Exception e) {
            throw new BizException(400, "JSON 字段格式错误");
        }
    }

    /** 实体 → 下发视图：JSONB 字段还原为对象，键保持下划线契约 */
    public Map<String, Object> toView(Profile p) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("profile_id", p.getProfileId());
        view.put("user_id", p.getUserId());
        view.put("display_name", p.getDisplayName());
        view.put("title", p.getTitle());
        view.put("company", p.getCompany());
        view.put("bio", p.getBio());
        view.put("avatar", p.getAvatar());
        view.put("contacts", parseJson(p.getContacts(), List.of()));
        view.put("visibility", parseJson(p.getVisibility(), Map.of()));
        view.put("public_token", p.getPublicToken());
        view.put("dynamic_config", parseJson(p.getDynamicConfig(), null));
        view.put("is_default", p.getIsDefault());
        view.put("is_active", p.getIsActive());
        view.put("orientation", p.getOrientation());
        view.put("layout_mode", p.getLayoutMode());
        view.put("layout_preset", p.getLayoutPreset());
        view.put("theme_key", p.getThemeKey());
        view.put("surface_config", parseJson(p.getSurfaceConfig(), null));
        view.put("layout_items", parseJson(p.getLayoutItems(), null));
        view.put("avatar_config", parseJson(p.getAvatarConfig(), null));
        view.put("show_prefixes", p.getShowPrefixes());
        view.put("share_fields", parseJson(p.getShareFields(), ProfileSchema.DEFAULT_SHARE_FIELDS));
        view.put("back_art", parseJson(p.getBackArt(), null));
        view.put("created_at", p.getCreatedAt());
        view.put("updated_at", p.getUpdatedAt());
        return view;
    }

    public Object parseJson(String json, Object defaultValue) {
        if (json == null || json.isBlank()) {
            return defaultValue;
        }
        try {
            return objectMapper.readValue(json, JsonNode.class);
        } catch (Exception e) {
            return defaultValue;
        }
    }
}
