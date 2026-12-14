package com.tou.server.design.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.common.BizException;
import com.tou.server.design.entity.CardDesign;
import com.tou.server.design.mapper.CardDesignMapper;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 设计稿服务：保存 artwork JSON + 服务端自动预检
 * （V7 打印网格占格/冲突/二维码预留区校验，兼容旧 mm 自由图层最小字号 / 安全区 / 二维码预检，架构 4.4）
 */
@Service
public class DesignService {

    /** 标准卡尺寸 mm */
    private static final double CARD_W = 85.6;
    private static final double CARD_H = 54;
    /** 默认出血/安全区 mm */
    private static final double DEFAULT_BLEED = 3;
    private static final double DEFAULT_SAFE = 3;
    /** 最小字号 pt */
    private static final double MIN_FONT_SIZE = 6;

    private static final int GRID_TOTAL = 40;
    private static final int PORTRAIT_COLS = 4;
    private static final int PORTRAIT_ROWS = 10;
    private static final int LANDSCAPE_COLS = 10;
    private static final int LANDSCAPE_ROWS = 4;
    private static final int PORTRAIT_QR_START = 22;
    /** 竖版背码区 (col 2..3, row 5..8) 顺时针旋转 90° 至 10×4 网格后的起始格 (col 1..4, row 2..3) */
    private static final int LANDSCAPE_QR_START = 21;
    private static final double MIN_GRID_FONT_PX = 10;

    private final CardDesignMapper designMapper;
    private final ObjectMapper objectMapper;

    public DesignService(CardDesignMapper designMapper, ObjectMapper objectMapper) {
        this.designMapper = designMapper;
        this.objectMapper = objectMapper;
    }

    /** 保存设计稿：新建或按 design_id 更新；保存后重置为待预检 */
    public CardDesign save(Long userId, Long designId, Long templateId, Object artwork) {
        String artworkJson = toJson(artwork);
        CardDesign design;
        if (designId != null) {
            design = designMapper.selectById(designId);
            if (design == null || !design.getUserId().equals(userId)) {
                throw BizException.notFound("设计稿");
            }
            design.setTemplateId(templateId);
            design.setArtwork(artworkJson);
            design.setProofStatus("待预检");
            design.setRejectReason(null);
            design.setUpdatedAt(LocalDateTime.now());
            designMapper.updateById(design);
        } else {
            design = new CardDesign();
            design.setUserId(userId);
            design.setTemplateId(templateId);
            design.setArtwork(artworkJson);
            design.setProofStatus("待预检");
            designMapper.insert(design);
        }
        design.setPrecheck(precheck(artwork));
        return design;
    }

    /**
     * 服务端自动预检：返回检查项列表 [{level:pass|ok|warning|error, item, message}]
     * kind="grid" 或 front/back 数组元素含 cells 时走 V7 打印网格预检，否则走旧 mm 自由图层预检。
     */
    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> precheck(Object artwork) {
        Map<String, Object> root;
        try {
            root = objectMapper.convertValue(artwork, Map.class);
        } catch (Exception e) {
            throw new BizException(400, "artwork 格式错误");
        }
        if (root == null) {
            throw new BizException(400, "artwork 格式错误");
        }
        if (isGridArtwork(root)) {
            return precheckGrid(root);
        }

        double bleed = number(root.get("bleed"), DEFAULT_BLEED);
        double safe = number(root.get("safe"), DEFAULT_SAFE);

        List<Map<String, Object>> items = new ArrayList<>();
        // 兼容两种 artwork 结构：{sides:{front,back}}（后台）与 {front,back}（小程序）
        Map<String, Object> sides = root.get("sides") instanceof Map<?, ?> s
                ? (Map<String, Object>) s : root;
        checkSide(items, "正面", (Map<String, Object>) sides.get("front"), safe, bleed);
        checkSide(items, "背面", (Map<String, Object>) sides.get("back"), safe, bleed);

        // 二维码缺失：背面建议放二维码（访客扫码兜底入口）
        Map<String, Object> back = (Map<String, Object>) sides.get("back");
        boolean hasQrcode = layers(back).stream().anyMatch(l -> "qrcode".equals(l.get("type")));
        items.add(item(hasQrcode ? "pass" : "warning", "二维码",
                hasQrcode ? "已包含二维码图层" : "背面缺少二维码图层，建议添加以便访客扫码兜底"));
        return items;
    }

    private boolean isGridArtwork(Map<String, Object> root) {
        Object kind = root.get("kind");
        if ("free".equals(kind)) {
            return false;
        }
        return "grid".equals(kind) || hasGridCells(root.get("front")) || hasGridCells(root.get("back"));
    }

    private boolean hasGridCells(Object side) {
        if (side instanceof List<?> list) {
            for (Object entry : list) {
                if (entry instanceof Map<?, ?> field && field.get("cells") != null) {
                    return true;
                }
            }
        }
        return false;
    }

    /** V7 打印网格预检：竖版 4列×10行 / 横版 10列×4行，背码固定预留区 */
    private List<Map<String, Object>> precheckGrid(Map<String, Object> root) {
        List<Map<String, Object>> items = new ArrayList<>();
        String orientation = root.get("orientation") != null
                ? String.valueOf(root.get("orientation")) : "portrait";
        if (!"portrait".equals(orientation) && !"landscape".equals(orientation)) {
            items.add(item("error", "orientation", "orientation 须为 portrait 或 landscape"));
            return items;
        }

        boolean landscape = "landscape".equals(orientation);
        int cols = landscape ? LANDSCAPE_COLS : PORTRAIT_COLS;
        int rows = landscape ? LANDSCAPE_ROWS : PORTRAIT_ROWS;
        int qrW = landscape ? 4 : 2;
        int qrH = landscape ? 2 : 4;
        Set<Integer> reservedQrCells = new HashSet<>(rect(
                landscape ? LANDSCAPE_QR_START : PORTRAIT_QR_START, qrW, qrH, cols, rows));

        List<Map<String, Object>> front = visibleItems(root.get("front"));
        List<Map<String, Object>> back = visibleItems(root.get("back"));
        if (front.isEmpty() && back.isEmpty()) {
            items.add(item("error", "grid", "请至少添加一项名片内容"));
            return items;
        }

        checkGridSide(items, "正面", "front", front, cols, rows, null, root);
        checkGridSide(items, "背面", "back", back, cols, rows, reservedQrCells, root);

        boolean hasError = items.stream().anyMatch(i -> "error".equals(i.get("level")));
        if (!hasError) {
            items.add(item("ok", "grid", "网格排版预检通过"));
        }
        return items;
    }

    @SuppressWarnings("unchecked")
    private void checkGridSide(List<Map<String, Object>> items, String sideName, String sideKey,
                               List<Map<String, Object>> fields, int cols, int rows,
                               Set<Integer> reservedQrCells, Map<String, Object> root) {
        boolean landscape = "landscape".equals(root.get("orientation"));
        Set<String> seenIds = new HashSet<>();
        Map<Integer, String> occupied = new HashMap<>();
        Set<String> reportedOverlaps = new HashSet<>();

        for (Map<String, Object> field : fields) {
            String id = field.get("id") != null ? String.valueOf(field.get("id")) : "";
            String label = "name".equals(id) ? "姓名" : id.isBlank() ? "未命名字段" : id;
            if (id.isBlank()) {
                items.add(item("error", "字段越界", sideName + "存在未命名字段"));
            } else if (!seenIds.add(id)) {
                items.add(item("error", "字段重复", sideName + "字段「" + label + "」重复添加"));
            }

            boolean isQr = "qr".equals(id);
            String direction = field.get("direction") != null
                    ? String.valueOf(field.get("direction")) : "horizontal";
            Integer w = intOrNull(field.get("w"));
            Integer h = intOrNull(field.get("h"));
            List<Integer> cells = intList(field.get("cells"));

            boolean geometryValid = true;
            if (w == null || h == null || w < 1 || h < 1) {
                items.add(item("error", "字段越界", sideName + "「" + label + "」占格宽高无效"));
                geometryValid = false;
            }
            if (isQr) {
                int qrW = landscape ? 4 : 2;
                int qrH = landscape ? 2 : 4;
                if (!"back".equals(sideKey)) {
                    items.add(item("error", "二维码", "二维码仅允许放在卡背预留区"));
                } else {
                    if (w == null || h == null || w != qrW || h != qrH
                            || cells == null || !new HashSet<>(cells).equals(reservedQrCells)) {
                        items.add(item("error", "二维码", "二维码须放置在卡背固定预留区（"
                                + (landscape ? "4列×2行，起始格 21" : "2列×4行，起始格 22") + "）"));
                    }
                    if (!hasQrContent(field, root)) {
                        items.add(item("error", "二维码", "请上传微信二维码或移除码区"));
                    }
                }
            } else if ("horizontal".equals(direction)) {
                if (h != null && h != 1 || w != null && w > cols) {
                    items.add(item("error", "字段越界",
                            sideName + "「" + label + "」横排占格须为 1×N（1≤N≤" + cols + "）"));
                    geometryValid = false;
                }
            } else if ("vertical".equals(direction)) {
                if (w != null && w != 1 || h != null && h > rows) {
                    items.add(item("error", "字段越界",
                            sideName + "「" + label + "」竖排占格须为 N×1（1≤N≤" + rows + "）"));
                    geometryValid = false;
                }
            } else {
                items.add(item("error", "字段越界",
                        sideName + "「" + label + "」排列方向须为 horizontal 或 vertical"));
                geometryValid = false;
            }

            if (cells == null || cells.isEmpty()) {
                items.add(item("error", "字段越界", sideName + "「" + label + "」缺少有效 cells 占格"));
                geometryValid = false;
            } else if (geometryValid) {
                List<Integer> expected = rect(cells.get(0), w, h, cols, rows);
                if (expected.isEmpty() || cells.size() != expected.size()
                        || !new HashSet<>(cells).equals(new HashSet<>(expected))) {
                    items.add(item("error", "字段越界",
                            sideName + "「" + label + "」占格超出 0..39 或与 w/h 不匹配"));
                }
            }

            if (!isQr && "back".equals(sideKey) && reservedQrCells != null && cells != null
                    && cells.stream().anyMatch(reservedQrCells::contains)) {
                items.add(item("error", "二维码预留区", sideName + "「" + label + "」占用了卡背微信码预留区"));
            }

            if (cells != null) {
                for (Integer cell : cells) {
                    if (cell < 0 || cell >= GRID_TOTAL) {
                        continue;
                    }
                    String prev = occupied.putIfAbsent(cell, label);
                    if (prev != null && !prev.equals(label)
                            && reportedOverlaps.add(prev + "|" + label + "|" + cell)) {
                        items.add(item("error", "占格冲突",
                                sideName + "「" + prev + "」与「" + label + "」占格重叠（格位 " + cell + "）"));
                    }
                }
            }

            if (!isQr && !"name".equals(id)) {
                Double size = numberOrNull(field.get("size"));
                if (size != null && size < MIN_GRID_FONT_PX) {
                    items.add(item("warning", "最小字号", sideName + "「" + label
                            + "」字号 " + formatNumber(size) + "px 小于建议最小字号 10px"));
                }
            }
        }
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> visibleItems(Object side) {
        if (!(side instanceof List<?> list)) {
            return List.of();
        }
        List<Map<String, Object>> result = new ArrayList<>();
        for (Object entry : list) {
            if (entry instanceof Map<?, ?> map && !Boolean.TRUE.equals(map.get("hidden"))) {
                result.add((Map<String, Object>) map);
            }
        }
        return result;
    }

    private List<Integer> rect(int start, int w, int h, int cols, int rows) {
        if (start < 0 || start >= cols * rows || w < 1 || h < 1) {
            return List.of();
        }
        int x = start % cols;
        int y = start / cols;
        if (x + w > cols || y + h > rows) {
            return List.of();
        }
        List<Integer> cells = new ArrayList<>(w * h);
        for (int dy = 0; dy < h; dy++) {
            for (int dx = 0; dx < w; dx++) {
                cells.add((y + dy) * cols + (x + dx));
            }
        }
        return cells;
    }

    private boolean hasQrContent(Map<String, Object> field, Map<String, Object> root) {
        for (String key : List.of("text", "image", "image_url", "url", "content", "src", "value")) {
            Object v = field.get(key);
            if (v instanceof String s && !s.isBlank()) {
                return true;
            }
        }
        for (String key : List.of("qr", "qr_image", "wechat_qr", "qr_url")) {
            Object v = root.get(key);
            if (v instanceof String s && !s.isBlank()) {
                return true;
            }
        }
        return false;
    }

    private Integer intOrNull(Object v) {
        if (v instanceof Number n) {
            double d = n.doubleValue();
            if (!Double.isNaN(d) && d == Math.floor(d) && d >= Integer.MIN_VALUE && d <= Integer.MAX_VALUE) {
                return (int) d;
            }
        }
        return null;
    }

    private List<Integer> intList(Object v) {
        if (!(v instanceof List<?> list)) {
            return null;
        }
        List<Integer> result = new ArrayList<>(list.size());
        for (Object entry : list) {
            Integer cell = intOrNull(entry);
            if (cell == null) {
                return null;
            }
            result.add(cell);
        }
        return result;
    }

    private String formatNumber(double d) {
        return d == Math.floor(d) ? String.valueOf((long) d) : String.valueOf(d);
    }

    /** 单面检查：图层缺失 / 最小字号 / 安全区与出血越界 */
    private void checkSide(List<Map<String, Object>> items, String sideName,
                           Map<String, Object> side, double safe, double bleed) {
        List<Map<String, Object>> layers = layers(side);
        // 图层缺失
        if (layers.isEmpty()) {
            items.add(item("error", "图层缺失", sideName + "没有任何图层"));
            return;
        }
        items.add(item("pass", "图层完整性", sideName + "共 " + layers.size() + " 个图层"));

        boolean fontChecked = false;
        boolean boundsChecked = false;
        for (Map<String, Object> layer : layers) {
            String name = String.valueOf(layer.getOrDefault("name", layer.getOrDefault("id", "图层")));
            // 最小字号校验（文字图层）
            if ("text".equals(layer.get("type"))) {
                Double fontSize = layer.get("fontSize") != null
                        ? number(layer.get("fontSize"), 0) : null;
                if (fontSize == null) {
                    items.add(item("warning", "最小字号", sideName + "「" + name + "」未设置字号"));
                } else if (fontSize < MIN_FONT_SIZE) {
                    items.add(item("error", "最小字号",
                            sideName + "「" + name + "」字号 " + fontSize + "pt 小于最小字号 " + MIN_FONT_SIZE + "pt"));
                }
                fontChecked = true;
            }
            // 安全区/出血越界（x/y/w/h 单位 mm，原点卡面左上）
            Double x = numberOrNull(layer.get("x"));
            Double y = numberOrNull(layer.get("y"));
            Double w = numberOrNull(layer.get("w"));
            Double h = numberOrNull(layer.get("h"));
            if (x != null && y != null && w != null && h != null) {
                if (x < 0 || y < 0 || x + w > CARD_W || y + h > CARD_H) {
                    items.add(item("error", "安全区越界",
                            sideName + "「" + name + "」超出卡面出血范围（" + CARD_W + "×" + CARD_H + "mm）"));
                } else if (x < safe || y < safe || x + w > CARD_W - safe || y + h > CARD_H - safe) {
                    items.add(item("warning", "安全区越界",
                            sideName + "「" + name + "」超出安全区（四边预留 " + safe + "mm）"));
                }
                boundsChecked = true;
            }
        }
        if (fontChecked) {
            items.add(item("pass", "最小字号", sideName + "字号检查完成（最小 " + MIN_FONT_SIZE + "pt）"));
        }
        if (boundsChecked) {
            items.add(item("pass", "安全区", sideName + "边界检查完成（安全区 " + safe + "mm，出血 " + bleed + "mm）"));
        }
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> layers(Map<String, Object> side) {
        if (side == null || !(side.get("layers") instanceof List<?> list)) {
            return List.of();
        }
        return (List<Map<String, Object>>) list;
    }

    private Map<String, Object> item(String level, String item, String message) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("level", level);
        m.put("item", item);
        m.put("message", message);
        return m;
    }

    private double number(Object v, double def) {
        Double d = numberOrNull(v);
        return d != null ? d : def;
    }

    private Double numberOrNull(Object v) {
        if (v instanceof Number n) {
            return n.doubleValue();
        }
        return null;
    }

    private String toJson(Object artwork) {
        try {
            return objectMapper.writeValueAsString(artwork);
        } catch (Exception e) {
            throw new BizException(400, "artwork JSON 格式错误");
        }
    }

    /** 供订单模块取设计实体 */
    public CardDesign mustGet(Long designId, Long userId) {
        CardDesign design = designMapper.selectById(designId);
        if (design == null || !design.getUserId().equals(userId)) {
            throw BizException.notFound("设计稿");
        }
        return design;
    }

    /** 按用户查设计列表（后台预检列表用） */
    public List<CardDesign> listByStatus(String proofStatus) {
        return designMapper.selectList(new LambdaQueryWrapper<CardDesign>()
                .eq(proofStatus != null, CardDesign::getProofStatus, proofStatus)
                .orderByDesc(CardDesign::getCreatedAt));
    }
}
