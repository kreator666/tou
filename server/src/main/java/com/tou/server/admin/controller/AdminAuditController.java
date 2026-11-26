package com.tou.server.admin.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.tou.server.audit.entity.AuditLog;
import com.tou.server.audit.mapper.AuditLogMapper;
import com.tou.server.common.PageResult;
import com.tou.server.common.R;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 后台审计日志：列表（可按动作/对象筛选）
 */
@RestController
@RequestMapping("/api/admin/audits")
public class AdminAuditController {

    private final AuditLogMapper auditLogMapper;

    public AdminAuditController(AuditLogMapper auditLogMapper) {
        this.auditLogMapper = auditLogMapper;
    }

    @GetMapping
    public R<PageResult<AuditLog>> list(
            @RequestParam(value = "page", defaultValue = "1") long page,
            @RequestParam(value = "size", defaultValue = "20") long size,
            @RequestParam(value = "action", required = false) String action,
            @RequestParam(value = "target", required = false) String target) {
        Page<AuditLog> p = auditLogMapper.selectPage(new Page<>(page, size),
                new LambdaQueryWrapper<AuditLog>()
                        .eq(action != null && !action.isBlank(), AuditLog::getAction, action)
                        .eq(target != null && !target.isBlank(), AuditLog::getTarget, target)
                        .orderByDesc(AuditLog::getCreatedAt));
        return R.ok(new PageResult<>(p.getRecords(), p.getTotal(), page, size));
    }
}
