# 透 TOU 技术架构设计 v1.0

> 依据：PRD v1.0 + ADR-001~005。范围：M1（MVP）。M2/M3 仅列预留点。

## 1. 总体架构

```
┌────────────────────────────────────────────────────────────┐
│ 客户端层                                                     │
│  微信小程序(用户端)   H5落地页(访客端)   Web管理后台(运营/生产) │
│  [预留: 自有App —— 唤起协议与离线NDEF读取]                     │
└──────────────┬──────────────────────┬───────────────────────┘
               │ HTTPS / WSS          │
┌──────────────▼──────────────────────▼───────────────────────┐
│ 接入层：Nginx + API 网关(鉴权/频控/签名)                        │
├──────────────────────────────────────────────────────────────┤
│ 应用服务（Spring Boot 3 单体起步，按模块分包，可后拆）           │
│  account │ profile │ media │ card │ design │ order │ theme   │
│  notify  │ audit   │ admin  │ config                        │
├──────────────┬───────────────┬──────────────┬────────────────┤
│ PostgreSQL   │ Redis         │ 对象存储OSS    │ 外部服务        │
│ (主数据)      │(缓存/频控/队列) │ + CDN         │ 微信支付/VOD(M2) │
│              │               │              │ 短信/内容安全API │
└──────────────┴───────────────┴──────────────┴────────────────┘
```

单体起步、模块化分包：MVP 团队 3 人，微服务是负担；包边界按未来可拆服务划分。

## 2. 技术选型

| 层 | 选型 | 说明 |
|---|---|---|
| 小程序 | Taro(React) | 一套代码可扩展编译 H5/App，主题 token 易注入 |
| H5 落地页 | React + Vite 独立工程 | 极致首屏：文本+封面先行，视频懒加载 |
| 管理后台 | React + Ant Design | 订单/预检/写卡任务/审核/配置 |
| 后端 | Spring Boot 3, Java 17, MyBatis-Plus | ADR-002 |
| DB | PostgreSQL 15 | JSONB 存设计稿/主题 token/快照 |
| 缓存/队列 | Redis | 落地页缓存、token 频控、轻量任务队列(写卡/转码回调) |
| 二维动画 | 纯 Canvas 2D，参考 tinyworld 像素化管线 | 照片→二维化→程序化动画，零外部服务成本（ADR-007） |
| 视频（暂停） | 云 VOD 槽位保留 | MVP 不接入转码/存储/带宽（ADR-006），恢复时再接 |
| 支付 | 微信支付(小程序) + 支付宝(H5 备用) | 金额对账入 audit_log |
| AI 生成(M2) | 302.AI 聚合 API | 文生图/图生图，失败回退；接平台内容安全 API 审核 |
| 认证 | 手机号+验证码 / 微信授权登录，JWT 双 token | |

## 3. 数据模型（PRD 第九章基础上细化）

```
user            user_id, phone, wechat_openid/unionid, nickname, theme_id, status
profile         profile_id, user_id, display_name, title, company, bio, avatar,
                visibility(jsonb: 字段级公开/联系人/私密), updated_at
media           media_id, profile_id, type(anim/gallery/cover), source(upload/ai),
                cover_url, media_url, anim_config(jsonb), duration, transcoding_status, sort
                -- video 类型与 transcoding_status 为 ADR-006 预留槽位，M1 不使用
physical_card   card_id, profile_id(nullable,激活后绑定), public_token(uk, base62-128bit),
                ndef_version, activation_status(未激活/已激活/已挂失/已停用),
                lost_at, batch_no
card_design     design_id, template_id, artwork(jsonb: 正反面图层), print_snapshot,
                proof_status(待预检/通过/驳回)
template        template_id, category, theme_tag, front/back_schema, preview_url, status
orders          order_id, user_id, design_snapshot(jsonb,冻结), sku, qty, amount,
                freight, shipping_address(脱敏存储), payment_status, fulfillment_status,
                logistics_no
card_write_task task_id, order_id, card_id, write_payload, verify_result, operator, ts
theme           theme_id, name, token_config(jsonb), art_assets(jsonb), availability
sys_config      key, value, remark, updated_by, updated_at        -- ADR-005
audit_log       id, actor, action, target, detail(jsonb), ts      -- 转绑/挂失/支付/写卡
visitor_event   id, token, ua, env(wechat/browser/app), action, ts -- 触碰访问漏斗埋点
address         addr_id, user_id, receiver, phone, region, detail
payment_record  id, order_id, channel, trade_no, amount, status, callback_raw
```

约束：
- `public_token` 128bit 随机 base62，索引唯一，接口层对 /p/{token} 加 IP 频控，防遍历（PRD 八）。
- 订单金额 = 服务端按 `sys_config` 当时价格计算并快照，前端传值仅作展示。

## 4. 核心流程

### 4.1 NFC 卡生命周期（ADR-003：出厂前写卡）
```
下单(选设计/材质) → 支付成功 → 生成 public_token + 写卡数据
  写卡数据 = NDEF[ URI: https://{short-domain}/c/{token} ]      (约35字节)
           + NDEF[ Text: 姓名|职位|公司|一句话 ] (可选, ≤60字节, NTAG213 容量内)
→ 后台生成写卡任务 → 产线写卡 → 读写校验(逐张记录) → 锁定URI区 → 发货
→ 用户收卡 → 小程序「激活」→ physical_card.profile_id 绑定 → 卡生效
挂失 → activation_status=已挂失 → /c/{token} 返回受限页 → 补卡=新token新卡
```
- 芯片选型以 M0 实测为准：NTAG213(144B) 起步，需 vCard 记录则 NTAG216(888B)。
- 离线文本不承诺系统自动弹窗（PRD 2.1），承诺边界以 M0《兼容矩阵报告》为准。

### 4.2 触碰分流（NFC-03）
```
GET /c/{token}  (统一落地页，短域名，CDN)
  ├─ token 无效/挂失 → 受限提示页
  ├─ UA=微信内 → 简版名片 + wx-open-launch-weapp 按钮跳小程序（失败留 H5）
  ├─ 已装 App(预留) → Universal Link / App Link 唤起，2s 未起回落 H5
  └─ 其他 → 完整 H5 动态名片页
H5 首屏：姓名+身份+联系方式按钮+封面图（<100KB 关键资源）+ Canvas 二维动画
（ADR-007，弱网/低端机降级为静态封面）。视频为预留槽位，由 sys_config 开关
控制展示位，M1 不渲染（ADR-006）。
```
- 环境判断：服务端 UA 粗分 + 前端 `navigator.connection` 细调。
- 微信跳转依赖：已认证服务号/小程序 + URL Link，M0 先行验证（风险项）。

### 4.3 名片二维动画（ADR-007，参考 tinyworld）
```
照片上传 → 抠图(白底洪水填充算法兜底 / AI抠图API备选)
→ 二维化管线(移植 tinyworld pixelate.ts，纯函数零依赖):
   众数采样降采样 → popularity 调色板量化(32色,照片需调参) → 3×3众数滤波去杂色
→ 程序化动画(移植 PixelRoom.tsx 渲染循环):
   RAF + 正弦变换: 呼吸/走动/弹跳/气泡/撒花粒子，无补间库、无帧动画素材
```
- 性能策略沿用 tinyworld 成熟做法：30fps 限帧、离屏 canvas + 结果缓存、
  DPR≤2、IntersectionObserver 滚出视口即停、dt 限幅。
- 生成结果服务端存 `media.anim_config`（调色板/动画参数），各端实时渲染，
  无视频文件、无带宽成本；小程序端用 canvas 2d 同构实现。
- 与 tinyworld 的差异：其输入是透明底立绘，我们输入是真实照片 → 抠图环节
  为新增，调色板参数需针对照片调参（M0 验证项）。

### 4.4 透卡设计器与印刷
- 画布：正反面双画布，图层化（文字/图片/二维码/NFC标记），JSON 存 `artwork`。
- 约束层：出血 3mm、安全区、芯片/天线禁印区遮罩（按卡厂刀模图配置化）、最小字号校验、二维码对比度检测（自动）+ 后台人工预检（双保险）。
- 导出：300dpi CMYK PNG/PDF + 写卡数据，打包供产线。

### 4.5 订单状态机
```
待支付 → 已支付 → 待审核(人工预检) → 制作中(写卡任务) → 已发货 → 已签收
              ↘ 已取消(超时/主动)        售后分支: 申请→核验→换卡(旧token停用+新token)
```
支付后进入「制作中」即锁定设计快照，禁止改稿（PRD 6.5）。

### 4.6 主题体系
- Token 三层：color / typography / radius-shadow / motion / art-assets。
- 小程序与 H5 共用同一份 token JSON（`theme` 表下发），CSS variables 注入。
- MVP 上线：商务、极简科技；日漫、美漫 M2。实体卡图案用户独立选，不随主题重印。

## 5. 接口草案（v1，REST）

```
POST /api/auth/login            微信授权/短信登录
POST /api/profiles              创建名片        GET  /api/profiles/mine
PUT  /api/profiles/{id}         编辑(含字段级可见性)
POST /api/media/uploads         封面/照片上传签名(OSS直传)；视频为预留槽位(M1 返回501+开关, ADR-006)
GET  /c/{token}                 落地页(分流)     GET  /api/p/{token}  名片公开数据
POST /api/cards/{id}/activate   激活绑定        POST /api/cards/{id}/disable  挂失
POST /api/designs               保存设计稿      POST /api/designs/precheck  自动预检
POST /api/orders                下单(服务端计价) POST /api/pay/wechat/notify
GET  /api/orders/{id}           订单详情        GET  /api/orders/{id}/logistics
POST /api/admin/...             预检/写卡任务/发货回填/售后/审核/sys_config 维护
```

安全：JWT 鉴权、接口签名、/c/{token} 频控、地址脱敏、支付回调验签、上传内容过内容安全 API。

## 6. 部署

- MVP：单台 4C8G 云主机（Docker Compose：app / postgres / redis / nginx）+ 云 VOD + OSS/CDN。
- 域名：`api.*`（接口）、`t.*`（短链落地页，独立短域名利于 NFC 字节数）、`admin.*`。
- CI：GitHub Actions / 国内等价 → 镜像构建 → SSH 部署；数据库每日备份。

## 7. M2/M3 预留点
- 视频：media 表、上传路由、播放区组件、sys_config 开关均已留槽位，接云 VOD 即恢复（ADR-006）。
- App：分流逻辑已含唤起分支；`/api` 无小程序专属假设；NDEF 格式预留 App AAR 记录位。
- 多名片/多身份：`profile.user_id` 已一对多建模。
- 企业批量：`batch_no`、模板 category 预留 team 维度。
- AI 生成：`media.source`、`designs/generate` 接口位已留。
