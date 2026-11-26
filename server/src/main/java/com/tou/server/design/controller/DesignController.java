package com.tou.server.design.controller;

import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.design.entity.CardDesign;
import com.tou.server.design.service.DesignService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 设计稿接口：保存 artwork JSON / 服务端自动预检
 */
@RestController
@RequestMapping("/api/designs")
public class DesignController {

    private final DesignService designService;

    public DesignController(DesignService designService) {
        this.designService = designService;
    }

    /** 保存设计稿：{design_id?, template_id, artwork} */
    @PostMapping
    public R<CardDesign> save(@RequestBody Map<String, Object> body) {
        Long designId = body.get("design_id") != null
                ? Long.valueOf(String.valueOf(body.get("design_id"))) : null;
        Long templateId = body.get("template_id") != null
                ? Long.valueOf(String.valueOf(body.get("template_id"))) : null;
        return R.ok(designService.save(SecurityUtils.currentUserId(), designId, templateId,
                body.get("artwork")));
    }

    /** 自动预检：{artwork} → [{level, item, message}] */
    @PostMapping("/precheck")
    public R<List<Map<String, Object>>> precheck(@RequestBody Map<String, Object> body) {
        return R.ok(designService.precheck(body.get("artwork")));
    }
}
