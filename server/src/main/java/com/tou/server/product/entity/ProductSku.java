package com.tou.server.product.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * 商品 / SKU（V11）：实体卡材质、会员、虚拟道具
 */
@Data
@TableName("product_sku")
public class ProductSku {

    @TableId(type = IdType.INPUT)
    private String skuId;
    private String name;
    /** physical_card | membership | virtual_goods */
    private String category;
    private String description;
    private String spec;
    private BigDecimal unitPrice;
    /** 芯片型号（实体卡写卡用），如 NTAG213 / NTAG216 */
    private String chipType;
    /** 米大师虚拟支付道具 ID（预留） */
    private String virtualProductId;
    /** ENABLED | DISABLED */
    private String status;
    private Integer sort;
    private OffsetDateTime createdAt;
    private OffsetDateTime updatedAt;
}
