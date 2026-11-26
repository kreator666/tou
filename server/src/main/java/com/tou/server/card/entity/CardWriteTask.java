package com.tou.server.card.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.tou.server.common.mybatis.JsonbTypeHandler;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 写卡任务（ADR-003 出厂前写卡）：产线写卡 → 读写校验（逐张记录）→ 锁定 → 发货
 */
@Data
@TableName(value = "card_write_task", autoResultMap = true)
public class CardWriteTask {

    @TableId(type = IdType.AUTO)
    private Long taskId;
    private Long orderId;
    private Long cardId;
    /** NDEF 写入内容 JSON：URI 记录 + 可选 Text 记录 */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String writePayload;
    /** 待写入 / 已写入 / 校验通过 / 校验失败 */
    private String status;
    private String verifyResult;
    private String verifyRemark;
    private String operator;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
