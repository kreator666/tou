-- =============================================================
-- V9：碰头 V7 阶段三——用户自存名片排版模板（card_template）
-- 契约对齐 miniprogram/src/api/types.ts 的 CardTemplate：
--   id / name / layout_preset / layout_mode / theme_key /
--   surface_config / layout_items / avatar_config / show_prefixes / created_at
-- =============================================================

CREATE TABLE IF NOT EXISTS card_template (
    id             BIGSERIAL PRIMARY KEY,
    user_id        BIGINT NOT NULL REFERENCES sys_user(user_id),
    name           VARCHAR(64) NOT NULL,
    kind           VARCHAR(16) NOT NULL DEFAULT 'dynamic',
    theme_key      VARCHAR(32) DEFAULT 'flow',
    orientation    VARCHAR(16) DEFAULT 'portrait',
    layout_mode    VARCHAR(16) DEFAULT 'free',
    layout_preset  VARCHAR(32) DEFAULT 'oversized',
    show_prefixes  BOOLEAN DEFAULT FALSE,
    layout_items   JSONB NOT NULL DEFAULT '[]'::jsonb,
    surface_config JSONB,
    avatar_config  JSONB,
    created_at     TIMESTAMPTZ DEFAULT now(),
    updated_at     TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_card_template_user_created
    ON card_template(user_id, created_at DESC, id DESC);

COMMENT ON TABLE card_template IS '用户自存名片排版模板（名片编辑器「另存为模板」）';
COMMENT ON COLUMN card_template.kind IS '模板类型：dynamic（默认）';
COMMENT ON COLUMN card_template.layout_items IS '卡面字段块数组 JSON，对应前端 layout_items';
COMMENT ON COLUMN card_template.surface_config IS '表面配置 JSON：{style:motion|frosted, strength:0-100, color?}';
COMMENT ON COLUMN card_template.avatar_config IS '头像配置 JSON：{visible, position:tl|tr|bl|br|custom, x?, y?}';
