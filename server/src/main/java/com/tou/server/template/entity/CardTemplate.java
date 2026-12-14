package com.tou.server.template.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.tou.server.common.mybatis.JsonbTypeHandler;
import lombok.Data;

import java.time.OffsetDateTime;

/**
 * 用户自存名片排版模板（V9）
 */
@Data
@TableName(value = "card_template", autoResultMap = true)
public class CardTemplate {

    @TableId(type = IdType.AUTO)
    private Long id;
    private Long userId;
    private String name;
    /** dynamic | static */
    private String kind;
    private String themeKey;
    /** portrait | landscape */
    private String orientation;
    /** free | grid */
    private String layoutMode;
    /** oversized/asymmetric/modular/minimal/editorial/centered */
    private String layoutPreset;
    private Boolean showPrefixes;
    /** 卡面字段块数组 JSON，对应前端 layout_items */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String layoutItems;
    /** 表面配置 JSON：{style:motion|frosted, strength:0-100, color?} */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String surfaceConfig;
    /** 头像配置 JSON：{visible, position:tl|tr|bl|br|custom, x?, y?} */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String avatarConfig;
    private OffsetDateTime createdAt;
    private OffsetDateTime updatedAt;
}
