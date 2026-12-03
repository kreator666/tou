-- =============================================================
-- V7：ADR-011 动态同款第二批——4 款新生成艺术模板
-- 流丝 silk-flow / 远山 far-mountain / 星轨 star-trail / 青海波 sea-wave
-- （算法与色板见 miniprogram|h5 src/dynamic/{templates,genart/engine}.ts，双端逐行一致）
-- =============================================================

INSERT INTO template (name, category, theme_tag, front_schema, back_schema, preview_url, status) VALUES
('流丝·动态同款', 'dynamic', 'silk-flow',
 '{"layout":"genart","genart":"silk-flow","fields":["display_name","title"]}',
 '{"layout":"center","fields":["phone","email","wechat"],"qrcode":true}', '', 'ENABLED'),
('远山·动态同款', 'dynamic', 'far-mountain',
 '{"layout":"genart","genart":"far-mountain","fields":["display_name","title"]}',
 '{"layout":"center","fields":["phone","email","wechat"],"qrcode":true}', '', 'ENABLED'),
('星轨·动态同款', 'dynamic', 'star-trail',
 '{"layout":"genart","genart":"star-trail","fields":["display_name","title"]}',
 '{"layout":"center","fields":["phone","email","wechat"],"qrcode":true}', '', 'ENABLED'),
('青海波·动态同款', 'dynamic', 'sea-wave',
 '{"layout":"genart","genart":"sea-wave","fields":["display_name","title"]}',
 '{"layout":"center","fields":["phone","email","wechat"],"qrcode":true}', '', 'ENABLED');
