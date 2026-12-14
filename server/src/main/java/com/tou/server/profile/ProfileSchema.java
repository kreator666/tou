package com.tou.server.profile;

import com.tou.server.common.BizException;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * V7 信息资产与名片版式契约常量及校验工具
 */
public final class ProfileSchema {

    private ProfileSchema() {
    }

    /** 公共信息资产 / 可分享标量字段 */
    public static final List<String> IDENTITY_FIELDS = List.of(
            "name", "role", "org", "bio", "phone", "wechat", "email",
            "douyin", "red", "website", "avatar", "brand_logo");

    /** 旧名片字段名 → V7 字段名 */
    public static final Map<String, String> LEGACY_FIELD_ALIASES = Map.of(
            "display_name", "name",
            "title", "role",
            "company", "org");

    public static final List<String> DEFAULT_SHARE_FIELDS = List.of("name", "role");

    public static final Set<String> ORIENTATIONS = Set.of("portrait", "landscape");
    public static final Set<String> LAYOUT_MODES = Set.of("free", "grid");
    public static final Set<String> LAYOUT_PRESETS = Set.of(
            "oversized", "asymmetric", "modular", "minimal", "editorial", "centered");
    public static final Set<String> THEME_KEYS = Set.of(
            "flow", "spectrum", "plasma", "mountain", "sunset",
            "sinkingTide", "tide", "blueArc", "coralGlow", "redCurrent");
    public static final Set<String> SURFACE_STYLES = Set.of("motion", "frosted");
    public static final Set<String> AVATAR_POSITIONS = Set.of("tl", "tr", "bl", "br", "custom");
    public static final Set<String> BACK_ART_TYPES = Set.of("portfolio", "logo", "photo");

    private static final Map<String, Integer> ASSET_MAX_LEN = Map.ofEntries(
            Map.entry("name", 64),
            Map.entry("role", 64),
            Map.entry("org", 128),
            Map.entry("bio", 1000),
            Map.entry("phone", 32),
            Map.entry("wechat", 64),
            Map.entry("email", 254),
            Map.entry("douyin", 64),
            Map.entry("red", 64),
            Map.entry("website", 512),
            Map.entry("avatar", 512),
            Map.entry("brand_logo", 512));

    public static boolean isValidField(String field) {
        return field != null && (IDENTITY_FIELDS.contains(field) || LEGACY_FIELD_ALIASES.containsKey(field));
    }

    /** 校验并规范化公共信息资产：name 必填，其余字段限长且必须为字符串 */
    public static void validateAssets(Map<String, Object> assets) {
        if (assets == null) {
            throw new BizException(400, "信息资产必须为 JSON 对象");
        }
        for (Map.Entry<String, Object> entry : assets.entrySet()) {
            Integer maxLen = ASSET_MAX_LEN.get(entry.getKey());
            if (maxLen == null) {
                throw new BizException(400, "不支持的信息资产字段：" + entry.getKey());
            }
            Object value = entry.getValue();
            if (value != null && !(value instanceof String)) {
                throw new BizException(400, entry.getKey() + " 须为字符串");
            }
            if (value instanceof String s && s.length() > maxLen) {
                throw new BizException(400, entry.getKey() + " 长度不能超过 " + maxLen + " 字符");
            }
        }
        Object name = assets.get("name");
        if (!(name instanceof String s) || s.isBlank()) {
            throw new BizException(400, "name 不能为空");
        }
    }

    public static String requireEnum(Object value, Set<String> allowed, String field) {
        if (value == null || !allowed.contains(String.valueOf(value))) {
            throw new BizException(400, field + " 须为 " + String.join(" / ", allowed));
        }
        return String.valueOf(value);
    }

    public static void validateSurfaceConfig(Object cfg) {
        if (cfg == null) {
            return;
        }
        if (!(cfg instanceof Map<?, ?> map)) {
            throw new BizException(400, "surface_config 必须为 JSON 对象");
        }
        requireEnum(map.get("style"), SURFACE_STYLES, "surface_config.style");
        numberIn(map.get("strength"), 0, 100, "surface_config.strength");
        Object color = map.get("color");
        if (color != null && (!(color instanceof String) || ((String) color).length() > 64)) {
            throw new BizException(400, "surface_config.color 须为不超过 64 字符的颜色字符串");
        }
    }

    @SuppressWarnings("unchecked")
    public static void validateLayoutItems(Object items) {
        if (items == null) {
            return;
        }
        if (!(items instanceof List)) {
            throw new BizException(400, "layout_items 必须为数组");
        }
        List<Object> list = (List<Object>) items;
        if (list.size() > 50) {
            throw new BizException(400, "layout_items 最多 50 项");
        }
        for (Object entry : list) {
            if (!(entry instanceof Map)) {
                throw new BizException(400, "layout_items 元素必须为对象");
            }
            Map<String, Object> item = (Map<String, Object>) entry;
            Object id = item.get("id");
            if (!(id instanceof String s) || s.isBlank() || s.length() > 64) {
                throw new BizException(400, "layout_items.id 须为 1~64 字符的字符串");
            }
            Object field = item.get("field");
            if (field != null && !String.valueOf(field).isBlank() && !isValidField(String.valueOf(field))) {
                throw new BizException(400, "layout_items.field 非法：" + field);
            }
            Object text = item.get("text");
            if (text != null && (!(text instanceof String) || ((String) text).length() > 500)) {
                throw new BizException(400, "layout_items.text 须为不超过 500 字符的字符串");
            }
            numberIn(item.get("x"), 0, 100, "layout_items.x");
            numberIn(item.get("y"), 0, 100, "layout_items.y");
            numberIn(item.get("size"), 10, 40, "layout_items.size");
            if (item.get("hidden") != null && !(item.get("hidden") instanceof Boolean)) {
                throw new BizException(400, "layout_items.hidden 须为布尔值");
            }
            if (item.get("w") != null) {
                numberIn(item.get("w"), 1, 100, "layout_items.w");
            }
            if (item.get("h") != null) {
                numberIn(item.get("h"), 1, 100, "layout_items.h");
            }
            if (item.get("grid_w") != null) {
                intNumberIn(item.get("grid_w"), 1, 40, "layout_items.grid_w");
            }
            if (item.get("grid_h") != null) {
                intNumberIn(item.get("grid_h"), 1, 40, "layout_items.grid_h");
            }
            Object cells = item.get("cells");
            if (cells != null) {
                if (!(cells instanceof List<?> cellList) || cellList.size() > 100) {
                    throw new BizException(400, "layout_items.cells 须为不超过 100 个格位的数组");
                }
                for (Object cell : cellList) {
                    intNumberIn(cell, 0, 1000, "layout_items.cells");
                }
            }
        }
    }

    public static void validateAvatarConfig(Object cfg) {
        if (cfg == null) {
            return;
        }
        if (!(cfg instanceof Map<?, ?> map)) {
            throw new BizException(400, "avatar_config 必须为 JSON 对象");
        }
        if (map.get("visible") != null && !(map.get("visible") instanceof Boolean)) {
            throw new BizException(400, "avatar_config.visible 须为布尔值");
        }
        requireEnum(map.get("position"), AVATAR_POSITIONS, "avatar_config.position");
        if (map.get("x") != null) {
            numberIn(map.get("x"), 0, 100, "avatar_config.x");
        }
        if (map.get("y") != null) {
            numberIn(map.get("y"), 0, 100, "avatar_config.y");
        }
    }

    public static void validateBackArt(Object art) {
        if (art == null) {
            return;
        }
        if (!(art instanceof Map<?, ?> map)) {
            throw new BizException(400, "back_art 必须为 JSON 对象");
        }
        requireEnum(map.get("type"), BACK_ART_TYPES, "back_art.type");
        Object mediaUrl = map.get("media_url");
        if (!(mediaUrl instanceof String s) || s.isBlank() || s.length() > 512) {
            throw new BizException(400, "back_art.media_url 须为 1~512 字符的非空字符串");
        }
        Object title = map.get("title");
        if (title != null && (!(title instanceof String) || ((String) title).length() > 128)) {
            throw new BizException(400, "back_art.title 须为不超过 128 字符的字符串");
        }
    }

    public static void validateShareFields(Object fields) {
        if (fields == null) {
            return;
        }
        if (!(fields instanceof List<?> list)) {
            throw new BizException(400, "share_fields 必须为字段名数组");
        }
        for (Object f : list) {
            if (!(f instanceof String) || !isValidField((String) f)) {
                throw new BizException(400, "share_fields 含非法字段名：" + f);
            }
        }
    }

    public static double numberIn(Object v, double min, double max, String field) {
        if (!(v instanceof Number)) {
            throw new BizException(400, field + " 须为 " + min + " ~ " + max + " 的数值");
        }
        double d = ((Number) v).doubleValue();
        if (Double.isNaN(d) || d < min || d > max) {
            throw new BizException(400, field + " 须在 " + min + " ~ " + max + " 之间");
        }
        return d;
    }

    private static int intNumberIn(Object v, int min, int max, String field) {
        double d = numberIn(v, min, max, field);
        if (d != Math.floor(d)) {
            throw new BizException(400, field + " 须为整数");
        }
        return (int) d;
    }
}
