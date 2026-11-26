package com.tou.server.card.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 访客事件：触碰访问漏斗埋点（view/copy_wechat/call/...）
 */
@Data
@TableName("visitor_event")
public class VisitorEvent {

    @TableId(type = IdType.AUTO)
    private Long id;
    private String token;
    private String ua;
    /** wechat / browser / app */
    private String env;
    private String action;
    private LocalDateTime createdAt;
}
