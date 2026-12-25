package com.tou.server.account.controller;

import com.tou.server.account.service.AccountService;
import com.tou.server.account.service.HomepageUrllinkService;
import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 当前用户：信息查询（含 theme_code/public_token）、主题偏好同步、公共信息资产与唯一主页
 */
@RestController
@RequestMapping("/api/users")
public class UserController {

    private final AccountService accountService;
    private final HomepageUrllinkService homepageUrllinkService;

    public UserController(AccountService accountService, HomepageUrllinkService homepageUrllinkService) {
        this.accountService = accountService;
        this.homepageUrllinkService = homepageUrllinkService;
    }

    /** 当前用户信息 */
    @GetMapping("/me")
    public R<Map<String, Object>> me() {
        return R.ok(accountService.me(SecurityUtils.currentUserId()));
    }

    /** 公共信息资产：为空时按最近一张名片初始化返回 */
    @GetMapping("/me/assets")
    public R<Map<String, Object>> assets() {
        return R.ok(accountService.getAssets(SecurityUtils.currentUserId()));
    }

    /** 保存公共信息资产 */
    @PutMapping("/me/assets")
    public R<Map<String, Object>> updateAssets(@RequestBody Map<String, Object> body) {
        return R.ok(accountService.updateAssets(SecurityUtils.currentUserId(), body));
    }

    /** 用户唯一公开主页：{public_token, path, url} */
    @GetMapping("/me/homepage")
    public R<Map<String, Object>> homepage() {
        return R.ok(accountService.homepage(SecurityUtils.currentUserId()));
    }

    /** 唯一主页的小程序 URL Link（微信内点开直接唤起小程序收卡页）：{url_link} */
    @GetMapping("/me/homepage/urllink")
    public R<Map<String, Object>> homepageUrllink() {
        return R.ok(homepageUrllinkService.generateForUser(SecurityUtils.currentUserId()));
    }

    /** 同步主题偏好：{themeId} 或 {code}（兼容 theme_id） */
    @PutMapping("/me/theme")
    public R<Void> updateTheme(@RequestBody Map<String, Object> body) {
        accountService.updateTheme(SecurityUtils.currentUserId(), body);
        return R.ok();
    }
}
