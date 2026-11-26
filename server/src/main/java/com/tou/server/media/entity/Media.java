package com.tou.server.media.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.tou.server.common.mybatis.JsonbTypeHandler;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 媒体：type=video 与 transcoding_status 为 ADR-006 预留槽位，M1 不使用
 */
@Data
@TableName(value = "media", autoResultMap = true)
public class Media {

    @TableId(type = IdType.AUTO)
    private Long mediaId;
    private Long profileId;
    /** anim / gallery / cover（video 预留） */
    private String type;
    /** upload / ai */
    private String source;
    private String coverUrl;
    private String mediaUrl;
    /** 二维动画参数（调色板/动画配置），ADR-007 */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String animConfig;
    private Integer duration;
    /** 预留：视频转码状态 */
    private String transcodingStatus;
    private Integer sort;
    private LocalDateTime createdAt;
}
