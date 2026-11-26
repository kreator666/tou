package com.tou.server.admin.controller;

import com.tou.server.audit.service.AuditService;
import com.tou.server.common.BizException;
import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.config.entity.SysConfig;
import com.tou.server.config.mapper.SysConfigMapper;
import com.tou.server.config.service.ConfigService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * 后台系统配置（ADR-005）：列表 / 更新（写审计日志并失效缓存）
 */
@RestController
@RequestMapping("/api/admin/configs")
public class AdminConfigController {

    private final SysConfigMapper configMapper;
    private final ConfigService configService;
    private final AuditService auditService;

    public AdminConfigController(SysConfigMapper configMapper, ConfigService configService,
                                 AuditService auditService) {
        this.configMapper = configMapper;
        this.configService = configService;
        this.auditService = auditService;
    }

    /** 配置列表 */
    @GetMapping
    public R<List<SysConfig>> list() {
        return R.ok(configMapper.selectList(null));
    }

    /** 更新配置：{value, remark?}，不存在则新建；写审计日志 */
    @PutMapping("/{key}")
    public R<SysConfig> update(@PathVariable String key, @RequestBody Map<String, String> body) {
        String value = body.get("value");
        if (value == null || value.isBlank()) {
            throw new BizException(400, "value 不能为空");
        }
        SysConfig cfg = configMapper.selectById(key);
        String oldValue = cfg != null ? cfg.getValue() : null;
        if (cfg == null) {
            cfg = new SysConfig();
            cfg.setKey(key);
            cfg.setValue(value);
            cfg.setRemark(body.get("remark"));
            cfg.setUpdatedBy(SecurityUtils.actor());
            configMapper.insert(cfg);
        } else {
            cfg.setValue(value);
            if (body.get("remark") != null) {
                cfg.setRemark(body.get("remark"));
            }
            cfg.setUpdatedBy(SecurityUtils.actor());
            cfg.setUpdatedAt(LocalDateTime.now());
            configMapper.updateById(cfg);
        }
        configService.evict(key);
        auditService.log(SecurityUtils.actor(), "config.update", "config:" + key,
                "{\"old\":\"" + oldValue + "\",\"new\":\"" + value + "\"}");
        return R.ok(cfg);
    }
}
