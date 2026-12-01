package com.tou.server.account.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 用户表 sys_user（user 为 PG 保留字）：
 * C 端手机号用户与后台管理员共用，role 区分（USER/ADMIN）
 */
@Data
@TableName("sys_user")
public class SysUser {

    @TableId(type = IdType.AUTO)
    private Long userId;
    /** 手机号（C 端登录名） */
    private String phone;
    /** 邮箱（C 端密码登录名，可选） */
    private String email;
    /** 后台登录名（管理员） */
    private String username;
    /** BCrypt 密码哈希（管理员与 C 端密码账号共用），不下发 */
    @JsonIgnore
    private String password;
    private String wechatOpenid;
    private String wechatUnionid;
    private String nickname;
    private String avatar;
    /** 当前主题偏好 */
    private Long themeId;
    /** USER / ADMIN */
    private String role;
    /** NORMAL / BANNED */
    private String status;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
