-- =============================================================
-- 种子数据：主题 / 模板 / 系统配置（管理员账号由 DataSeeder 以 BCrypt 写入）
-- =============================================================

-- 主题：token_config 为 color/radius/shadow/font 层级 JSON（下发 H5 时拍平为 CSS 变量）
INSERT INTO theme (code, name, token_config, art_assets, availability) VALUES
('business', '商务·海军蓝',
 '{"color":{"primary":"#1B2A4A","secondary":"#31456E","accent":"#C8A96A","background":"#F6F7FA","surface":"#FFFFFF","text":"#1F2430","textSecondary":"#6B7280"},"radius":{"card":"16px","button":"10px","chip":"999px"},"shadow":{"card":"0 8px 24px rgba(27,42,74,0.12)","button":"0 2px 8px rgba(27,42,74,0.16)"},"font":{"family":"\"PingFang SC\",\"Microsoft YaHei\",sans-serif","titleSize":"28px","bodySize":"15px","captionSize":"12px"},"motion":{"duration":"240ms","easing":"cubic-bezier(0.22,1,0.36,1)"}}',
 '{"coverPattern":"navy-gold-lines","badge":"gold-foil"}', 'ENABLED'),
('minimal-tech', '极简科技·冰白',
 '{"color":{"primary":"#0FB8A6","secondary":"#8A94A6","accent":"#22D3EE","background":"#F4F6F8","surface":"#FFFFFF","text":"#171B22","textSecondary":"#8A94A6"},"radius":{"card":"20px","button":"12px","chip":"999px"},"shadow":{"card":"0 10px 30px rgba(23,27,34,0.08)","button":"0 2px 10px rgba(15,184,166,0.24)"},"font":{"family":"\"SF Pro\",\"PingFang SC\",sans-serif","titleSize":"30px","bodySize":"15px","captionSize":"12px"},"motion":{"duration":"200ms","easing":"cubic-bezier(0.16,1,0.3,1)"}}',
 '{"coverPattern":"titanium-grid","badge":"cyan-glow"}', 'ENABLED');

-- 模板：商务/科技/动漫/美漫各 2 条，front/back schema 为简单 JSON
INSERT INTO template (name, category, theme_tag, front_schema, back_schema, preview_url, status) VALUES
('商务经典·横版', 'business', 'business',
 '{"layout":"horizontal","fields":["display_name","title","company"],"logoSlot":true}',
 '{"layout":"center","fields":["phone","email","wechat"],"qrcode":true}', '/assets/templates/biz-1.png', 'ENABLED'),
('商务简约·竖版', 'business', 'business',
 '{"layout":"vertical","fields":["display_name","title"],"logoSlot":false}',
 '{"layout":"list","fields":["phone","email","address"],"qrcode":true}', '/assets/templates/biz-2.png', 'ENABLED'),
('科技线条·深色', 'tech', 'minimal-tech',
 '{"layout":"tech-grid","fields":["display_name","title","company"],"glow":true}',
 '{"layout":"tech-list","fields":["phone","email","wechat"],"qrcode":true}', '/assets/templates/tech-1.png', 'ENABLED'),
('科技渐变·浅色', 'tech', 'minimal-tech',
 '{"layout":"gradient","fields":["display_name","company"],"glow":false}',
 '{"layout":"center","fields":["phone","email"],"qrcode":true}', '/assets/templates/tech-2.png', 'ENABLED'),
('动漫插画·角色位', 'anime', 'anime',
 '{"layout":"illustration","fields":["display_name"],"artSlot":true}',
 '{"layout":"list","fields":["phone","wechat"],"qrcode":true}', '/assets/templates/anime-1.png', 'ENABLED'),
('动漫像素·复古', 'anime', 'anime',
 '{"layout":"pixel","fields":["display_name","title"],"artSlot":true}',
 '{"layout":"pixel","fields":["phone","email"],"qrcode":true}', '/assets/templates/anime-2.png', 'ENABLED'),
('美漫波点·撞色', 'comic', 'comic',
 '{"layout":"popart","fields":["display_name","title","company"],"halftone":true}',
 '{"layout":"speech","fields":["phone","email","wechat"],"qrcode":true}', '/assets/templates/comic-1.png', 'ENABLED'),
('美漫分镜·黑黄', 'comic', 'comic',
 '{"layout":"panel","fields":["display_name","company"],"halftone":false}',
 '{"layout":"panel","fields":["phone","address"],"qrcode":true}', '/assets/templates/comic-2.png', 'ENABLED');

-- 系统配置（ADR-005：定价/运费/时效/AI 额度/视频开关/H5 地址，全部配置化）
INSERT INTO sys_config (key, value, remark, updated_by) VALUES
('card_unit_price', '39.00', '透卡单价（元/张）', 'system'),
('freight', '8.00', '运费（元/单）', 'system'),
('ai_free_quota', '3', 'AI 生成免费额度（次/人，M2 启用）', 'system'),
('video_enabled', 'false', '视频功能开关（ADR-006 预留槽位）', 'system'),
('production_days', '7', '制作时效（天）', 'system'),
('h5_base_url', 'http://localhost:5173', 'H5 落地页地址（/c/{token} 分流目标）', 'system');
