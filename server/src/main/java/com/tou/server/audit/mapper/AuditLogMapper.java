package com.tou.server.audit.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.tou.server.audit.entity.AuditLog;
import org.apache.ibatis.annotations.Mapper;

/**
 * audit_log Mapper
 */
@Mapper
public interface AuditLogMapper extends BaseMapper<AuditLog> {
}
