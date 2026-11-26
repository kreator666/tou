package com.tou.server.config.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 系统配置（ADR-005）：运行期可改的商业参数，DB 覆盖配置文件默认
 */
@Data
@TableName("sys_config")
public class SysConfig {

    @TableId
    private String key;
    private String value;
    private String remark;
    private String updatedBy;
    private LocalDateTime updatedAt;
}
