-- =============================================================
-- V4：名片动态展示区可配置（ADR-006 修订：动态区背景短视频局部恢复）
-- 1. profile 增加 dynamic_config JSONB（默认 NULL）
-- 2. sys_config.video_enabled 置 true（动态区背景视频开关）
-- =============================================================

ALTER TABLE profile ADD COLUMN IF NOT EXISTS dynamic_config JSONB;

-- 仅放行动态区背景短视频（≤15s/≤20MB/mp4·mov·webm/本地存储），完整视频功能仍暂停
UPDATE sys_config SET value = 'true', updated_at = now()
WHERE key = 'video_enabled';
