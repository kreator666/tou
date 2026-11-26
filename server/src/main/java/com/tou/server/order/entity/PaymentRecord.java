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
 * 支付流水：金额对账入 audit_log；正式微信支付留 TODO
 */
@Data
@TableName(value = "payment_record", autoResultMap = true)
public class PaymentRecord {

    @TableId(type = IdType.AUTO)
    private Long id;
    private Long orderId;
    /** MOCK / WECHAT / ALIPAY */
    private String channel;
    private String tradeNo;
    private BigDecimal amount;
    /** 成功 / 失败 / 已退款 */
    private String status;
    /** 支付回调原文 */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String callbackRaw;
    private LocalDateTime createdAt;
}
