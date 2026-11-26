package com.tou.server.account.controller;

import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.account.service.AccountService;
import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.theme.entity.Theme;
import com.tou.server.theme.mapper.ThemeMapper;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 当前用户：信息查询 + 主题偏好同步
 */
@RestController
@RequestMapping("/api/users")
public class UserController {

    private final AccountService accountService;
    private final SysUserMapper userMapper;
    private final ThemeMapper themeMapper;

    public UserController(AccountService accountService, SysUserMapper userMapper, ThemeMapper themeMapper) {
        this.accountService = accountService;
        this.userMapper = userMapper;
        this.themeMapper = themeMapper;
    }

    /** 当前用户信息 */
    @GetMapping("/me")
    public R<SysUser> me() {
        return R.ok(accountService.getById(SecurityUtils.currentUserId()));
    }

    /** 同步主题偏好：{themeId}（兼容 theme_id 由全局 SNAKE_CASE 序列化策略处理入参反序列化） */
    @PutMapping("/me/theme")
    public R<Void> updateTheme(@RequestBody Map<String, Object> body) {
        Object raw = body.get("themeId") != null ? body.get("themeId") : body.get("theme_id");
        if (raw == null) {
            return R.error(400, "themeId 不能为空");
        }
        Long themeId = Long.valueOf(String.valueOf(raw));
        Theme theme = themeMapper.selectById(themeId);
        if (theme == null || !"ENABLED".equals(theme.getAvailability())) {
            return R.error(404, "主题不存在或未启用");
        }
        userMapper.update(null, new LambdaUpdateWrapper<SysUser>()
                .eq(SysUser::getUserId, SecurityUtils.currentUserId())
                .set(SysUser::getThemeId, themeId));
        return R.ok();
    }
}
