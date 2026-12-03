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
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
