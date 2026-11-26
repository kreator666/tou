package com.tou.server.audit.service;

import com.tou.server.audit.entity.AuditLog;
import com.tou.server.audit.mapper.AuditLogMapper;
import org.springframework.stereotype.Service;

/**
 * 审计服务：订单/设计/写卡/售后/配置等状态变化统一入口
 */
@Service
public class AuditService {

    private final AuditLogMapper auditLogMapper;

    public AuditService(AuditLogMapper auditLogMapper) {
        this.auditLogMapper = auditLogMapper;
    }

    /**
     * 写审计日志
     * @param actor  操作人
     * @param action 动作标识（如 order.review）
     * @param target 作用对象（如 order:12）
     * @param detail 明细 JSON 字符串，可为 null
     */
    public void log(String actor, String action, String target, String detail) {
        AuditLog log = new AuditLog();
        log.setActor(actor);
        log.setAction(action);
        log.setTarget(target);
        log.setDetail(detail);
        auditLogMapper.insert(log);
    }
}
