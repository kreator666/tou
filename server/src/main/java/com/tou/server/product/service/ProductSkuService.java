package com.tou.server.product.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.audit.service.AuditService;
import com.tou.server.common.BizException;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.order.entity.Orders;
import com.tou.server.order.mapper.OrdersMapper;
import com.tou.server.product.entity.ProductSku;
import com.tou.server.product.mapper.ProductSkuMapper;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 商品 / SKU 服务：C 端上架列表 + 后台增删改（写审计日志，已被订单引用的 SKU 禁止删除）
 */
@Service
public class ProductSkuService {

    public static final String STATUS_ENABLED = "ENABLED";
    public static final String STATUS_DISABLED = "DISABLED";

    private static final Set<String> CATEGORIES = Set.of("physical_card", "membership", "virtual_goods");
    private static final Set<String> STATUSES = Set.of(STATUS_ENABLED, STATUS_DISABLED);
    private static final Pattern SKU_ID_PATTERN = Pattern.compile("^[A-Za-z0-9_-]{1,64}$");
    private static final BigDecimal MAX_PRICE = new BigDecimal("999999.99");

    private final ProductSkuMapper productSkuMapper;
    private final OrdersMapper ordersMapper;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    public ProductSkuService(ProductSkuMapper productSkuMapper, OrdersMapper ordersMapper,
                             AuditService auditService, ObjectMapper objectMapper) {
        this.productSkuMapper = productSkuMapper;
        this.ordersMapper = ordersMapper;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    /** C 端上架 SKU 列表：category 为空返回全部上架 SKU，按 sort、created_at 升序 */
    public List<ProductSku> listEnabled(String category) {
        String cat = category != null && !category.isBlank() ? category.trim() : null;
        return productSkuMapper.selectList(baseOrder(new LambdaQueryWrapper<ProductSku>()
                .eq(ProductSku::getStatus, STATUS_ENABLED)
                .eq(cat != null, ProductSku::getCategory, cat)));
    }

    /** 后台全部 SKU（含下架），排序同 C 端 */
    public List<ProductSku> listAll() {
        return productSkuMapper.selectList(baseOrder(new LambdaQueryWrapper<>()));
    }

    /** 新增 SKU：sku_id 唯一，status 默认 ENABLED，sort 默认 0 */
    @Transactional
    public ProductSku create(Map<String, Object> body) {
        if (body == null) {
            throw new BizException(400, "请求体不能为空");
        }
        String skuId = requireSkuId(body.get("sku_id"));
        if (productSkuMapper.selectById(skuId) != null) {
            throw new BizException(400, "商品 ID 已存在");
        }
        ProductSku sku = new ProductSku();
        sku.setSkuId(skuId);
        sku.setName(requireName(body.get("name")));
        sku.setCategory(requireCategory(body.get("category")));
        sku.setDescription(optionalText(body.get("description"), 255, "商品描述"));
        sku.setSpec(optionalText(body.get("spec"), 128, "规格说明"));
        sku.setUnitPrice(requirePrice(body.get("unit_price")));
        sku.setChipType(optionalText(body.get("chip_type"), 32, "芯片型号"));
        sku.setVirtualProductId(optionalText(body.get("virtual_product_id"), 64, "虚拟道具 ID"));
        Object status = body.get("status");
        sku.setStatus(status == null || String.valueOf(status).isBlank()
                ? STATUS_ENABLED : requireStatus(status));
        Object sort = body.get("sort");
        sku.setSort(sort == null || String.valueOf(sort).isBlank() ? 0 : requireSort(sort));
        OffsetDateTime now = OffsetDateTime.now();
        sku.setCreatedAt(now);
        sku.setUpdatedAt(now);
        try {
            productSkuMapper.insert(sku);
        } catch (DuplicateKeyException e) {
            throw new BizException(400, "商品 ID 已存在");
        }
        auditService.log(SecurityUtils.actor(), "sku.create", "sku:" + skuId, toJson(snapshot(sku)));
        return sku;
    }

    /** 修改 SKU：sku_id 不可改，未传字段保持原值，传 null 清空可选字段 */
    @Transactional
    public ProductSku update(String skuId, Map<String, Object> body) {
        if (body == null) {
            throw new BizException(400, "请求体不能为空");
        }
        ProductSku sku = productSkuMapper.selectById(skuId);
        if (sku == null) {
            throw BizException.notFound("商品");
        }
        Object bodySkuId = body.get("sku_id");
        if (bodySkuId != null && !String.valueOf(bodySkuId).isBlank()
                && !skuId.equals(String.valueOf(bodySkuId).trim())) {
            throw new BizException(400, "商品 ID 不可修改");
        }
        if (body.containsKey("name")) {
            sku.setName(requireName(body.get("name")));
        }
        if (body.containsKey("category")) {
            sku.setCategory(requireCategory(body.get("category")));
        }
        if (body.containsKey("unit_price")) {
            sku.setUnitPrice(requirePrice(body.get("unit_price")));
        }
        if (body.containsKey("description")) {
            sku.setDescription(optionalText(body.get("description"), 255, "商品描述"));
        }
        if (body.containsKey("spec")) {
            sku.setSpec(optionalText(body.get("spec"), 128, "规格说明"));
        }
        if (body.containsKey("chip_type")) {
            sku.setChipType(optionalText(body.get("chip_type"), 32, "芯片型号"));
        }
        if (body.containsKey("virtual_product_id")) {
            sku.setVirtualProductId(optionalText(body.get("virtual_product_id"), 64, "虚拟道具 ID"));
        }
        if (body.containsKey("status")) {
            sku.setStatus(requireStatus(body.get("status")));
        }
        if (body.containsKey("sort")) {
            sku.setSort(requireSort(body.get("sort")));
        }
        sku.setUpdatedAt(OffsetDateTime.now());
        productSkuMapper.updateById(sku);
        auditService.log(SecurityUtils.actor(), "sku.update", "sku:" + skuId, toJson(snapshot(sku)));
        return sku;
    }

    /** 删除 SKU：已被订单引用时拒绝删除，建议改为下架 */
    @Transactional
    public void delete(String skuId) {
        ProductSku sku = productSkuMapper.selectById(skuId);
        if (sku == null) {
            throw BizException.notFound("商品");
        }
        Long refs = ordersMapper.selectCount(new LambdaQueryWrapper<Orders>()
                .eq(Orders::getSku, skuId));
        if (refs != null && refs > 0) {
            throw new BizException(400, "该商品已有订单引用，建议改为下架");
        }
        productSkuMapper.deleteById(skuId);
        auditService.log(SecurityUtils.actor(), "sku.delete", "sku:" + skuId, toJson(snapshot(sku)));
    }

    private LambdaQueryWrapper<ProductSku> baseOrder(LambdaQueryWrapper<ProductSku> wrapper) {
        return wrapper.orderByAsc(ProductSku::getSort)
                .orderByAsc(ProductSku::getCreatedAt)
                .orderByAsc(ProductSku::getSkuId);
    }

    private String requireSkuId(Object raw) {
        if (!(raw instanceof String s) || s.isBlank()) {
            throw new BizException(400, "商品 ID 不能为空");
        }
        String skuId = s.trim();
        if (!SKU_ID_PATTERN.matcher(skuId).matches()) {
            throw new BizException(400, "商品 ID 仅支持字母、数字、中划线、下划线，且不超过 64 位");
        }
        return skuId;
    }

    private String requireName(Object raw) {
        if (!(raw instanceof String s) || s.isBlank()) {
            throw new BizException(400, "商品名称不能为空");
        }
        String name = s.trim();
        if (name.length() > 64) {
            throw new BizException(400, "商品名称长度不能超过 64 字符");
        }
        return name;
    }

    private String requireCategory(Object raw) {
        if (raw == null || String.valueOf(raw).isBlank()) {
            throw new BizException(400, "商品分类不能为空");
        }
        String category = String.valueOf(raw).trim();
        if (!CATEGORIES.contains(category)) {
            throw new BizException(400, "商品分类须为 physical_card / membership / virtual_goods");
        }
        return category;
    }

    private BigDecimal requirePrice(Object raw) {
        if (raw == null || String.valueOf(raw).isBlank()) {
            throw new BizException(400, "单价不能为空");
        }
        BigDecimal price;
        try {
            price = new BigDecimal(String.valueOf(raw).trim());
        } catch (NumberFormatException e) {
            throw new BizException(400, "单价格式错误");
        }
        if (price.signum() < 0 || price.compareTo(MAX_PRICE) > 0) {
            throw new BizException(400, "单价须在 0-999999.99 之间");
        }
        if (price.stripTrailingZeros().scale() > 2) {
            throw new BizException(400, "单价最多保留两位小数");
        }
        return price.setScale(2);
    }

    private String requireStatus(Object raw) {
        if (raw == null) {
            throw new BizException(400, "商品状态须为 ENABLED 或 DISABLED");
        }
        String status = String.valueOf(raw).trim();
        if (!STATUSES.contains(status)) {
            throw new BizException(400, "商品状态须为 ENABLED 或 DISABLED");
        }
        return status;
    }

    private int requireSort(Object raw) {
        try {
            return new BigDecimal(String.valueOf(raw).trim()).intValueExact();
        } catch (ArithmeticException | NumberFormatException e) {
            throw new BizException(400, "排序值须为整数");
        }
    }

    private String optionalText(Object raw, int maxLength, String label) {
        if (raw == null) {
            return null;
        }
        String value = String.valueOf(raw).trim();
        if (value.length() > maxLength) {
            throw new BizException(400, label + "长度不能超过 " + maxLength + " 字符");
        }
        return value.isEmpty() ? null : value;
    }

    private Map<String, Object> snapshot(ProductSku sku) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("sku_id", sku.getSkuId());
        data.put("name", sku.getName());
        data.put("category", sku.getCategory());
        data.put("unit_price", sku.getUnitPrice());
        data.put("status", sku.getStatus());
        data.put("sort", sku.getSort());
        return data;
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            return null;
        }
    }
}
