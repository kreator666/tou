-- =============================================================
-- V11：商品 / SKU 管理（product_sku）与下单独立计价
-- 分类：physical_card（实体卡）/ membership（会员）/ virtual_goods（虚拟道具）
-- =============================================================

CREATE TABLE IF NOT EXISTS product_sku (
    sku_id              VARCHAR(64) PRIMARY KEY,
    name                VARCHAR(64) NOT NULL,
    category            VARCHAR(32) NOT NULL,
    description         VARCHAR(255),
    spec                VARCHAR(128),
    unit_price          NUMERIC(10,2) NOT NULL DEFAULT 0,
    chip_type           VARCHAR(32),
    virtual_product_id  VARCHAR(64),
    status              VARCHAR(16) NOT NULL DEFAULT 'ENABLED',
    sort                INT NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_sku_list
    ON product_sku(status, sort, created_at);

COMMENT ON TABLE product_sku IS '商品/SKU 配置（实体卡材质、会员、虚拟道具）';
COMMENT ON COLUMN product_sku.category IS '分类：physical_card / membership / virtual_goods';
COMMENT ON COLUMN product_sku.spec IS '规格说明，如 0.76mm 透明基材 · NTAG213';
COMMENT ON COLUMN product_sku.chip_type IS '芯片型号（实体卡写卡用），如 NTAG213 / NTAG216';
COMMENT ON COLUMN product_sku.virtual_product_id IS '米大师虚拟支付道具 ID（预留）';
COMMENT ON COLUMN product_sku.status IS '状态：ENABLED / DISABLED';

-- orders.sku 对齐 product_sku.sku_id 长度（V1 为 VARCHAR(32)）
ALTER TABLE orders ALTER COLUMN sku TYPE VARCHAR(64);

INSERT INTO product_sku (sku_id, name, category, description, spec, unit_price, chip_type, virtual_product_id, status, sort)
VALUES
    ('pvc-clear',      '透明 PVC 碰头卡',   'physical_card', '高透明基材，通透轻盈',           '0.76mm 透明基材 · NTAG213',       39.00,  'NTAG213', NULL, 'ENABLED',  1),
    ('pvc-frost',      '磨砂半透碰头卡',     'physical_card', '细腻磨砂质感，不易留指纹',       '0.76mm 磨砂半透 · NTAG213',       39.00,  'NTAG213', NULL, 'ENABLED',  2),
    ('metal-core',     '金属芯碰头卡',       'physical_card', '金属夹层 + 透明覆面',            '金属夹层 + 透明覆面 · NTAG216',   39.00,  'NTAG216', NULL, 'ENABLED',  3),
    ('member-monthly', '碰头会员 · 月卡',    'membership',    '代表作/视频展示与会员专属模板',   '30 天会员',                       25.00,  NULL,      NULL, 'DISABLED', 10),
    ('member-yearly',  '碰头会员 · 年卡',    'membership',    '代表作/视频展示与会员专属模板',   '365 天会员',                      198.00, NULL,      NULL, 'DISABLED', 11)
ON CONFLICT (sku_id) DO NOTHING;
