package com.tou.server.profile.controller;

import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.profile.service.ProfileService;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 名片接口：多名片列表 / 创建 / 当前名片 / 编辑 / 切换当前 / 删除
 */
@RestController
@RequestMapping("/api/profiles")
public class ProfileController {

    private final ProfileService profileService;

    public ProfileController(ProfileService profileService) {
        this.profileService = profileService;
    }

    /** 当前用户全部名片列表（is_active 优先，其次 updated_at 倒序） */
    @GetMapping
    public R<List<Map<String, Object>>> list() {
        return R.ok(profileService.listMine(SecurityUtils.currentUserId()));
    }

    /** 创建名片（可从信息资产初始化，首张自动设为当前名片） */
    @PostMapping
    public R<Map<String, Object>> create(@RequestBody Map<String, Object> body) {
        return R.ok(profileService.create(SecurityUtils.currentUserId(), body));
    }

    /** 当前使用名片（无则最新，再无则 data=null） */
    @GetMapping("/mine")
    public R<Map<String, Object>> mine() {
        return R.ok(profileService.mine(SecurityUtils.currentUserId()));
    }

    /** 编辑名片版式与配置 */
    @PutMapping("/{id}")
    public R<Map<String, Object>> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return R.ok(profileService.update(SecurityUtils.currentUserId(), id, body));
    }

    /** 设为当前使用名片 */
    @PostMapping("/{id}/activate")
    public R<Map<String, Object>> activate(@PathVariable Long id) {
        return R.ok(profileService.activate(SecurityUtils.currentUserId(), id));
    }

    /** 删除名片（仅本人；允许删到 0 张） */
    @DeleteMapping("/{id}")
    public R<Void> delete(@PathVariable Long id) {
        profileService.delete(SecurityUtils.currentUserId(), id);
        return R.ok();
    }
}
