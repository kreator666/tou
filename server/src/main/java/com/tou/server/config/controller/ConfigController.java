package com.tou.server.config.controller;

import com.tou.server.account.service.AccountService;
import com.tou.server.common.R;
import com.tou.server.config.service.ConfigService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 公开配置（ADR-005）：价格/运费/AI 额度/视频开关/制作时效，全部从 sys_config 读。
 * 响应用 Map 显式保证驼峰键（全局序列化策略为下划线）。
 */
@RestController
@RequestMapping("/api/config")
public class ConfigController {

    private final ConfigService configService;
    private final AccountService accountService;

    public ConfigController(ConfigService configService, AccountService accountService) {
        this.configService = configService;
        this.accountService = accountService;
    }

    /**
     * 公开配置（匿名）：
     * {cardUnitPrice:"39.00", freight:"8.00", aiFreeQuota:3, videoEnabled:false, productionDays:7,
     *  smsLoginEnabled:true, passwordRegisterEnabled:true}
     */
    @GetMapping("/public")
    public R<Map<String, Object>> publicConfig() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("cardUnitPrice", configService.get("card_unit_price", "39.00"));
        data.put("freight", configService.get("freight", "8.00"));
        data.put("aiFreeQuota", configService.getInt("ai_free_quota", 3));
        data.put("videoEnabled", configService.getBool("video_enabled", false));
        data.put("productionDays", configService.getInt("production_days", 7));
        data.put("smsLoginEnabled", false);
        data.put("passwordRegisterEnabled", accountService.isPasswordRegisterEnabled());
        return R.ok(data);
    }
}
