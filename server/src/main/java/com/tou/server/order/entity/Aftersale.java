package com.tou.server.order.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 售后单：错印/破损/芯片故障；换卡=旧卡停用+新卡新 token
 */
@Data
@TableName("aftersale")
public class Aftersale {

    @TableId(type = IdType.AUTO)
    private Long aftersaleId;
    private Long orderId;
    private Long cardId;
    /** 错印 / 破损 / 芯片故障 */
    private String type;
    private String reason;
    /** 待核验 / 已通过 / 已驳回 / 已换卡 */
    private String status;
    private String rejectReason;
    /** 换卡后自动生成的新 token */
    private String newToken;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
