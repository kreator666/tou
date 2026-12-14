package com.tou.server.holder.controller;

import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.holder.service.HolderService;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 名片夹：我收到的名片列表 / 保存 / 移除
 */
@RestController
@RequestMapping("/api/holder")
public class HolderController {

    private final HolderService holderService;

    public HolderController(HolderService holderService) {
        this.holderService = holderService;
    }

    @GetMapping("/received")
    public R<List<Map<String, Object>>> received() {
        return R.ok(holderService.listReceived(SecurityUtils.currentUserId()));
    }

    @PostMapping("/received")
    public R<Map<String, Object>> save(@RequestBody Map<String, Object> body) {
        Object token = body.get("token") != null ? body.get("token") : body.get("source_token");
        return R.ok(holderService.saveReceived(SecurityUtils.currentUserId(),
                token == null ? null : String.valueOf(token)));
    }

    @DeleteMapping("/received/{id}")
    public R<Void> delete(@PathVariable Long id) {
        holderService.deleteReceived(SecurityUtils.currentUserId(), id);
        return R.ok();
    }
}
