-- =============================================================
-- V6：ADR-011 透卡工坊「动态同款」静态模板
-- 名片动态展示区 4 款生成艺术模板（dynamic/templates.ts：流墨/极光/星网/霓虹熔岩）
-- 在工坊模板库中各对应一款静态模板，卡面 = 动态区背景的静态定格。
-- category='dynamic'；theme_tag 存动态模板 id（前端据此取色板/算法绘制静态帧）。
-- =============================================================

INSERT INTO template (name, category, theme_tag, front_schema, back_schema, preview_url, status) VALUES
('流墨·动态同款', 'dynamic', 'flow-ink',
 '{"layout":"genart","genart":"flow-ink","fields":["display_name","title"]}',
 '{"layout":"center","fields":["phone","email","wechat"],"qrcode":true}', '', 'ENABLED'),
('极光·动态同款', 'dynamic', 'aurora-wave',
 '{"layout":"genart","genart":"aurora-wave","fields":["display_name","title"]}',
 '{"layout":"center","fields":["phone","email","wechat"],"qrcode":true}', '', 'ENABLED'),
('星网·动态同款', 'dynamic', 'star-web',
 '{"layout":"genart","genart":"star-web","fields":["display_name","title"]}',
 '{"layout":"center","fields":["phone","email","wechat"],"qrcode":true}', '', 'ENABLED'),
('霓虹熔岩·动态同款', 'dynamic', 'lava-neon',
 '{"layout":"genart","genart":"lava-neon","fields":["display_name","title"]}',
 '{"layout":"center","fields":["phone","email","wechat"],"qrcode":true}', '', 'ENABLED');
