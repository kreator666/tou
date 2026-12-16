-- =============================================================
-- V12：微信小程序虚拟支付（米大师 2.0）与会员体系
-- sys_user 增加会员字段；新建 virtual_pay_order；写入终生会员种子 SKU
-- =============================================================

ALTER TABLE sys_user ADD COLUMN IF NOT EXISTS member_type VARCHAR(32);
ALTER TABLE sys_user ADD COLUMN IF NOT EXISTS member_since TIMESTAMPTZ;
ALTER TABLE sys_user ADD COLUMN IF NOT EXISTS member_expire_at TIMESTAMPTZ;

COMMENT ON COLUMN sys_user.member_type IS '会员类型：NULL=非会员；forever / monthly / yearly';
COMMENT ON COLUMN sys_user.member_since IS '会员开通时间';
COMMENT ON COLUMN sys_user.member_expire_at IS '会员到期时间（forever 为 NULL）';

CREATE TABLE IF NOT EXISTS virtual_pay_order (
    out_trade_no VARCHAR(32) PRIMARY KEY,
    user_id      BIGINT NOT NULL REFERENCES sys_user(user_id),
    openid       VARCHAR(64) NOT NULL,
    sku_id       VARCHAR(64) NOT NULL,
    product_id   VARCHAR(64) NOT NULL,
    goods_price  INT NOT NULL,
    env          INT NOT NULL DEFAULT 0,
    status       VARCHAR(16) NOT NULL DEFAULT 'CREATED',
    wx_order_id  VARCHAR(64),
    paid_at      TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_virtual_pay_order_user
    ON virtual_pay_order(user_id, created_at DESC);

COMMENT ON TABLE virtual_pay_order IS '微信小程序虚拟支付订单（米大师 2.0）';
COMMENT ON COLUMN virtual_pay_order.out_trade_no IS '业务单号（VP + yyyyMMddHHmmss + 6位随机数字）';
COMMENT ON COLUMN virtual_pay_order.goods_price IS '单价（单位：分）';
COMMENT ON COLUMN virtual_pay_order.env IS '环境：0 正式 / 1 沙箱';
COMMENT ON COLUMN virtual_pay_order.status IS '状态：CREATED / PAID / DELIVERED / CLOSED / REFUNDED';

INSERT INTO product_sku (sku_id, name, category, description, spec, unit_price, chip_type, virtual_product_id, status, sort)
VALUES ('memberForever', '终生会员', 'membership', '一次开通，终身享用碰头全部会员权益',
        '终身有效 · 代表作/视频/专属模板', 0.10, NULL, 'memberForever', 'ENABLED', 9)
ON CONFLICT (sku_id) DO NOTHING;
