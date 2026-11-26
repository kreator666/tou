package com.tou.server.profile.controller;

import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.profile.service.ProfileService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 名片接口：创建 / 我的名片 / 编辑（含字段级可见性）
 */
@RestController
@RequestMapping("/api/profiles")
public class ProfileController {

    private final ProfileService profileService;

    public ProfileController(ProfileService profileService) {
        this.profileService = profileService;
    }

    /** 创建名片 */
    @PostMapping
    public R<Map<String, Object>> create(@RequestBody Map<String, Object> body) {
        return R.ok(profileService.create(SecurityUtils.currentUserId(), body));
    }

    /** 我的名片（无名片时 data 为 null） */
    @GetMapping("/mine")
    public R<Map<String, Object>> mine() {
        return R.ok(profileService.mine(SecurityUtils.currentUserId()));
    }

    /** 编辑名片（visibility 为字段级 JSON） */
    @PutMapping("/{id}")
    public R<Map<String, Object>> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return R.ok(profileService.update(SecurityUtils.currentUserId(), id, body));
    }
}
