package com.tou.server;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * 透 TOU 后端服务入口。
 * 单体起步、按模块分包（account/profile/media/card/design/order/theme/config/audit/admin/common），
 * 包边界按未来可拆服务划分。
 */
@SpringBootApplication
@MapperScan("com.tou.server.**.mapper")
public class TouServerApplication {

    public static void main(String[] args) {
        SpringApplication.run(TouServerApplication.class, args);
    }
}
