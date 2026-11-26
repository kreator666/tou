-- =============================================================
-- 透 TOU 数据库初始化（架构文档 v1.0 第 3 节数据模型）
-- 说明：user 为 PG 保留字，表名用 sys_user；JSONB 存设计稿/主题/快照
-- 订单/设计/写卡/售后状态直接使用中文枚举值（与管理后台契约一致）
-- =============================================================

-- 用户（C 端手机号用户 + 后台管理员共用，role 区分）
CREATE TABLE sys_user (
    user_id        BIGSERIAL PRIMARY KEY,
    phone          VARCHAR(32) UNIQUE,          -- 手机号（C 端登录名）
    username       VARCHAR(64) UNIQUE,          -- 后台登录名（管理员）
    password       VARCHAR(128),                -- BCrypt 哈希（仅管理员）
    wechat_openid  VARCHAR(64),
    wechat_unionid VARCHAR(64),
    nickname       VARCHAR(64),
    avatar         VARCHAR(512),
    theme_id       BIGINT,                      -- 当前主题偏好
    role           VARCHAR(16) NOT NULL DEFAULT 'USER',   -- USER / ADMIN
    status         VARCHAR(16) NOT NULL DEFAULT 'NORMAL', -- NORMAL / BANNED
    created_at     TIMESTAMP NOT NULL DEFAULT now(),
    updated_at     TIMESTAMP NOT NULL DEFAULT now()
);

-- 名片（user 一对多，为多名片/多身份预留）
CREATE TABLE profile (
    profile_id   BIGSERIAL PRIMARY KEY,
    user_id      BIGINT NOT NULL REFERENCES sys_user(user_id),
    display_name VARCHAR(64) NOT NULL,
    title        VARCHAR(64),
    company      VARCHAR(128),
    bio          TEXT,
    avatar       VARCHAR(512),
    contacts     JSONB NOT NULL DEFAULT '[]',     -- [{type,value,visibility}]
    visibility   JSONB NOT NULL DEFAULT '{}',     -- 字段级可见性 {bio:"public|contacts|private",...}
    is_default   BOOLEAN NOT NULL DEFAULT FALSE,  -- 主名片
    created_at   TIMESTAMP NOT NULL DEFAULT now(),
    updated_at   TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_profile_user ON profile(user_id);

-- 媒体（type=video 与 transcoding_status 为 ADR-006 预留槽位，M1 不使用）
CREATE TABLE media (
    media_id           BIGSERIAL PRIMARY KEY,
    profile_id         BIGINT REFERENCES profile(profile_id),
    type               VARCHAR(16) NOT NULL,      -- anim / gallery / cover（video 预留）
    source             VARCHAR(16) NOT NULL DEFAULT 'upload', -- upload / ai
    cover_url          VARCHAR(512),
    media_url          VARCHAR(512),
    anim_config        JSONB,                     -- 二维动画参数（调色板/动画配置）
    duration           INTEGER,
    transcoding_status VARCHAR(16),               -- 预留：视频转码状态
    sort               INTEGER NOT NULL DEFAULT 0,
    created_at         TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_media_profile ON media(profile_id);

-- 透卡模板
CREATE TABLE template (
    template_id  BIGSERIAL PRIMARY KEY,
    name         VARCHAR(64) NOT NULL,
    category     VARCHAR(32) NOT NULL,            -- business / tech / anime / comic
    theme_tag    VARCHAR(32),
    front_schema JSONB,                           -- 正面结构 schema
    back_schema  JSONB,                           -- 背面结构 schema
    preview_url  VARCHAR(512),
    status       VARCHAR(16) NOT NULL DEFAULT 'ENABLED', -- ENABLED / DISABLED
    created_at   TIMESTAMP NOT NULL DEFAULT now()
);

-- 实体 NFC 卡（ADR-003 出厂前写卡）
CREATE TABLE physical_card (
    card_id           BIGSERIAL PRIMARY KEY,
    card_no           VARCHAR(32) UNIQUE,         -- 卡背编号（激活前定位卡片）
    profile_id        BIGINT REFERENCES profile(profile_id), -- 激活后绑定
    order_id          BIGINT,
    public_token      VARCHAR(32) NOT NULL UNIQUE, -- 128bit 随机 base62（约 22 字符）
    ndef_version      VARCHAR(16),
    activation_status VARCHAR(16) NOT NULL DEFAULT 'inactive', -- inactive/active/lost/disabled
    lost_at           TIMESTAMP,
    batch_no          VARCHAR(32),
    created_at        TIMESTAMP NOT NULL DEFAULT now(),
    updated_at        TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_card_profile ON physical_card(profile_id);

-- 设计稿（artwork JSONB 存正反面图层）
CREATE TABLE card_design (
    design_id      BIGSERIAL PRIMARY KEY,
    user_id        BIGINT NOT NULL REFERENCES sys_user(user_id),
    template_id    BIGINT REFERENCES template(template_id),
    artwork        JSONB NOT NULL,                -- 正反面图层 JSON
    print_snapshot JSONB,                         -- 印刷导出快照（300dpi CMYK 打包用）
    proof_status   VARCHAR(16) NOT NULL DEFAULT '待预检', -- 待预检 / 通过 / 驳回
    reject_reason  VARCHAR(512),
    created_at     TIMESTAMP NOT NULL DEFAULT now(),
    updated_at     TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_design_user ON card_design(user_id);

-- 订单（金额服务端按 sys_config 当时价格计算并快照，ADR-005）
CREATE TABLE orders (
    order_id           BIGSERIAL PRIMARY KEY,
    order_no           VARCHAR(32) NOT NULL UNIQUE,
    user_id            BIGINT NOT NULL REFERENCES sys_user(user_id),
    design_id          BIGINT REFERENCES card_design(design_id),
    design_snapshot    JSONB,                     -- 支付后冻结的设计快照
    sku                VARCHAR(32) NOT NULL DEFAULT 'standard', -- 材质 SKU
    qty                INTEGER NOT NULL DEFAULT 1,
    amount             NUMERIC(10,2) NOT NULL,    -- 商品金额（元）
    freight            NUMERIC(10,2) NOT NULL,    -- 运费（元）
    payment_status     VARCHAR(16) NOT NULL DEFAULT '待支付',   -- 待支付/已支付/已退款
    fulfillment_status VARCHAR(16) NOT NULL DEFAULT '待支付',   -- 待支付/待审核/制作中/已发货/已签收/已取消/售后中
    shipping_address   JSONB,                     -- 收货地址（脱敏存储）
    logistics_no       VARCHAR(64),
    reject_reason      VARCHAR(512),
    created_at         TIMESTAMP NOT NULL DEFAULT now(),
    updated_at         TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_orders_user ON orders(user_id);

-- 写卡任务（ADR-003：产线写卡 → 读写校验 → 锁定 → 发货）
CREATE TABLE card_write_task (
    task_id       BIGSERIAL PRIMARY KEY,
    order_id      BIGINT NOT NULL REFERENCES orders(order_id),
    card_id       BIGINT NOT NULL REFERENCES physical_card(card_id),
    write_payload JSONB,                          -- NDEF 写入内容（URI + 可选 Text）
    status        VARCHAR(16) NOT NULL DEFAULT '待写入', -- 待写入/已写入/校验通过/校验失败
    verify_result VARCHAR(512),                   -- 读写校验结果
    verify_remark VARCHAR(512),
    operator      VARCHAR(64),
    created_at    TIMESTAMP NOT NULL DEFAULT now(),
    updated_at    TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_write_task_order ON card_write_task(order_id);

-- 主题（token 三层：color / typography / radius-shadow / motion / art-assets）
CREATE TABLE theme (
    theme_id     BIGSERIAL PRIMARY KEY,
    code         VARCHAR(32) NOT NULL UNIQUE,
    name         VARCHAR(64) NOT NULL,
    token_config JSONB NOT NULL,                  -- color/radius/shadow/font 层级 JSON
    art_assets   JSONB,                           -- 美术资源
    availability VARCHAR(16) NOT NULL DEFAULT 'ENABLED', -- ENABLED / DISABLED
    created_at   TIMESTAMP NOT NULL DEFAULT now()
);

-- 系统配置（ADR-005：运行期可改，DB 覆盖配置文件默认）
CREATE TABLE sys_config (
    key        VARCHAR(64) PRIMARY KEY,
    value      VARCHAR(512) NOT NULL,
    remark     VARCHAR(256),
    updated_by VARCHAR(64),
    updated_at TIMESTAMP NOT NULL DEFAULT now()
);

-- 审计日志（转绑/挂失/支付/写卡/审核/配置变更）
CREATE TABLE audit_log (
    id         BIGSERIAL PRIMARY KEY,
    actor      VARCHAR(64) NOT NULL,              -- 操作人（用户名/手机号/system）
    action     VARCHAR(64) NOT NULL,              -- 动作标识
    target     VARCHAR(128),                      -- 作用对象
    detail     JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_target ON audit_log(target);

-- 访客事件（触碰访问漏斗埋点）
CREATE TABLE visitor_event (
    id         BIGSERIAL PRIMARY KEY,
    token      VARCHAR(32) NOT NULL,
    ua         VARCHAR(512),
    env        VARCHAR(16),                       -- wechat / browser / app
    action     VARCHAR(32) NOT NULL,              -- view / copy_wechat / call / ...
    created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_visitor_token ON visitor_event(token);

-- 收货地址
CREATE TABLE address (
    addr_id    BIGSERIAL PRIMARY KEY,
    user_id    BIGINT NOT NULL REFERENCES sys_user(user_id),
    receiver   VARCHAR(64) NOT NULL,
    phone      VARCHAR(32) NOT NULL,
    region     VARCHAR(128),
    detail     VARCHAR(256),
    created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_address_user ON address(user_id);

-- 支付流水（金额对账入 audit_log）
CREATE TABLE payment_record (
    id           BIGSERIAL PRIMARY KEY,
    order_id     BIGINT NOT NULL REFERENCES orders(order_id),
    channel      VARCHAR(16) NOT NULL,            -- MOCK / WECHAT / ALIPAY
    trade_no     VARCHAR(64),
    amount       NUMERIC(10,2) NOT NULL,
    status       VARCHAR(16) NOT NULL,            -- 成功 / 失败 / 已退款
    callback_raw JSONB,                           -- 支付回调原文
    created_at   TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_order ON payment_record(order_id);

-- 售后单（错印/破损/芯片故障 → 换卡=旧卡停用+新卡新 token）
CREATE TABLE aftersale (
    aftersale_id BIGSERIAL PRIMARY KEY,
    order_id     BIGINT NOT NULL REFERENCES orders(order_id),
    card_id      BIGINT REFERENCES physical_card(card_id),
    type         VARCHAR(16) NOT NULL,            -- 错印 / 破损 / 芯片故障
    reason       VARCHAR(512),
    status       VARCHAR(16) NOT NULL DEFAULT '待核验', -- 待核验/已通过/已驳回/已换卡
    reject_reason VARCHAR(512),
    new_token    VARCHAR(32),                     -- 换卡后自动生成的新 token
    created_at   TIMESTAMP NOT NULL DEFAULT now(),
    updated_at   TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_aftersale_order ON aftersale(order_id);
