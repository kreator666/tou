package com.tou.server.card.controller;

import com.tou.server.config.service.ConfigService;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;

/**
 * NFC 落地页分流：GET /c/{token}
 * M1 阶段直接 302 重定向到 H5 地址（h5_base_url 走 sys_config，ADR-005 可后台改）。
 */
@RestController
public class LandingController {

    private final ConfigService configService;
    private final String defaultH5BaseUrl;

    public LandingController(ConfigService configService,
                             @Value("${h5.base-url}") String defaultH5BaseUrl) {
        this.configService = configService;
        this.defaultH5BaseUrl = defaultH5BaseUrl;
    }

    /**
     * 统一落地页分流。
     * TODO(分流逻辑)：按 UA 细分——微信内展示简版名片 + wx-open-launch-weapp 跳小程序；
     * 已装 App（预留）走 Universal Link / App Link 唤起，2s 未起回落 H5；token 挂失/无效跳受限页。
     */
    @GetMapping("/c/{token}")
    public void landing(@PathVariable String token, HttpServletResponse response) throws IOException {
        String base = configService.get("h5_base_url", defaultH5BaseUrl);
        response.sendRedirect(base + "/c/" + token);
    }
}
