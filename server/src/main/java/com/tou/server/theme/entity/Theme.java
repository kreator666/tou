package com.tou.server.theme.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.tou.server.common.mybatis.JsonbTypeHandler;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 主题：token_config 为 color/radius/shadow/font 层级 JSON（ADR 主题体系，三层 token）
 */
@Data
@TableName(value = "theme", autoResultMap = true)
public class Theme {

    @TableId(type = IdType.AUTO)
    private Long themeId;
    /** 主题编码（business / minimal-tech），H5 端指向内置兜底主题 */
    private String code;
    private String name;
    /** 主题 token JSON（color/radius/shadow/font/motion 层级） */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String tokenConfig;
    /** 美术资源 JSON */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String artAssets;
    /** ENABLED / DISABLED */
    private String availability;
    private LocalDateTime createdAt;
}
