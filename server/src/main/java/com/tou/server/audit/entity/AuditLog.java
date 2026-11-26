package com.tou.server.audit.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.tou.server.common.mybatis.JsonbTypeHandler;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 审计日志：转绑/挂失/支付/写卡/审核/配置变更全记录
 */
@Data
@TableName(value = "audit_log", autoResultMap = true)
public class AuditLog {

    @TableId(type = IdType.AUTO)
    private Long id;
    /** 操作人（用户名/手机号/system） */
    private String actor;
    /** 动作标识，如 order.review / card.disable / config.update */
    private String action;
    /** 作用对象，如 order:12 / card:34 */
    private String target;
    /** 明细 JSON */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String detail;
    private LocalDateTime createdAt;
}
