package com.tou.server.product.controller;

import com.tou.server.common.R;
import com.tou.server.product.entity.ProductSku;
import com.tou.server.product.service.ProductSkuService;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 后台商品 / SKU 管理（需 ADMIN 角色）：列表 / 新增 / 修改 / 删除，写审计日志
 */
@RestController
@RequestMapping("/api/admin/skus")
public class AdminProductSkuController {

    private final ProductSkuService productSkuService;

    public AdminProductSkuController(ProductSkuService productSkuService) {
        this.productSkuService = productSkuService;
    }

    /** 全部 SKU（含下架），按 sort、created_at 升序 */
    @GetMapping
    public R<List<ProductSku>> list() {
        return R.ok(productSkuService.listAll());
    }

    /** 新增 SKU */
    @PostMapping
    public R<ProductSku> create(@RequestBody Map<String, Object> body) {
        return R.ok(productSkuService.create(body));
    }

    /** 修改 SKU（sku_id 不可改） */
    @PutMapping("/{skuId}")
    public R<ProductSku> update(@PathVariable String skuId, @RequestBody Map<String, Object> body) {
        return R.ok(productSkuService.update(skuId, body));
    }

    /** 删除 SKU（已有订单引用时返回 400，建议改为下架） */
    @DeleteMapping("/{skuId}")
    public R<Void> delete(@PathVariable String skuId) {
        productSkuService.delete(skuId);
        return R.ok();
    }
}
