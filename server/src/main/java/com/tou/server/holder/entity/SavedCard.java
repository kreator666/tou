package com.tou.server.holder.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.tou.server.common.mybatis.JsonbTypeHandler;
import lombok.Data;

import java.time.OffsetDateTime;

/**
 * 名片夹（收到的名片）：snapshot 为保存时刻按分享范围过滤后的公开数据快照
 */
@Data
@TableName(value = "saved_card", autoResultMap = true)
public class SavedCard {

    @TableId(type = IdType.AUTO)
    private Long id;
    /** 收藏人用户 ID */
    private Long ownerUserId;
    /** 名片主人用户 ID */
    private Long sourceUserId;
    /** 保存时使用的 token（用户主页 token / 名片 token / 实体卡 token） */
    private String sourceToken;
    /** 授权字段快照 JSON */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String snapshot;
    private OffsetDateTime createdAt;
}
