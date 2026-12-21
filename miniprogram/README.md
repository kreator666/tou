# 透 TOU 用户端（微信小程序 + H5）

电子名片 × NFC 透卡产品的用户端：建名片、透卡工坊设计、下单购买、收卡激活。同一套 Taro 代码编译双端：

- **weapp**：微信小程序（主端）
- **h5**：浏览器版，覆盖完整流程（登录 → 建名片 → 透卡设计 → 下单 → 卡片激活）

技术栈：Taro 4 + React 18 + TypeScript + SCSS + pnpm，无重型 UI 库（组件自写）。

## 快速开始

```bash
# 安装依赖（node 22 / pnpm 10）
pnpm install

# 微信小程序：开发（watch 编译到 dist/）
pnpm dev:weapp
# 微信小程序：生产构建（产出 dist/，可导入微信开发者工具）
pnpm build:weapp

# H5：开发（dev server，端口 5180）
pnpm dev:h5
# H5：生产构建（产出 dist-h5/，静态托管即可）
pnpm build:h5
```

## H5 端说明

- **访问入口**：`http://localhost:5180/`（hash 路由，未登录自动跳 `#/pages/login/index`）。
- **登录方式**：验证码登录（手机号 + 验证码，开发环境后端固定 `123456`）/ 密码登录 / 注册（手机号或邮箱 + 密码 8-64 位，注册即登录，ADR-010）；微信一键登录按钮仅小程序端渲染，H5 端隐藏并显示提示文案。
- **API 代理**：H5 dev 下前端请求相对路径 `/api`，由 devServer 代理到 `http://localhost:8080`（`config/index.ts` 的 `h5.devServer.proxy`），免跨域；生产与后端同源反代即可，也可用 `TARO_APP_API_BASE` 指定完整地址。
- **端口约定**：5180（本工程 H5），避开 h5/ 落地页 5173、admin/ 5174。
- **桌面端限宽**：≥768px 视口下应用整体限宽 520px 居中（含 tabBar），两侧浅灰背景；实现为平台差异文件 `src/styles/h5-desktop.{h5,weapp}.ts` + `h5-desktop.scss`（weapp 构建为空实现不受影响）。注意约束目标是 `#container.taro-tabbar__container`（Taro h5 的 body 直接子节点，panel+tabBar 的 flex 父容器），宽度用 `520PX`（大写阻止 pxtransform 转 rem）。
- **与小程序端的差异**：
  - canvas 2d 获取方式不同：统一收口在 `src/utils/canvas.ts`（weapp 走 node 查询，h5 走 DOM 查询），页面不感知平台；
  - 设计器在 H5 桌面浏览器额外支持鼠标拖拽图层（`IS_H5` 条件挂载 onMouse* 事件）；
  - 「碰一碰激活」在 H5 端提示"请在微信小程序中使用"；
  - tabBar 由 Taro h5 自动渲染；无 iconPath 时的空图标占位框已在 `app.scss` 全局隐藏（weui-tabbar__icon 仅存在于 H5）。
- **环境变量注意**：`TARO_APP_*` 变量必须在 `config/dev.ts` / `config/prod.ts` 的 `env` 中声明才会被 DefinePlugin 静态替换（浏览器没有 `process` 对象，未声明会直接 ReferenceError），新增变量务必同步声明。

## 导入微信开发者工具

1. 执行 `pnpm build:weapp`（或保持 `pnpm dev:weapp` watch）。
2. 微信开发者工具 → 导入项目 → 选择 `miniprogram/` 目录（`project.config.json` 中 `miniprogramRoot` 已指向 `dist/`）。
3. `project.config.json` 已配置正式 AppID（`wxc4d876e78ce933c9`），并关闭 `urlCheck` 方便联调本地接口。若需真实微信登录，请先在开发者工具右上角登录微信账号，并在「详情 → 基本信息」确认 AppID 未被改成测试号（`touristappid` 会进入游客模式，`wx.login` 仅返回模拟 code）。
4. 代码上传密钥 `private.wxc4d876e78ce933c9.key` 已放在 `miniprogram/` 根目录（`.gitignore` 忽略 `*.key`，勿提交勿外传）：供 `miniprogram-ci` 免登录上传/预览（`privateKeyPath` 指向它）；开发者工具内手动上传走登录账号，无需该密钥。

## mock 开关

`src/config/index.ts`（双端通用）：

- `MOCK_ENABLED`：默认 `true`，所有接口走 `src/mock/` 内存数据（持久化到 storage），**后端未启动也能全功能演示**。
  联调真实后端时注入环境变量 `TARO_APP_MOCK=false`（如 `TARO_APP_MOCK=false pnpm dev:h5`）。
- `PAY_MOCK_ENABLED`：默认 `false`，下单页走**真实微信支付**（后端 v3 JSAPI 下单 → `Taro.requestPayment`）；仅显式设 `TARO_APP_PAY_MOCK=true` 时走 `/mock-pay` 模拟支付，便于无商户号环境开发。
- `API_BASE`：小程序端默认 `http://localhost:8080/api`；H5 端默认相对路径 `/api`（dev 走 devServer 代理）。均可用 `TARO_APP_API_BASE` 覆盖。

mock 环境登录验证码固定为 **123456**。清除 mock 数据：开发者工具 → 清除缓存 → 清除数据缓存（storage key：`tou_mock_db`）。

## 主题体系（ADR/PRD 第七章）

- design token 定义在 `src/themes/tokens.ts`：`business`（海军蓝/深灰/香槟金）与 `minimal-tech`（冰白/钛灰/青绿）两套，含颜色/圆角/阴影/字号层级。
- 运行时注入：每个页面根节点包 `ThemeRoot`（`src/components/ThemeRoot/`），挂 `theme-{id}` class + 内联 CSS 变量，样式全部走 `var(--color-*)` 等变量。
- 「我的」页可切换主题：本地 storage 持久化（`tou_theme_id`）+ 同步 `PUT /api/users/me/theme`，失败静默（弱网容错）。

## 头像与卡通像素形象（ADR-007）

- **上传**：编辑资料页头像项 → `Taro.chooseImage`（H5 为 file input）→ `Taro.uploadFile` 到 `POST /api/media/uploads`（multipart `file` + `type=avatar`）→ 返回 `/uploads/**` 相对 URL 写入 `profile.avatar` 随表单保存。H5 dev 由 devServer 代理 `/uploads`；weapp 端经 `resolveMediaUrl()`（`src/config/index.ts`）拼后端源站。
- **照片显示**：头像照片不做像素化——名片页头部、编辑资料页头像项直接 `<Image>` 圆角裁切显示（加载失败回退静态随机像素小人）。
- **特征提取**：`src/anim/portraitFeatures.ts`（程序化，不用 AI）——头像缩到 32x32 采样，发色区(y8~30%)暗像素主色 / 肤色区(y30~55%)暖色主色 / 衣色区(y65~90%)排除近白后主色（4bit 量化分桶取最高频桶平均色）+ 顶部覆盖率推断发型；按 URL 内存缓存；失败返回 null 回退随机像素小人。**与 h5 端逐行一致**。
- **卡通像素小人**：`src/anim/pixelPerson.ts`——`genPersonFromFeatures({skin,hair,cloth,style})` 用特征生成 12x12 镜像像素画（布局：发型三选一/眼睛/身体/腿=衣色×0.7）；`genRandomPerson(seed)` 无头像兜底（FNV-1a+mulberry32，PRNG 顺序固定：肤色→发色→衣色→发型）。**与 h5 端同算法**。
- **组件**：`src/components/PixelAvatar`（props：avatarUrl/name/size/animated）——有头像=特征卡通小人（提取中先显随机小人再替换），无头像=随机小人；呼吸动画 30fps 限帧、dpr≤2、dt 限幅。
- **备选保留**：`src/anim/pixelate.ts` 整图像素化管线当前未使用（备选），平台辅助函数已上移到 `src/utils/canvas.ts`（createOffscreen2d / loadCanvasImage）。
- **H5 端两个坑（已规避，改动时注意）**：
  1. Taro h5 的 `<Canvas>` 是 Stencil web component，懒水合可能 >10s——PixelAvatar 在 H5 端改为向 wrapper View 内 append 原生 `<canvas>`（`utils/canvas.ts` 的 `initCanvas2d` 仍服务设计器/分享页等页级 canvas，已加长重试窗口 + `componentOnReady`）。
  2. 嵌入式 webview 遮挡时 RAF 会被整体暂停——H5 端动画循环用 `setInterval(33ms)` 而非 `requestAnimationFrame`（weapp 端仍用 canvas 节点 RAF）。

## 动态展示区（ADR-009）

- **三种展示方式**（`Profile.dynamic_config`，PUT profiles 覆盖式更新，null=按 canvas 渲染）：
  1. `canvas`：特征卡通像素小人（默认，无配置）；
  2. `video`：`video_url` 必填——chooseVideo → 前端校验 ≤15s/≤20MB → `POST /api/media/uploads type=video`，可选 `poster_url` 封面；名片页 muted/autoplay/loop 播放，失败降级 poster/随机小人；
  3. `template`：`template_id` 四选一（商务深蓝/极简光晕/暖橙杂志/暗夜霓虹），模板库网格实时缩略预览。
- **模板/装饰定义（与访客 h5 端逐行一致，复刻直接复制这两个文件）**：
  - `src/dynamic/templates.ts`：4 款模板（bg/decor/accent/头像版式/名字头衔样式）
  - `src/dynamic/decorations.ts`：8 个 SVG 装饰（star/ring/dots/sparkle/wave/bolt/heart/leaf），`decorationDataUri(id,color)` 生成 data-uri
- **渲染组件**：`src/components/TemplateStage`（背景+图案装饰纯 CSS+头像+名字头衔，头像直径=舞台高×size 走纯 CSS 比例）与 `src/components/DecorationLayer`（所有 mode 共用的装饰叠加层）。
- **编辑页** `pages/dynamic-edit`：方式 tab + 预览舞台；装饰编辑器（点图标添加到中央、舞台拖动 x/y、选中后放大/缩小/删除，≤10 个，scale∈[0.5,2]，存 `dynamic_config.decorations` 顶层适用所有 mode）；名片页动态区右上角「编辑」进入。
- **尺寸注意**：Taro h5 会把内联/scss 的 px 按设计稿基准转 rem，比例类尺寸一律用百分比/rpx（头像宽高走 % 而非 JS 测量 px）。

## 页面结构

| 路径 | 说明 |
|---|---|
| `pages/profile/index` | tab·名片：名片预览（照片头像 + 动态区三模式渲染 + 装饰叠加）、编辑/分享/动态区编辑入口 |
| `pages/dynamic-edit/index` | 动态区编辑：canvas 小人/上传视频/模板三方式 + 装饰编辑（ADR-009） |
| `pages/workshop/index` | tab·透卡工坊：模板库（动态同款/商务/科技/动漫/美漫分类；动态同款=名片动态区背景静态定格，ADR-011） |
| `pages/orders/index` | tab·订单：订单列表 + 状态标签 |
| `pages/mine/index` | tab·我的：用户信息、主题切换、功能入口 |
| `pages/login/index` | 登录/注册：验证码登录 · 密码登录 · 手机号/邮箱注册（ADR-010）；微信一键登录为 TODO |
| `pages/profile-edit/index` | 编辑资料：头像上传（像素化预览）+ 全字段表单 + 字段级可见性 |
| `pages/profile-share/index` | 分享：名片级 public_token 短链（ADR-008 创建即有，不依赖实体卡）+ 复制 + canvas 二维码占位 |
| `pages/workshop-designer/index` | 设计器：canvas 2d 正反面、图层拖动、安全区/禁印区、保存/预检 |
| `pages/order-confirm/index` | 确认订单：材质/数量/价格明细/地址，提交 + 模拟支付 |
| `pages/order-detail/index` | 订单详情：状态时间线、物流单号、设计快照 |
| `pages/cards/index` | 我的卡片：token 尾号/状态（使用中/已挂失等）/绑定名片、挂失（二次确认）；空态引导去透卡工坊 |
| `pages/card-activate/index` | 绑定卡片（可选）：出厂卡已自动绑定（ADR-008），此入口仅用于绑定早期空白卡 |
| `pages/settings/index` | 设置：隐私说明、退出登录 |

目录约定：`src/api/`（接口层，类型在 `types.ts`；`media.ts` 为 uploadFile 上传通道）、`src/anim/`（pixelate 像素化管线、pixelPerson 随机像素小人）、`src/mock/`（mock 路由与数据）、`src/themes/`（token 与注入逻辑）、`src/components/`（ThemeRoot/PixelAvatar/StatusTag）、`src/utils/`（登录守卫、格式化、伪二维码绘制、canvas 平台抽象）。

## 对接接口清单

| 接口 | 用途 |
|---|---|
| `POST /api/auth/sms-code` | 发送短信验证码 |
| `POST /api/auth/login` | 手机号+验证码登录（JWT） |
| `POST /api/auth/register` / `POST /api/auth/login-password` | 手机号/邮箱+密码注册（注册即登录）/登录（ADR-010） |
| `GET /api/users/me` | 当前用户信息 |
| `PUT /api/users/me/theme` | 同步主题偏好 |
| `GET /api/profiles/mine` | 我的名片 |
| `POST /api/profiles` / `PUT /api/profiles/{id}` | 创建/编辑名片（含 visibility JSONB） |
| `POST /api/media/uploads` | 图片上传（multipart file + type=avatar，返回 /uploads/** URL） |
| `GET /api/templates` | 模板库（按分类） |
| `POST /api/designs` | 保存设计稿（artwork JSON，mm 坐标系） |
| `POST /api/designs/precheck` | 自动预检（最小字号/安全区/二维码/NFC 标记） |
| `GET /api/config/public` | 公开配置：兜底单价 cardUnitPrice/运费/制作时效（ADR-005） |
| `GET /api/products/skus` | 商品 SKU 列表（匿名可访问；失败回退本地 `SKU_OPTIONS`） |
| `POST /api/orders` | 下单（服务端按 SKU 单价 × 数量 + 运费计价） |
| `GET /api/orders` / `GET /api/orders/{id}` | 订单列表/详情 |
| `POST /api/orders/{id}/pay/wechat` | 微信支付 v3 JSAPI 下单 → `{timeStamp, nonceStr, package, signType, paySign}`，前端 `Taro.requestPayment` 拉起收银台；支付结果以 `/api/pay/wechat/notify` 回调为准 |
| `POST /api/orders/{id}/mock-pay` | 模拟支付（仅 `TARO_APP_PAY_MOCK=true` 联调环境） |
| `GET /api/cards/mine` | 我的卡片 |
| `GET /api/cards/lookup?card_no=` | 按卡背编号查卡 |
| `POST /api/cards/{id}/activate` | 激活绑定 |
| `POST /api/cards/{id}/disable` | 挂失 |

## 遗留 TODO

- **微信一键登录/绑定**：需已认证小程序资质，`pages/login/index.tsx` 已留 TODO；后端 `wechat_openid` 槽位已建（ADR-010），小程序上线后连同已有账号绑定一并接。
- **真实微信支付（已接入）**：`TARO_APP_PAY_MOCK` 未设或为 `false` 时，确认订单页调 `POST /api/orders/{id}/pay/wechat` 拿 prepay 参数并 `Taro.requestPayment` 拉起收银台（小程序内微信支付，signType=RSA），取消/失败提示「支付未完成」；支付成功状态以服务端 `/api/pay/wechat/notify` 回调为准（幂等推进订单 → 待审核并发卡）。无商户号环境开发设 `TARO_APP_PAY_MOCK=true` 走原 mock-pay。退款暂未接。
- **真实二维码**：分享页与设计器当前为自绘伪二维码占位（`src/utils/pseudoQr.ts`），正式版接入 uqrcode 等轻量库。
- **weapp 端网络图片像素化**：生产环境需把后端域名配入小程序 downloadFile 合法域名（dev 工具关闭 urlCheck 即可）。
- **图片上传（设计器）**：设计器图片图层为占位，待接 `POST /api/media/uploads`（头像上传已通，可复用 `src/api/media.ts`）。
- **碰一碰激活**：小程序无 NFC 读卡能力，当前为占位入口；正式方案走碰卡打开落地页引导。
- **tabBar 图标**：当前纯文字占位，正式版补 iconPath。
