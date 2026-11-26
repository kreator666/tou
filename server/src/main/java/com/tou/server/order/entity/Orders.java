package com.tou.server.order.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.tou.server.common.mybatis.JsonbTypeHandler;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * 订单：金额服务端按 sys_config 当时价格计算并快照（ADR-005）；
 * 状态机：待支付→已支付→待审核→制作中→已发货→已签收；售后分支 售后中
 */
@Data
@TableName(value = "orders", autoResultMap = true)
public class Orders {

    @TableId(type = IdType.AUTO)
    private Long orderId;
    private String orderNo;
    private Long userId;
    private Long designId;
    /** 支付后冻结的设计快照 */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String designSnapshot;
    /** 材质 SKU */
    private String sku;
    private Integer qty;
    /** 商品金额（元） */
    private BigDecimal amount;
    /** 运费（元） */
    private BigDecimal freight;
    /** 待支付 / 已支付 / 已退款 */
    private String paymentStatus;
    /** 待支付/待审核/制作中/已发货/已签收/已取消/售后中 */
    private String fulfillmentStatus;
    /** 收货地址（脱敏存储） */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String shippingAddress;
    private String logisticsNo;
    private String rejectReason;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
