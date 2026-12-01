-- =============================================================
-- V5：ADR-010 C 端密码注册/登录（手机号或邮箱）
-- 1. email 加列 + 唯一索引（PG 唯一索引允许多行 NULL，
--    验证码自动注册的存量账号不受影响）
-- 2. password 复用 V1 既有列（原先仅管理员，现 C 端密码账号共用）
-- 3. wechat_openid / wechat_unionid 为 V1 预留槽位：
--    小程序上线后加绑定/解绑接口，无需再迁移
-- =============================================================

ALTER TABLE sys_user ADD COLUMN IF NOT EXISTS email VARCHAR(254);

CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_user_email ON sys_user(email);

COMMENT ON COLUMN sys_user.password IS 'BCrypt 哈希（管理员与 C 端密码账号共用）';
