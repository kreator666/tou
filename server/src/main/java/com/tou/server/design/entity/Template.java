package com.tou.server.design.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.tou.server.common.mybatis.JsonbTypeHandler;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 透卡模板：front/back schema 为简单 JSON
 */
@Data
@TableName(value = "template", autoResultMap = true)
public class Template {

    @TableId(type = IdType.AUTO)
    private Long templateId;
    private String name;
    /** business / tech / anime / comic */
    private String category;
    private String themeTag;
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String frontSchema;
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String backSchema;
    private String previewUrl;
    /** ENABLED / DISABLED */
    private String status;
    private LocalDateTime createdAt;
}
