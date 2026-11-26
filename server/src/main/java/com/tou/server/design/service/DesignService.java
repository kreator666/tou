package com.tou.server.design.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.common.BizException;
import com.tou.server.design.entity.CardDesign;
import com.tou.server.design.mapper.CardDesignMapper;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 设计稿服务：保存 artwork JSON + 服务端自动预检
 * （最小字号 / 安全区越界 / 图层缺失 / 二维码缺失，与后台人工预检双保险，架构 4.4）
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
        return design;
    }

    /**
     * 服务端自动预检：返回检查项列表 [{level:pass|warning|error, item, message}]
     */
    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> precheck(Object artwork) {
        Map<String, Object> root;
        try {
            root = objectMapper.convertValue(artwork, Map.class);
        } catch (Exception e) {
            throw new BizException(400, "artwork 格式错误");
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
