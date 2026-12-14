package com.tou.server.template.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.common.BizException;
import com.tou.server.profile.ProfileSchema;
import com.tou.server.template.entity.CardTemplate;
import com.tou.server.template.mapper.CardTemplateMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 用户自存名片排版模板：列表（创建时间倒序）、保存（无 id 新增 / 带本人 id 覆盖更新）、仅本人可删
 */
@Service
public class CardTemplateService {

    private static final Set<String> KINDS = Set.of("dynamic", "static");

    private final CardTemplateMapper cardTemplateMapper;
    private final ObjectMapper objectMapper;

    public CardTemplateService(CardTemplateMapper cardTemplateMapper, ObjectMapper objectMapper) {
        this.cardTemplateMapper = cardTemplateMapper;
        this.objectMapper = objectMapper;
    }

    /** 当前用户自存模板列表（按 created_at 倒序，同刻按 id 倒序） */
    public List<Map<String, Object>> listMine(Long userId) {
        return cardTemplateMapper.selectList(new LambdaQueryWrapper<CardTemplate>()
                        .eq(CardTemplate::getUserId, userId)
                        .orderByDesc(CardTemplate::getCreatedAt)
                        .orderByDesc(CardTemplate::getId))
                .stream().map(this::toView).toList();
    }

    /** 保存模板：校验名称与版式配置；未传 id 时新增，传本人模板 id 时覆盖更新 */
    @Transactional
    public Map<String, Object> save(Long userId, Map<String, Object> body) {
        if (body == null) {
            throw new BizException(400, "请求体不能为空");
        }
        String name = requireName(body.get("name"));
        Long id = parseOptionalId(body.get("id"));
        OffsetDateTime now = OffsetDateTime.now();
        CardTemplate tpl;
        if (id != null) {
            tpl = mustOwn(userId, id);
        } else {
            tpl = new CardTemplate();
            tpl.setUserId(userId);
            tpl.setCreatedAt(now);
        }
        tpl.setName(name);
        tpl.setKind(stringEnum(body, "kind", KINDS, "dynamic"));
        tpl.setThemeKey(stringEnum(body, "theme_key", ProfileSchema.THEME_KEYS, "flow"));
        tpl.setOrientation(stringEnum(body, "orientation", ProfileSchema.ORIENTATIONS, "portrait"));
        tpl.setLayoutMode(stringEnum(body, "layout_mode", ProfileSchema.LAYOUT_MODES, "free"));
        tpl.setLayoutPreset(stringEnum(body, "layout_preset", ProfileSchema.LAYOUT_PRESETS, "oversized"));
        tpl.setShowPrefixes(boolValue(body.get("show_prefixes")));
        Object items = body.containsKey("layout_items") ? body.get("layout_items") : body.get("items");
        if (items == null) {
            items = List.of();
        }
        ProfileSchema.validateLayoutItems(items);
        tpl.setLayoutItems(toJson(items));
        Object surface = hasAny(body, "surface_config", "surfaceConfig")
                ? (body.containsKey("surface_config") ? body.get("surface_config") : body.get("surfaceConfig"))
                : null;
        ProfileSchema.validateSurfaceConfig(surface);
        tpl.setSurfaceConfig(surface == null ? null : toJson(surface));
        Object avatar = hasAny(body, "avatar_config", "avatarConfig")
                ? (body.containsKey("avatar_config") ? body.get("avatar_config") : body.get("avatarConfig"))
                : null;
        ProfileSchema.validateAvatarConfig(avatar);
        tpl.setAvatarConfig(avatar == null ? null : toJson(avatar));
        tpl.setUpdatedAt(now);
        if (id != null) {
            cardTemplateMapper.updateById(tpl);
        } else {
            cardTemplateMapper.insert(tpl);
        }
        return toView(tpl);
    }

    /** 删除模板（仅本人可删，他人模板返回 404） */
    public void delete(Long userId, Long id) {
        CardTemplate tpl = mustOwn(userId, id);
        cardTemplateMapper.deleteById(tpl.getId());
    }

    private CardTemplate mustOwn(Long userId, Long id) {
        CardTemplate tpl = cardTemplateMapper.selectById(id);
        if (tpl == null || !tpl.getUserId().equals(userId)) {
            throw BizException.notFound("模板");
        }
        return tpl;
    }

    private String requireName(Object raw) {
        if (!(raw instanceof String s) || s.isBlank()) {
            throw new BizException(400, "模板名称不能为空");
        }
        String name = s.trim();
        if (name.length() > 64) {
            throw new BizException(400, "模板名称长度不能超过 64 字符");
        }
        return name;
    }

    private Long parseOptionalId(Object raw) {
        if (raw == null || (raw instanceof String s && s.isBlank())) {
            return null;
        }
        long id;
        if (raw instanceof Number n) {
            id = n.longValue();
        } else {
            try {
                id = Long.parseLong(String.valueOf(raw).trim());
            } catch (NumberFormatException e) {
                throw new BizException(400, "模板 id 非法");
            }
        }
        if (id <= 0) {
            throw new BizException(400, "模板 id 非法");
        }
        return id;
    }

    private String stringEnum(Map<String, Object> body, String key, Set<String> allowed, String defaultValue) {
        Object v = body.get(key);
        if (v == null) {
            return defaultValue;
        }
        return ProfileSchema.requireEnum(v, allowed, key);
    }

    private Boolean boolValue(Object v) {
        if (v == null) {
            return false;
        }
        if (!(v instanceof Boolean b)) {
            throw new BizException(400, "show_prefixes 须为布尔值");
        }
        return b;
    }

    private boolean hasAny(Map<String, Object> body, String... keys) {
        for (String k : keys) {
            if (body.containsKey(k)) {
                return true;
            }
        }
        return false;
    }

    private Map<String, Object> toView(CardTemplate tpl) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("id", String.valueOf(tpl.getId()));
        view.put("user_id", tpl.getUserId());
        view.put("name", tpl.getName());
        view.put("kind", tpl.getKind());
        view.put("theme_key", tpl.getThemeKey());
        view.put("orientation", tpl.getOrientation());
        view.put("layout_mode", tpl.getLayoutMode());
        view.put("layout_preset", tpl.getLayoutPreset());
        view.put("show_prefixes", Boolean.TRUE.equals(tpl.getShowPrefixes()));
        view.put("layout_items", parseJson(tpl.getLayoutItems(), List.of()));
        view.put("surface_config", parseJson(tpl.getSurfaceConfig(), null));
        view.put("avatar_config", parseJson(tpl.getAvatarConfig(), null));
        view.put("created_at", tpl.getCreatedAt());
        view.put("updated_at", tpl.getUpdatedAt());
        return view;
    }

    private Object parseJson(String json, Object defaultValue) {
        if (json == null || json.isBlank()) {
            return defaultValue;
        }
        try {
            return objectMapper.readValue(json, JsonNode.class);
        } catch (Exception e) {
            return defaultValue;
        }
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new BizException(400, "JSON 字段格式错误");
        }
    }
}
