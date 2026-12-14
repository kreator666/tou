# 碰头 V7 重构方案（v1.0 · 已对齐）

> 依据：`docs/v7/碰头工程交付 2026-12-13`（V7 交互原型、打印网格工作台、动态名片工作台、Atmospheric Glass V2.3 四主题、会员 UI V1.0）。
> 状态：关键决策已全部对齐，可进入阶段一开发。

---

## 1. 重构目标与范围

将用户端从「透 TOU · 单张电子名片 + NFC 透卡定制」升级为「**碰头 · 信息资产 + 多名片 + 名片夹 + 网格打印工坊**」。

### 本期范围
- **小程序端（`miniprogram/`）**：主导航、名片首页与翻面、信息资产、多名片编辑器、名片夹、打印网格/自由双模工坊、下单链路、四主题与会员 UI。
- **访客落地页（`h5/`）**：用户唯一主页 URL、V7 卡面渲染、Canvas 2D 动态背景、按范围展示、登录保存到名片夹、导出 vCard。
- **服务端（`server/`）**：用户级唯一公开 token、多名片 CRUD 与当前名片切换、版式/打印网格 JSON 存储与校验、收卡关系表、公开接口过滤与缓存调整。
- **mock 同步**：小程序 `src/mock/` 与 H5 mock 同步支持新契约。

### 明确不做 / 延后
- **`android/`**：本期及后续均不主动重构，除非产品负责人单独提出。
- **`admin/`**：本期不改动；会员配置、模板管理暂通过种子数据 / `sys_config` / 数据库维护。
- **会员真实商业化**：本期只做会员前端样式（白金/黑金落地页、B2 徽章、激活动效、会员主题视觉），不接真实订阅、支付与权益计费。
- **公链、真实支付、AI 生成服务、真实 NFC 写入**：仍按原型说明保留槽位，不在本期实现。

---

## 2. 已确认的关键决策

| # | 议题 | 决策 |
|---|---|---|
| 1 | 端范围 | 聚焦 `miniprogram/` + `h5/` + `server/`；不重构 `android/`；`admin/` 暂不动 |
| 2 | 品牌与视觉 | 品牌名统一改为「**碰头**」，UI 以 V7 交付包的 Atmospheric Glass V2.3 与会员定稿为唯一标准 |
| 3 | 动态渲染引擎 | 采用 **Canvas 2D** 以保证小程序/H5 通用性与稳定性，将 V7 的 10 款 WebGL 动态背景效果移植为 Canvas 2D 实现；**移除像素小人** |
| 4 | 公开主页与收卡 | **每个用户拥有唯一一个个人主页 URL**；本期实现小程序分享收卡场景，H5 提供 Debug 登录联调，其余微信授权场景列入 TODO（见 §6.3） |
| 5 | 打印排版 | 竖版 `54×85mm` 为 **4列×10行**，横版 `85×54mm` 旋转变为 **10列×4行**；**网格模式与自由模式并存** |
| 6 | 会员体系 | 本期仅实现前端 UI 样式与主题展示，真实业务逻辑后续迭代 |

---

## 3. 现状差距对照

| 模块 | 现状（M1） | V7 目标 | 改造要点 |
|---|---|---|---|
| 底部导航 | 名片 / 透卡工坊 / 订单 / 我的（纯文字） | 名片 / 名片夹 / 名片工坊 / 我的（V1.9 SVG 图标 + 渐变选中态） | 订单迁入「我的」，新增名片夹 Tab，接入自定义/原生图标 tabBar |
| 品牌与主题 | 「透 TOU」，2 套浅色主题（business / minimal-tech） | 「碰头」，Glass Day / Glass Night / Member Day / Member Night | 重写 Design Tokens，小程序用静态环境光 + 1px 内反光替代重模糊 |
| 名片数据 | 单主名片（`/api/profiles/mine`），固定字段 + 16:10 动态区 | 公共信息资产 + 多张名片，卡面自由块/网格排版 + 3D 翻面作品背页 | 扩展 `profile` 版式 JSON，新增列表/设当前接口 |
| 动态背景 | Canvas 2D genart 4 款 + 像素小人 + 装饰层 | Canvas 2D 移植 V7 10 款动态主题 + 表面磨砂强度 + 静态渐变回退 | 重构 `TemplateStage` 为全卡背景引擎，删除像素小人 |
| 分享与收卡 | 名片级 token，H5 匿名看全部 public 字段，仅下载 vCard | 用户唯一 URL，分享默认姓名+职位/自选字段，登录后存入名片夹 | 用户级 token、分享范围过滤、H5 登录态、`saved_card` 表 |
| 实体工坊 | 85.6×54mm 横版 mm 坐标自由图层，模板直接选 | 先收制卡需求 → 网格/自由双模编辑器（正背分离、二维码固定位、10 套配色） | 新建网格排版 Schema 与冲突预检，兼容自由图层模式 |
| 会员 | 无 | 白金/黑金会员页、B2 徽章、激活动效、会员主题 | 前端静态/本地状态实现，预留后续接口 |

---

## 4. 信息架构与页面路由（小程序）

### 4.1 底部 Tab（4 项）
1. `pages/card/index`（原 `profile/index` 重构）：名片首页
   - 空态：牌堆 + 「创建第一张名片」。
   - 有卡态：当前名片展示、横竖版切换、三连击/按钮 3D 翻面、底部工具栏（分享名片 / 转为横竖版 / 查看背面 / 编辑排版 / 名片详情）。
2. `pages/holder/index`（新增）：名片夹
   - 分区：新建名片入口、我的名片（标记「当前使用」）、动态模板、我的模板、收到的名片（含「打开收到的 URL」）。
3. `pages/workshop/index`（重构）：名片工坊
   - 开始制卡（先填用途/预算/纸张/参考说明）→ 选静态系列模板（简约理性 / 几何科技 / 经典居中）。
   - 设计服务入口：AI 抽卡/设计、联系设计师、使用 Skill（会员占位）。
   - 已保存的设计 / 已落地的设计。
4. `pages/mine/index`（重构）：我的
   - 我的订单、我的信息资产、会员入口（会员卡片/激活预览）、设置（外观：跟随系统/浅色/深色）、帮助、品牌标志与个人网站配置。

### 4.2 二级页面
- `pages/identity-edit/index`（原 `profile-edit` 重构）：粘贴自我介绍智能识别 → 编辑公共身份字段 → 保存到信息资产。
- `pages/card-editor/index`（整合原 `dynamic-edit` 能力）：动态名片编辑器（6 种母版、自由/网格模式、字段显隐/字号/前缀、头像位置、动态背景与表面强度、另存为模板、上传背面作品）。
- `pages/card-detail/index`：名片详情（卡面预览、字段清单、编辑、分享、设为当前名片）。
- `pages/share/index`（原 `profile-share` 重构）：默认勾选姓名+职位，支持全选/自选共享项、接收方实时预览、生成链接与二维码。
- `pages/receive/index`：小程序内接收名片页（展示授权字段、保存到名片夹、导出 vCard）。
- `pages/print-designer/index`（原 `workshop-designer` 重构）：打印网格/自由双模编辑器（正背切换、占格、方向、配色台、预检）。
- `pages/membership/index`（新增）：会员定稿 UI（浅色白金 / 深色黑金、B2 徽章、激活动效、查看开通选项占位）。
- 保留：`pages/login/index`、`pages/order-confirm/index`、`pages/order-detail/index`、`pages/orders/index`、`pages/settings/index` 等。

---

## 5. 数据模型与契约设计

### 5.1 用户级唯一公开主页 URL
- 在 `sys_user` 增加 `public_token`（22 位 base62，唯一索引，注册时生成），或独立 `homepage_token`。
- 公开地址统一为：`https://<domain>/tou/u/{user_token}`（同时兼容旧 `/c/{token}`、实体卡 token 与名片 token）。
- 解析逻辑：用户 token 命中 → 查找该用户 `is_active = true`（当前使用）的名片 → 返回该名片按「公开共享范围」过滤后的数据。
- 用户切换当前名片后，唯一 URL 不变，展示内容随之更新。
- 缓存键调整为 `tou:p:user:{user_token}`（含当前名片 ID 或版本号，切换/编辑名片时主动失效）。

### 5.2 信息资产与多名片
- **公共信息资产**：复用并扩展 `profile` 的基础资料（或抽离 `user_profile_asset` 表），字段包含：`name`、`role`、`org`、`bio`、`phone`、`wechat`、`email`、`douyin`、`red`、`website`、`avatar`、`brand_logo`。
- **`profile` 表扩展字段**（Flyway V8）：
  - `is_active`（boolean）：是否当前使用名片（每用户唯一，替换/兼容 `is_default`）。
  - `orientation`：`portrait`（4:5 / 54×85mm）| `landscape`（85×54mm）。
  - `layout_mode`：`free` | `grid`。
  - `layout_preset`：`oversized` / `asymmetric` / `modular` / `minimal` / `editorial` / `centered`。
  - `theme_key`：V7 动态主题标识（`flow` / `spectrum` / `plasma` / `mountain` / `sunset` / `sinkingTide` / `tide` / `blueArc` / `coralGlow` / `redCurrent`）。
  - `surface_config` JSONB：`{style: 'motion'|'frosted', strength: 0-100, color?: string}`。
  - `layout_items` JSONB：卡面字段块数组（见下）。
  - `avatar_config` JSONB：`{visible: boolean, position: 'tl'|'tr'|'bl'|'br'|'custom', x?: number, y?: number}`。
  - `show_prefixes`（boolean）：是否显示字段前缀。
  - `share_fields` JSONB：公开主页/分享默认展示的字段白名单（默认 `["name","role"]`）。
  - `back_art` JSONB：`{type: 'portfolio'|'logo'|'photo', media_url, title}`。

```jsonc
// layout_items 元素示例
{
  "id": "name",
  "field": "name",          // 或 null 表示自定义文本
  "text": "陆景川",          // 覆盖资产文字；为空则取信息资产
  "x": 8, "y": 12,          // 自由模式：百分比坐标（0-100）
  "w": 60, "h": 12,         // 自由模式：宽高百分比
  "size": 28,               // 字号 px（10-40）
  "hidden": false,
  "cells": [0, 1, 2],       // 网格模式：占用格子索引（行优先）
  "grid_w": 3, "grid_h": 1  // 网格占格（横排 1×N / 竖排 N×1）
}
```

### 5.3 打印网格设计（`card_design.artwork` 扩展）
- `kind`：`'grid' | 'free'`，两种模式并存。
- 网格规格：
  - 竖版 `54×85mm`：`cols = 4, rows = 10`；横排占格上限 `1×4`，竖排上限 `10×1`；卡背预留 `2列×4行` 微信二维码区（固定起始格 22）。
  - 横版 `85×54mm`：`cols = 10, rows = 4`；横排占格上限 `1×10`，竖排上限 `4×1`；卡背预留 `4列×2行` 微信二维码区。
- 冲突规则：放置/调整占格/切换方向时若越界或碰撞，**保留上一有效布局**并返回冲突格索引。
- 字段标记：`marker: 'icon' | 'prefix' | 'plain'`（姓名固定 `plain`）。
- 配色：`palette`（10 套预设：卡底色、文字色、强调色 + `show_nfc_sticker`）。
- 制卡需求：`requirements`（用途、预算、纸张质感、参考说明），随设计稿保存并进入订单快照。

### 5.4 名片夹（收卡）
- 新增表 `saved_card`：
  - `id`、`owner_user_id`（收藏人）、`source_user_id`（名片主人，可空）、`source_token`、`share_id`。
  - `snapshot` JSONB：保存时刻的授权字段快照。
  - `created_at`，唯一约束 `(owner_user_id, source_token, share_id)` 防重复收藏。

---

## 6. 接口与关键流程改造

### 6.1 后端 REST API 调整（`server/`）
- **用户与资产**：
  - `GET /api/users/me/assets`、`PUT /api/users/me/assets`：读写公共信息资产。
  - `GET /api/users/me/homepage`：返回用户唯一公开主页 URL 与 token。
- **多名片管理**（`ProfileController`）：
  - `GET /api/profiles`：我的全部名片列表。
  - `POST /api/profiles`：新建名片（从信息资产初始化）。
  - `PUT /api/profiles/{id}`：更新名片版式与配置（服务端校验网格占格合法性）。
  - `POST /api/profiles/{id}/activate`：设为当前使用名片。
  - `DELETE /api/profiles/{id}`：删除名片（至少保留一张或回退空态）。
- **名片夹**：
  - `GET /api/holder/received`：我收到的名片列表。
  - `POST /api/holder/received`：保存名片到名片夹（需 JWT，body 为分享标识/快照）。
  - `DELETE /api/holder/received/{id}`：移除。
- **公开接口**（`PublicCardService`）：
  - `GET /api/p/{token}`：兼容用户 token（解析当前名片）、实体卡 token、旧名片 token；按 `share_fields` / `visibility` 双重过滤；响应新增 `layout`、`backArt`、`shareId` 等驼峰字段。
  - 修复现有缓存粒度：按「访客身份/授权范围 + token」或仅缓存公共快照，避免 60s 缓存导致越权或切换名片不生效。

### 6.2 Canvas 2D 动态背景引擎（双端同步）
- 在 `miniprogram/src/dynamic/v7/` 与 `h5/src/dynamic/v7/` 维护同一套 Canvas 2D 渲染器（逐行同步，沿用 ADR-009 约定）。
- 将 V7 GLSL 中的 10 款主题（流体渐变、光谱构成、等离子、远山、日照弥散、潮汐下沉、潮汐晕染、蓝弧、珊瑚流光、绯青流）拆解为：
  1. 三色基底 + 多层径向/线性渐变光斑；
  2. 正弦/值噪声驱动的波形路径与位移；
  3. 底部压暗渐变保证文字对比度；
  4. 预生成噪点纹理叠加（`globalCompositeOperation = 'overlay'`）。
- 性能策略：30fps 限帧、DPR≤2、IntersectionObserver 离屏暂停、`prefers-reduced-motion`/省流模式/列表缩略图直接渲染 CSS 渐变静态帧；彻底移除像素小人逻辑。

### 6.3 收卡登录场景与前后端职责边界（已收敛）

为避免落地页（`h5/`）与 C 端应用（`miniprogram/`）功能重叠，职责已明确拆分：
- **`h5/` 为纯匿名访客落地页**：只提供名片浏览、3D 翻面、横竖版切换、`.vcf` 导出与链接分享；**已移除 H5 内的短信登录与名片夹列表管理**，无任何登录态。
- **所有登录与收卡管理统一收归小程序**（`pages/receive/index`、`pages/holder/index`）。

| 场景 | 流程 | 状态 |
|---|---|---|
| **NFC 碰卡（手机默认浏览器）** | H5 点「保存到名片夹」→ `POST /api/p/{token}/scheme` → 跳转 `weixin://dl/business/?t=...` 拉起微信直达收卡页 → `POST /api/auth/wechat` 静默登录 → 一键保存 | **已实现（含 dev mock，待正式 AppID 真机验收）** |
| **小程序内分享收卡** | `onShareAppMessage` 分享 → 好友点开进入 `pages/receive/index` → 未登录可一键微信登录并保存 | **已实现** |
| **微信内打开 H5** | 引导跳小程序（后续可升级 `<wx-open-launch-weapp>` 或公众号静默授权） | 基础引导已实现，开放标签 TODO |

### 6.4 小程序申请期 Debug 方案
- **Mock 优先**：`miniprogram/` 默认 `TARO_APP_MOCK=true`；后端未配置 `WECHAT_MINIAPP_APPID/SECRET` 时，`/api/auth/wechat` 与 `/api/p/{token}/scheme` 自动进入 dev mock。
- **多账号调试**：后端支持固定短信验证码 `123456` 自动注册登录、手机号/邮箱密码登录（ADR-010），以及 mock `code` 映射确定性微信 openid，方便模拟多用户测试。
- **本地联调**：微信开发者工具勾选「不校验合法域名…」，直连 `TARO_APP_API_BASE=http://localhost:8080/api`；通过 Scheme 冷启动进入 `pages/receive/index` 时不会被登录守卫拦截。

---

## 7. UI 与主题落地规范

- **四主题 Tokens**：以 `design-system/main-ui/atmospheric-glass/V2.3/tokens.css` 为准，统一 `--background`、`--surface`、`--glass-tint`、`--border`、`--text`、`--supporting`、`--active`、`--cta` 及导航选中渐变变量。
- **小程序性能适配**：全局背景使用 V2.3 环境光 SVG（soft/medium 两档），玻璃卡片用半透明白/深色填充 + 1px 内描边模拟光学边缘，列表项保持实底。
- **会员 UI**：B2 融合折冠 SVG（白金/黑金）+ 1.3s 碎片拼合 CSS 动画 + 「查看开通选项」主按钮（`#254876`、48px、圆角 12px、15px 粗体白字）。
- **图标**：将 `design-system/icons/V1.9/svg/24` 引入小程序与 H5（构建为 SVG 雪碧图或 base64/data-uri 组件），替换全部占位文字/符号图标。

---

## 8. 分阶段实施计划

1. **阶段一：品牌、主题基座与多名片契约**
   - 全局更名「碰头」，接入四主题 Tokens 与 V1.9 图标，调整四项 TabBar（新增名片夹，订单迁入我的）。
   - 后端 Flyway V8：用户唯一 `public_token`、`profile` 版式字段扩展、`saved_card` 表；多名片 CRUD 与 activate 接口；mock 同步。
2. **阶段二：名片首页、信息资产与动态名片编辑器**
   - 首页空态/有卡态、横竖版切换、3D 翻面与背面作品上传。
   - 信息资产粘贴识别与编辑；动态名片编辑器（母版、自由/网格拖拽、头像、前缀、另存模板）。
   - Canvas 2D 移植 10 款动态背景并接入首页/编辑器/H5，移除像素小人。
3. **阶段三：分享范围、名片夹与唯一主页**
   - 分享页字段勾选与预览；小程序接收页一键保存（场景 C）；H5 唯一用户主页 `/u/{token}` 渲染、vCard 导出与 Debug 登录收卡。
4. **阶段四：打印网格工坊与会员 UI**
   - 制卡需求表单 → 打印网格/自由双模编辑器（4×10 / 10×4 变换、二维码固定位、冲突回退、图标/前缀标记、10 套配色）→ 预检与下单快照。
   - 会员落地页、B2 徽章与激活动效前端实现。

---

## 9. 后续 TODO

- [ ] 微信小程序正式 AppID/AppSecret 下发后：配置 `WECHAT_MINIAPP_APPID` / `WECHAT_MINIAPP_SECRET` / `WECHAT_MINIAPP_ENV`，配置 request 合法域名，真机验收 URL Scheme 拉起与 `wx.login` 静默登录。
- [ ] 已有手机号/密码账号主动「绑定/解绑微信」接口（`wechat_openid/unionid` 槽位与唯一索引已在 V10 就绪）。
- [ ] 微信内 H5 的 `<wx-open-launch-weapp>` 开放标签或公众号静默授权（依赖已认证企业服务号）。
- [ ] 会员真实订阅、支付与权益门控（本期仅前端 UI 样式）。
- [ ] 真实微信支付、AI 生成服务、NFC 贴纸工艺与生产出血规格（待供应链确认）。
