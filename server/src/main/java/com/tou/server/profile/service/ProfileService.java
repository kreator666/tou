package com.tou.server.profile.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.card.entity.PhysicalCard;
import com.tou.server.card.mapper.PhysicalCardMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.PublicTokenGenerator;
import com.tou.server.common.redis.RedisHelper;
import com.tou.server.profile.entity.Profile;
import com.tou.server.profile.mapper.ProfileMapper;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 名片服务：创建/编辑/查询，响应中 contacts/visibility 以 JSON 对象下发（非字符串）
 */
@Service
public class ProfileService {

    private final ProfileMapper profileMapper;
    private final PhysicalCardMapper cardMapper;
    private final RedisHelper redis;
    private final ObjectMapper objectMapper;

    public ProfileService(ProfileMapper profileMapper, PhysicalCardMapper cardMapper,
                          RedisHelper redis, ObjectMapper objectMapper) {
        this.profileMapper = profileMapper;
        this.cardMapper = cardMapper;
        this.redis = redis;
        this.objectMapper = objectMapper;
    }

    /** 创建名片：首个名片自动设为主名片；ADR-008 创建即生成公开 token */
    public Map<String, Object> create(Long userId, Map<String, Object> body) {
        Profile p = new Profile();
        p.setUserId(userId);
        applyFields(p, body);
        if (p.getDisplayName() == null || p.getDisplayName().isBlank()) {
            throw new BizException(400, "display_name 不能为空");
        }
        Long count = profileMapper.selectCount(new LambdaQueryWrapper<Profile>().eq(Profile::getUserId, userId));
        p.setIsDefault(count == 0);
        // 名片级公开 token：128bit base62，与卡片 token 同规则
        p.setPublicToken(PublicTokenGenerator.generate());
        profileMapper.insert(p);
        return toView(p);
    }

    /** 当前用户主名片（优先 is_default，其次最新），无名片返回 null */
    public Map<String, Object> mine(Long userId) {
        Profile p = getMineEntity(userId);
        return p == null ? null : toView(p);
    }

    /** 当前用户主名片实体（激活绑卡等内部使用） */
    public Profile getMineEntity(Long userId) {
        List<Profile> list = profileMapper.selectList(new LambdaQueryWrapper<Profile>()
                .eq(Profile::getUserId, userId)
                .orderByDesc(Profile::getIsDefault)
                .orderByDesc(Profile::getUpdatedAt)
                .last("LIMIT 1"));
        return list.isEmpty() ? null : list.get(0);
    }

    /** 编辑名片（含字段级可见性），仅允许本人名片 */
    public Map<String, Object> update(Long userId, Long profileId, Map<String, Object> body) {
        Profile p = profileMapper.selectById(profileId);
        if (p == null || !p.getUserId().equals(userId)) {
            throw BizException.notFound("名片");
        }
        applyFields(p, body);
        p.setUpdatedAt(LocalDateTime.now());
        profileMapper.updateById(p);
        evictCardCache(profileId);
        return toView(p);
    }

    /** 名片变更后失效落地页缓存（绑定卡片的卡 token + 名片自身 token） */
    private void evictCardCache(Long profileId) {
        List<PhysicalCard> cards = cardMapper.selectList(new LambdaQueryWrapper<PhysicalCard>()
                .eq(PhysicalCard::getProfileId, profileId));
        for (PhysicalCard c : cards) {
            redis.evict("tou:p:card:" + c.getPublicToken());
        }
        Profile p = profileMapper.selectById(profileId);
        if (p != null && p.getPublicToken() != null) {
            redis.evict("tou:p:profile:" + p.getPublicToken());
        }
    }

    /** 应用请求字段（蛇形/驼峰键均兼容，由 Jackson 全局 SNAKE_CASE 反序列化前的 Map 原样读取） */
    private void applyFields(Profile p, Map<String, Object> body) {
        if (body.containsKey("display_name") || body.containsKey("displayName")) {
            p.setDisplayName(str(body, "display_name", "displayName"));
        }
        if (body.containsKey("title")) {
            p.setTitle(str(body, "title"));
        }
        if (body.containsKey("company")) {
            p.setCompany(str(body, "company"));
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
        if (body.containsKey("dynamic_config") || body.containsKey("dynamicConfig")) {
            Object cfg = body.containsKey("dynamic_config")
                    ? body.get("dynamic_config") : body.get("dynamicConfig");
            validateDynamicConfig(cfg);
            p.setDynamicConfig(cfg == null ? null : toJson(cfg));
        }
    }

    /** 动态展示区合法 mode 枚举 */
    private static final java.util.Set<String> DYNAMIC_MODES = java.util.Set.of("canvas", "video", "template");

    /**
     * 动态展示区配置校验（ADR-006 修订）：
     * mode 必填且枚举合法；video 模式必须有 video_url；
     * decorations ≤10 个，x/y ∈ [0,1]，scale ∈ [0.5,2]；
     * text_pos / person_pos（名字头衔、像素小人自定义位置）x/y ∈ [0,1]；
     * show_person 须为布尔。非法抛 400。
     */
    @SuppressWarnings("unchecked")
    private void validateDynamicConfig(Object cfg) {
        if (cfg == null) {
            return; // 允许清空配置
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
                numberIn(deco.get("x"), 0, 1, "decorations.x");
                numberIn(deco.get("y"), 0, 1, "decorations.y");
                numberIn(deco.getOrDefault("scale", 1), 0.5, 2, "decorations.scale");
            }
        }
        Object textPos = map.get("text_pos");
        if (textPos != null) {
            if (!(textPos instanceof Map)) {
                throw new BizException(400, "text_pos 必须为对象");
            }
            Map<?, ?> tp = (Map<?, ?>) textPos;
            numberIn(tp.get("x"), 0, 1, "text_pos.x");
            numberIn(tp.get("y"), 0, 1, "text_pos.y");
        }
        Object personPos = map.get("person_pos");
        if (personPos != null) {
            if (!(personPos instanceof Map)) {
                throw new BizException(400, "person_pos 必须为对象");
            }
            Map<?, ?> pp = (Map<?, ?>) personPos;
            numberIn(pp.get("x"), 0, 1, "person_pos.x");
            numberIn(pp.get("y"), 0, 1, "person_pos.y");
        }
        Object showPerson = map.get("show_person");
        if (showPerson != null && !(showPerson instanceof Boolean)) {
            throw new BizException(400, "show_person 须为布尔值");
        }
    }

    /** 数值范围校验（缺失或越界抛 400），返回数值 */
    private double numberIn(Object v, double min, double max, String field) {
        if (!(v instanceof Number)) {
            throw new BizException(400, field + " 须为 " + min + " ~ " + max + " 的数值");
        }
        double d = ((Number) v).doubleValue();
        if (d < min || d > max) {
            throw new BizException(400, field + " 须在 " + min + " ~ " + max + " 之间");
        }
        return d;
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
