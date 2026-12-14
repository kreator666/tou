-- =============================================================
-- V10：微信小程序静默登录——wechat_openid / wechat_unionid 唯一索引
-- 部分索引仅约束非 NULL 行，不影响手机号/密码/管理员账号
-- =============================================================

CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_user_wechat_openid
    ON sys_user(wechat_openid) WHERE wechat_openid IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_user_wechat_unionid
    ON sys_user(wechat_unionid) WHERE wechat_unionid IS NOT NULL;
