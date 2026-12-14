-- =============================================================
-- V8：碰头 V7 阶段一——用户唯一主页 token、信息资产、多名片版式与名片夹
-- 1. sys_user：public_token（存量回填 + 唯一索引）、identity_assets
-- 2. profile：is_active（存量刷数据 + 部分唯一索引）及 V7 版式/分享/背页字段
-- 3. saved_card：收到的名片快照（owner_user_id + source_token 唯一）
-- 4. theme：Atmospheric Glass V2.3 四主题上线，旧主题停用并迁移用户偏好
-- =============================================================

-- 1. 用户唯一公开主页 token 与公共信息资产
ALTER TABLE sys_user ADD COLUMN IF NOT EXISTS public_token VARCHAR(32);
ALTER TABLE sys_user ADD COLUMN IF NOT EXISTS identity_assets JSONB;

UPDATE sys_user
SET public_token = left(md5(random()::text || clock_timestamp()::text || user_id::text), 22)
WHERE public_token IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_user_public_token ON sys_user(public_token);

COMMENT ON COLUMN sys_user.identity_assets IS '公共信息资产：name/role/org/bio/phone/wechat/email/douyin/red/website/avatar/brand_logo';

-- 2. 多名片与 V7 版式字段
ALTER TABLE profile ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE profile ADD COLUMN IF NOT EXISTS orientation VARCHAR(16) NOT NULL DEFAULT 'portrait';
ALTER TABLE profile ADD COLUMN IF NOT EXISTS layout_mode VARCHAR(16) NOT NULL DEFAULT 'free';
ALTER TABLE profile ADD COLUMN IF NOT EXISTS layout_preset VARCHAR(32) NOT NULL DEFAULT 'oversized';
ALTER TABLE profile ADD COLUMN IF NOT EXISTS theme_key VARCHAR(32) NOT NULL DEFAULT 'flow';
ALTER TABLE profile ADD COLUMN IF NOT EXISTS surface_config JSONB;
ALTER TABLE profile ADD COLUMN IF NOT EXISTS layout_items JSONB;
ALTER TABLE profile ADD COLUMN IF NOT EXISTS avatar_config JSONB;
ALTER TABLE profile ADD COLUMN IF NOT EXISTS show_prefixes BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE profile ADD COLUMN IF NOT EXISTS share_fields JSONB NOT NULL DEFAULT '["name","role"]'::jsonb;
ALTER TABLE profile ADD COLUMN IF NOT EXISTS back_art JSONB;

-- 存量刷 is_active：优先原主名片（多张时取最新），否则每用户最新一张
UPDATE profile p
SET is_active = TRUE
WHERE p.profile_id IN (
    SELECT DISTINCT ON (user_id) profile_id
    FROM profile
    ORDER BY user_id, is_default DESC, updated_at DESC NULLS LAST, profile_id DESC
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_profile_active_user ON profile(user_id) WHERE is_active = TRUE;

COMMENT ON COLUMN profile.orientation IS 'portrait | landscape';
COMMENT ON COLUMN profile.layout_mode IS 'free | grid';
COMMENT ON COLUMN profile.layout_preset IS 'oversized/asymmetric/modular/minimal/editorial/centered';
COMMENT ON COLUMN profile.theme_key IS 'V7 动态主题 key（flow/spectrum/plasma/mountain/sunset/sinkingTide/tide/blueArc/coralGlow/redCurrent）';

-- 3. 名片夹（收到的名片）
CREATE TABLE IF NOT EXISTS saved_card (
    id             BIGSERIAL PRIMARY KEY,
    owner_user_id  BIGINT NOT NULL REFERENCES sys_user(user_id),
    source_user_id BIGINT,
    source_token   VARCHAR(64) NOT NULL,
    snapshot       JSONB NOT NULL,
    created_at     TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT uk_saved_card_owner_token UNIQUE (owner_user_id, source_token)
);
CREATE INDEX IF NOT EXISTS idx_saved_card_owner ON saved_card(owner_user_id);

-- 4. Atmospheric Glass V2.3 四主题（颜色取自 design-system V2.3 tokens.css）
INSERT INTO theme (code, name, token_config, art_assets, availability) VALUES
('glass-day', '清透白昼',
 '{"color":{"background":"#F2F5F6","surface":"#FFF","glassTint":"rgba(255,255,255,.18)","border":"#D7E1E5","text":"#20333C","secondary":"#74858D","supporting":"#4D6570","active":"#267BFF","ambient":"#8BC5D4","cta":"#245778","onCta":"#FFF","tabTop":"#E8F2F7","tabBottom":"#CEDFEA","tabEdge":"#A8C2D1","tabInk":"#24495D"},"radius":{"card":"20px","button":"12px","chip":"999px"},"shadow":{"card":"0 12px 32px rgba(32,51,60,0.10)","button":"0 4px 12px rgba(36,87,120,0.18)"},"font":{"family":"\"PingFang SC\",\"Microsoft YaHei\",sans-serif","titleSize":"28px","bodySize":"15px","captionSize":"12px"},"motion":{"duration":"240ms","easing":"cubic-bezier(0.22,1,0.36,1)"}}',
 '{"ambientStyle":"soft","surfaceStyle":"motion"}', 'ENABLED'),
('glass-night', '深邃夜幕',
 '{"color":{"background":"#111C24","surface":"#1C2C35","glassTint":"rgba(185,220,232,.08)","border":"#405966","text":"#E9F0F2","secondary":"#9CAFB8","supporting":"#9CAFB8","active":"#A8D5EE","ambient":"#367D90","cta":"#A8D5EE","onCta":"#112B3A","tabTop":"#365061","tabBottom":"#283D49","tabEdge":"#577789","tabInk":"#E1EFF6"},"radius":{"card":"20px","button":"12px","chip":"999px"},"shadow":{"card":"0 12px 32px rgba(0,0,0,0.32)","button":"0 4px 14px rgba(168,213,238,0.16)"},"font":{"family":"\"PingFang SC\",\"Microsoft YaHei\",sans-serif","titleSize":"28px","bodySize":"15px","captionSize":"12px"},"motion":{"duration":"240ms","easing":"cubic-bezier(0.22,1,0.36,1)"}}',
 '{"ambientStyle":"medium","surfaceStyle":"motion"}', 'ENABLED'),
('member-day', '珍珠会员',
 '{"color":{"background":"#F5F2EA","surface":"#FFFCF5","glassTint":"rgba(255,255,255,.45)","border":"#DDD7C9","text":"#27343B","secondary":"#8B8172","supporting":"#625B4F","active":"#267BFF","ambient":"#C7AE84","gold":"#B79A67","cta":"#245778","onCta":"#FFF","tabTop":"#E8F2F7","tabBottom":"#CEDFEA","tabEdge":"#A8C2D1","tabInk":"#24495D"},"radius":{"card":"20px","button":"12px","chip":"999px"},"shadow":{"card":"0 12px 32px rgba(87,70,42,0.12)","button":"0 4px 12px rgba(36,87,120,0.18)"},"font":{"family":"\"PingFang SC\",\"Microsoft YaHei\",sans-serif","titleSize":"28px","bodySize":"15px","captionSize":"12px"},"motion":{"duration":"260ms","easing":"cubic-bezier(0.22,1,0.36,1)"}}',
 '{"ambientStyle":"soft","badge":"B2","memberPalette":"platinum"}', 'ENABLED'),
('member-night', '烟晶会员',
 '{"color":{"background":"#18211F","surface":"#26312D","glassTint":"rgba(229,213,178,.07)","border":"#46564F","text":"#F0EEE6","secondary":"#AAA89E","supporting":"#BAC6BD","active":"#A8D5EE","ambient":"#8A724B","gold":"#B99B67","cta":"#A8D5EE","onCta":"#112B3A","tabTop":"#40564E","tabBottom":"#2E403B","tabEdge":"#60796D","tabInk":"#EEF4EF"},"radius":{"card":"20px","button":"12px","chip":"999px"},"shadow":{"card":"0 14px 36px rgba(0,0,0,0.36)","button":"0 4px 14px rgba(168,213,238,0.16)"},"font":{"family":"\"PingFang SC\",\"Microsoft YaHei\",sans-serif","titleSize":"28px","bodySize":"15px","captionSize":"12px"},"motion":{"duration":"260ms","easing":"cubic-bezier(0.22,1,0.36,1)"}}',
 '{"ambientStyle":"medium","badge":"B2","memberPalette":"obsidian"}', 'ENABLED')
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    token_config = EXCLUDED.token_config,
    art_assets = EXCLUDED.art_assets,
    availability = EXCLUDED.availability;

UPDATE theme SET availability = 'DISABLED' WHERE code IN ('business', 'minimal-tech');

UPDATE sys_user
SET theme_id = (SELECT theme_id FROM theme WHERE code = 'glass-day')
WHERE theme_id IN (SELECT theme_id FROM theme WHERE code IN ('business', 'minimal-tech'));
