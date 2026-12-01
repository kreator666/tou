package com.tou.server.account.controller;

import com.tou.server.account.service.AccountService;
import com.tou.server.common.R;
import jakarta.validation.constraints.NotBlank;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * C 端认证：手机号 + 验证码登录（dev 固定 123456）、手机号/邮箱密码注册登录（ADR-010）；
 * 微信登录留 TODO 接口位（小程序上线后连同绑定一并接）。
 */
@RestController
@RequestMapping("/api/auth")
@Validated
public class AuthController {

    private final AccountService accountService;

    public AuthController(AccountService accountService) {
        this.accountService = accountService;
    }

    /** 发送短信验证码 */
    @PostMapping("/sms-code")
    public R<Map<String, Object>> smsCode(@RequestBody @Validated SmsCodeReq req) {
        return R.ok(accountService.sendSmsCode(req.phone()));
    }

    /** 手机号 + 验证码登录 → {token, user} */
    @PostMapping("/login")
    public R<Map<String, Object>> login(@RequestBody @Validated LoginReq req) {
        return R.ok(accountService.loginBySms(req.phone(), req.code()));
    }

    /** 手机号/邮箱 + 密码注册（8-64 位），注册即登录 → {token, user} */
    @PostMapping("/register")
    public R<Map<String, Object>> register(@RequestBody @Validated AccountReq req) {
        return R.ok(accountService.register(req.account(), req.password()));
    }

    /** 手机号/邮箱 + 密码登录 → {token, user} */
    @PostMapping("/login-password")
    public R<Map<String, Object>> loginByPassword(@RequestBody @Validated AccountReq req) {
        return R.ok(accountService.loginByPassword(req.account(), req.password()));
    }

    /**
     * 微信授权登录（TODO：M1 占位，接 wx-java SDK 后用 code 换 openid 登录；
     * 绑定/解绑已有账号一并实现，wechat_openid 槽位已建）
     */
    @PostMapping("/wechat")
    public R<Void> wechatLogin() {
        return R.error(501, "微信登录暂未开放，请使用手机号验证码或密码登录");
    }

    public record SmsCodeReq(@NotBlank(message = "手机号不能为空") String phone) {
    }

    public record LoginReq(@NotBlank(message = "手机号不能为空") String phone,
                           @NotBlank(message = "验证码不能为空") String code) {
    }

    public record AccountReq(@NotBlank(message = "账号不能为空") String account,
                             @NotBlank(message = "密码不能为空") String password) {
    }
}
