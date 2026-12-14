package com.tou.server.profile.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.tou.server.common.mybatis.JsonbTypeHandler;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 名片：contacts 为 [{type,value,visibility}]，visibility 为字段级可见性 JSON
 */
@Data
@TableName(value = "profile", autoResultMap = true)
public class Profile {

    @TableId(type = IdType.AUTO)
    private Long profileId;
    private Long userId;
    private String displayName;
    private String title;
    private String company;
    private String bio;
    private String avatar;
    /** 联系方式列表 JSON：[{type,value,visibility:public|click|private}] */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String contacts;
    /** 字段级可见性 JSON：{bio:"public|contacts|private",...} */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String visibility;
    /** 名片公开 token（ADR-008：名片即时可用，128bit base62，创建时生成） */
    private String publicToken;
    /** 动态展示区配置 JSON：{mode:canvas|video|template, video_url, poster_url, template_id, text_pos{x,y}, person_pos{x,y}, show_person, decorations[]} */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String dynamicConfig;
    /** 主名片标记（激活绑定用） */
    private Boolean isDefault;
    /** 当前使用名片（每用户最多一条 true） */
    private Boolean isActive;
    /** portrait | landscape */
    private String orientation;
    /** free | grid */
    private String layoutMode;
    /** oversized/asymmetric/modular/minimal/editorial/centered */
    private String layoutPreset;
    /** V7 动态主题 key */
    private String themeKey;
    /** 表面配置 JSON：{style:motion|frosted, strength:0-100, color?} */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String surfaceConfig;
    /** 卡面字段块数组 JSON */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String layoutItems;
    /** 头像配置 JSON：{visible, position:tl|tr|bl|br|custom, x?, y?} */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String avatarConfig;
    /** 是否显示字段前缀 */
    private Boolean showPrefixes;
    /** 公开分享字段白名单 JSON 数组（默认 ["name","role"]） */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String shareFields;
    /** 背页作品 JSON：{type:portfolio|logo|photo, media_url, title?} */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String backArt;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
