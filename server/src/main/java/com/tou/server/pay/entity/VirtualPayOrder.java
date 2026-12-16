package com.tou.server.pay.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.OffsetDateTime;

/**
 * 微信小程序虚拟支付订单（V12，米大师 2.0）
 */
@Data
@TableName("virtual_pay_order")
public class VirtualPayOrder {

    @TableId(type = IdType.INPUT)
    private String outTradeNo;
    private Long userId;
    private String openid;
    private String skuId;
    private String productId;
    /** 单价（单位：分） */
    private Integer goodsPrice;
    /** 环境：0 正式 / 1 沙箱 */
    private Integer env;
    /** CREATED | PAID | DELIVERED | CLOSED | REFUNDED */
    private String status;
    private String wxOrderId;
    private OffsetDateTime paidAt;
    private OffsetDateTime deliveredAt;
    private OffsetDateTime createdAt;
    private OffsetDateTime updatedAt;
}
