package com.tou.server.card.controller;

import com.tou.server.card.service.PublicCardService;
import com.tou.server.common.R;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 访客落地页公开接口（匿名）：名片公开数据 + 触碰埋点
 */
@RestController
@RequestMapping("/api/p")
public class PublicCardController {

    private final PublicCardService publicCardService;

    public PublicCardController(PublicCardService publicCardService) {
        this.publicCardService = publicCardService;
    }

    /**
     * 名片公开数据（匿名）：data = {profile:{displayName,title,company,bio,avatar,contacts},
     * themeToken, animConfig, cardStatus}；private 字段不下发
     */
    @GetMapping("/{token}")
    public R<Map<String, Object>> cardData(@PathVariable String token) {
        return R.ok(publicCardService.getCardData(token));
    }

    /** 触碰埋点（匿名）：{action}，写 visitor_event */
    @PostMapping("/{token}/events")
    public R<Void> event(@PathVariable String token,
                         @RequestBody(required = false) Map<String, String> body,
                         HttpServletRequest request) {
        String action = body != null ? body.get("action") : null;
        String ua = request.getHeader("User-Agent");
        publicCardService.recordEvent(token, action, ua, clientIp(request));
        return R.ok();
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
