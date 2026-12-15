package com.tou.server.admin.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.R;
import com.tou.server.common.security.JwtUtil;
import jakarta.validation.constraints.NotBlank;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

/**
 * 后台认证：独立管理员登录（BCrypt 校验，初始密码取 ADMIN_INITIAL_PASSWORD）
 */
@RestController
@RequestMapping("/api/admin/auth")
@Validated
public class AdminAuthController {

    private final SysUserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    public AdminAuthController(SysUserMapper userMapper, PasswordEncoder passwordEncoder, JwtUtil jwtUtil) {
        this.userMapper = userMapper;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
    }

    /** 管理员登录：{username, password} → {token, user} */
    @PostMapping("/login")
    public R<Map<String, Object>> login(@RequestBody @Validated LoginReq req) {
        SysUser admin = userMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                .eq(SysUser::getUsername, req.username())
                .eq(SysUser::getRole, "ADMIN"));
        if (admin == null || !passwordEncoder.matches(req.password(), admin.getPassword())) {
            throw new BizException(400, "用户名或密码错误");
        }
        if (!"NORMAL".equals(admin.getStatus())) {
            throw new BizException(403, "账号已被禁用");
        }
        String token = jwtUtil.issue(admin.getUserId(), "ADMIN", admin.getUsername());
        Map<String, Object> data = new HashMap<>();
        data.put("token", token);
        data.put("user", admin);
        return R.ok(data);
    }

    public record LoginReq(@NotBlank(message = "用户名不能为空") String username,
                           @NotBlank(message = "密码不能为空") String password) {
    }
}
