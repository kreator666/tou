package com.tou.server.product.controller;

import com.tou.server.common.R;
import com.tou.server.product.entity.ProductSku;
import com.tou.server.product.service.ProductSkuService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * C 端商品接口（匿名可访问）：上架 SKU 列表
 */
@RestController
@RequestMapping("/api/products")
public class ProductController {

    private final ProductSkuService productSkuService;

    public ProductController(ProductSkuService productSkuService) {
        this.productSkuService = productSkuService;
    }

    /** 上架 SKU 列表：category 为空返回全部上架 SKU，按 sort、created_at 升序 */
    @GetMapping("/skus")
    public R<List<ProductSku>> listSkus(@RequestParam(value = "category", required = false) String category) {
        return R.ok(productSkuService.listEnabled(category));
    }
}
