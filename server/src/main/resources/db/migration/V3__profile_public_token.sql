-- =============================================================
-- V3：ADR-008 名片即时可用——profile 级公开 token
-- 1. 加列 2. 存量回填（幂等：仅补 NULL）3. 唯一索引
-- =============================================================

ALTER TABLE profile ADD COLUMN IF NOT EXISTS public_token VARCHAR(32);

-- 存量回填：md5 拼接截断 22 位（每行 clock_timestamp 不同，碰撞概率可忽略；
-- 仅处理 NULL 行，重复执行安全）
UPDATE profile
SET public_token = left(md5(random()::text || clock_timestamp()::text || profile_id::text), 22)
WHERE public_token IS NULL;

-- 唯一索引（防遍历，与卡片 token 同级约束）
CREATE UNIQUE INDEX IF NOT EXISTS uk_profile_public_token ON profile(public_token);
