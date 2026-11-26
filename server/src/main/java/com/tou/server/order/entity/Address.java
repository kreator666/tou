package com.tou.server.order.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 收货地址
 */
@Data
@TableName("address")
public class Address {

    @TableId(type = IdType.AUTO)
    private Long addrId;
    private Long userId;
    private String receiver;
    private String phone;
    private String region;
    private String detail;
    private LocalDateTime createdAt;
}
