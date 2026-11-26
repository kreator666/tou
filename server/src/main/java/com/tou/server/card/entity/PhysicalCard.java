package com.tou.server.card.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 实体 NFC 卡（ADR-003 出厂前写卡）：
 * activation_status: inactive(未激活)/active(已激活)/lost(已挂失)/disabled(已停用)
 */
@Data
@TableName("physical_card")
public class PhysicalCard {

    @TableId(type = IdType.AUTO)
    private Long cardId;
    /** 卡背编号（激活前定位卡片） */
    private String cardNo;
    /** 激活后绑定的名片 */
    private Long profileId;
    /** 来源订单 */
    private Long orderId;
    /** 公开短链 token：128bit 随机 base62（约 22 字符），唯一索引防遍历 */
    private String publicToken;
    private String ndefVersion;
    /** inactive / active / lost / disabled */
    private String activationStatus;
    private LocalDateTime lostAt;
    private String batchNo;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
