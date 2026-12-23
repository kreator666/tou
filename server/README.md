# 透 TOU 后端服务（server/）

碰头（原透 TOU）电子名片 × NFC 透卡产品的后端 API：Spring Boot 3 单体、按模块分包（account / profile / holder / template / media / card / design / order / product / pay / theme / config / audit / admin / common），MyBatis-Plus + PostgreSQL + Flyway + Redis（可选降级）+ JWT 双体系认证。

## 启动方式

```bash
# 1. 启动依赖（PostgreSQL 15 + Redis 7）
docker compose -f ../deploy/docker-compose.yml up -d

# 1b. 若本机 5432 被其他 PostgreSQL 占用（端口冲突），叠加开发覆盖文件（不改 deploy 原文件）：
docker compose -f ../deploy/docker-compose.yml -f docker-compose.dev.yml up -d
#    然后以环境变量指向 55432 启动应用（见下）

# 2. 编译
mvn -q -DskipTests package

# 3. 运行（默认连 localhost:5432/tou）
java -jar target/tou-server.jar
#    端口冲突时：
DB_URL="jdbc:postgresql://localhost:55432/tou" java -jar target/tou-server.jar

# 4. 冒烟（应用启动后另开终端，支持传 base_url 或 BASE_URL 环境变量）
bash scripts/smoke.sh http://127.0.0.1:8080
```

配置默认值均在 `src/main/resources/application.yml`，可用环境变量覆盖：
`SERVER_PORT` / `DB_URL` / `DB_USER` / `DB_PASSWORD` / `REDIS_HOST` / `REDIS_PORT` / `JWT_SECRET` / `JWT_TTL` / `H5_BASE_URL` / `UPLOAD_DIR` / `WECHAT_MINIAPP_APPID` / `WECHAT_MINIAPP_SECRET` / `WECHAT_MINIAPP_ENV` / `WECHAT_VIRTUAL_OFFER_ID` / `WECHAT_VIRTUAL_SANDBOX_APP_KEY` / `WECHAT_VIRTUAL_PROD_APP_KEY` / `WECHAT_VIRTUAL_ENV` / `AUTH_PASSWORD_REGISTER_ENABLED`。

说明：
- Redis 连接失败不影响启动与运行：缓存/频控全部 try/catch 降级为直查数据库（`common/redis/RedisHelper`）；微信 `access_token` 在 Redis 不可用时自动使用进程内内存缓存兜底。
- 首次启动自动执行 Flyway 迁移建表 + 种子数据（主题 2 条 / 模板 8 条 / sys_config 全键 / product_sku 5 条），并创建管理员账号。
- Windows 下若 8080 已有进程以 `java -jar target/tou-server.jar` 运行，jar 文件被占用会导致 `repackage` 重命名失败；请在隔离目录打包或改用其他构建目录验证，勿直接终止正在使用的服务。

### 微信小程序配置与认证安全

NFC 碰卡链路：H5 落地页点击「保存到名片夹」→ `POST /api/p/{token}/scheme` 生成 URL Scheme → 拉起微信直达小程序 `/pages/receive/index` → `Taro.login()` 拿 code 调 `POST /api/auth/wechat` 静默换取 JWT → 一键保存到名片夹。

| 配置项 | 环境变量 | 默认值 | 说明 |
|---|---|---|---|
| `wechat.miniapp.appid` | `WECHAT_MINIAPP_APPID` | 空 | 小程序 AppID |
| `wechat.miniapp.secret` | `WECHAT_MINIAPP_SECRET` | 空 | 小程序 AppSecret（仅服务端持有，不落库不入仓） |
| `wechat.miniapp.env-version` | `WECHAT_MINIAPP_ENV` | `release` | 生成 Scheme 打开的小程序版本（`release` / `trial` / `develop`） |
| `auth.password-register-enabled` | `AUTH_PASSWORD_REGISTER_ENABLED` | `true` | 是否开放密码注册；生产未接邮箱/短信二次验证前建议置 `false` |

米大师 2.0 虚拟支付配置（V12 已接入，`common/wechat/WechatVirtualPayProperties`，`offerId` 与当前环境 `AppKey` 均非空时 `isConfigured()=true`，未配置时 `prepare` 抛 `500 虚拟支付未配置`；AppKey 仅服务端 HMAC-SHA256 签名使用，禁止打印日志）：

| 配置项 | 环境变量 | 默认值 | 说明 |
|---|---|---|---|
| `wechat.virtual-pay.offer-id` | `WECHAT_VIRTUAL_OFFER_ID` | 空 | 米大师 offerId |
| `wechat.virtual-pay.sandbox-app-key` | `WECHAT_VIRTUAL_SANDBOX_APP_KEY` | 空 | 沙箱 AppKey（`env=1` 时生效） |
| `wechat.virtual-pay.prod-app-key` | `WECHAT_VIRTUAL_PROD_APP_KEY` | 空 | 正式 AppKey（`env=0` 时生效） |
| `wechat.virtual-pay.env` | `WECHAT_VIRTUAL_ENV` | `0` | `0` 正式 / `1` 沙箱 |

微信支付 v3（JSAPI 小程序支付，实体商品订单已接入，`common/wechat/pay/WechatPayProperties`，商户号/APIv3 密钥/证书序列号/私钥路径四项均非空时 `isConfigured()=true`；APIv3 密钥与商户私钥禁止打印日志，私钥用证书工具生成的 `apiclient_key.pem` 文件）：

| 配置项 | 环境变量 | 默认值 | 说明 |
|---|---|---|---|
| `wechat.pay.mchid` | `WECHAT_PAY_MCHID` | 空 | 微信支付商户号（普通商户，需与小程序 AppID 绑定授权） |
| `wechat.pay.apiv3-key` | `WECHAT_PAY_APIV3_KEY` | 空 | APIv3 密钥（回调报文解密 / 平台证书自动管理） |
| `wechat.pay.cert-serial-no` | `WECHAT_PAY_CERT_SERIAL_NO` | 空 | 商户 API 证书序列号 |
| `wechat.pay.private-key-path` | `WECHAT_PAY_PRIVATE_KEY_PATH` | 空 | 商户私钥 PEM 文件路径（生产 `/opt/tou/server/wxpay/apiclient_key.pem`，本地 `server/wxpay/apiclient_key.pem`） |
| `wechat.pay.public-key-id` | `WECHAT_PAY_PUBLIC_KEY_ID` | 空 | 微信支付公钥 ID（`PUB_KEY_ID_...`；**2025 年后新商户无 RSA 平台证书，必须申请微信支付公钥并配置此项**） |
| `wechat.pay.public-key-path` | `WECHAT_PAY_PUBLIC_KEY_PATH` | 空 | 微信支付公钥 PEM 文件路径（与私钥同目录部署；公钥为公开材料。两项均配 → `RSAPublicKeyConfig` 公钥模式；不配 → 回退平台证书自动管理，老商户） |
| `wechat.pay.notify-url` | `WECHAT_PAY_NOTIFY_URL` | `https://comedyclaw.cn/api/pay/wechat/notify` | 支付结果回调地址（须公网可达，供微信服务端推送） |

- **微信支付闭环（实体订单）**：小程序 `POST /api/orders/{id}/pay/wechat`（登录，订单须为本人且待支付、已绑定 `wechat_openid`）→ 后端用官方 SDK `JsapiServiceExtension.prepayWithRequestPayment` 下单（`out_trade_no=order_no`、金额单位分、预写 `WECHAT` 待支付流水）→ 返回 `{timeStamp, nonceStr, package, signType, paySign}` → 前端 `wx.requestPayment` 拉起收银台 → 微信推送 `POST /api/pay/wechat/notify`（匿名，`NotificationParser` 验签解密；验签失败 401、非 `SUCCESS` 状态直接确认）→ 事务内 `SELECT ... FOR UPDATE` 行级锁幂等推进：`payment_status→已支付`、`fulfillment_status→待审核`（与 mock-pay 同一状态机），回调金额与应付校验一致后流水写成功（`trade_no=transaction_id`），并生成实体卡 + 写卡任务；成功应答 `{"code":"SUCCESS"}`，处理失败应答 `FAIL` 供微信重推。SDK：`com.github.wechatpay-apiv3:wechatpay-java`。
- **平台证书与公钥两种模式**：`wechat.pay.public-key-id` + `public-key-path` 均配置时走 `RSAPublicKeyConfig`（微信支付公钥模式，新商户在商户平台「账户中心 → API安全 → 验证微信支付身份 → 微信支付公钥」申请；`/v3/certificates` 返回 404 `RESOURCE_NOT_EXISTS` 的平台须用此模式）；否则回退 `RSAAutoCertificateConfig` 平台证书自动管理（老商户）。两种模式共用同一套下单与回调验签链路。SDK 初始化失败不拖垮应用启动，仅置未就绪态（ERROR 日志），调用支付返回 `503 微信支付未就绪：检查商户平台公钥配置`。

- **虚拟支付闭环**：小程序 `POST /api/pay/virtual/prepare {sku_id, code}` 获取 `sign_data / pay_sig / signature / mode:"short_series_goods"` → 前端调 `wx.requestVirtualPayment` → 微信发货推送 `POST /api/pay/virtual/notify`（匿名，兼容 XML/JSON，需先经 `query_order` 核实已支付才发货）或前端支付成功后调 `POST /api/pay/virtual/query {out_trade_no}` 主动查单补发货 → 事务内行级锁幂等发放会员并尽力回调 `notify_provide_goods`。已发布种子道具：SKU `memberForever`（终生会员，0.10 元 / 10 分，米大师后台道具 `virtual_product_id=member`，V13 由 memberForever 调整对齐——道具 ID 必须与米大师后台已发布道具一致，否则拉起支付报 `-15010 道具未发布`）。

- **已移除模拟登录**：短信验证码登录（原 dev 固定 `123456`）与 Mock 微信 openid 模拟均已从代码中移除；`/api/auth/wechat` 始终调用微信官方 `jscode2session`，`/api/auth/sms-code` 与 `/api/auth/login` 返回 `403` 待真实短信服务商接入。
- **本地密钥文件（推荐）**：复制 `application-local.yml.example` 为 `server/application-local.yml`（已在 `.gitignore` 忽略）填入真实值，启动时加 `SPRING_PROFILES_ACTIVE=local java -jar target/tou-server.jar` 即可加载，避免密钥入仓。
- **个人主体无 Scheme 权限（85407/48001）**：微信仅对非个人主体开放 `generatescheme`。当微信返回无权限时，`/api/p/{token}/scheme` 降级返回 `{mock:false, scheme:"", no_scheme_permission:true, path, query, env_version}`，H5 展示前往小程序的引导抽屉而非报错。

## 种子账号

| 体系 | 账号 | 说明 |
|---|---|---|
| 后台管理员 | `admin` / 初始密码取 `ADMIN_INITIAL_PASSWORD`（默认仅本地开发用 `admin123`） | BCrypt 存储，`POST /api/admin/auth/login`；生产环境已修改默认密码 |
| C 端微信用户 | 小程序内 `Taro.login()` | `POST /api/auth/wechat` 静默登录/自动注册 |
| C 端密码账号 | 手机号或邮箱 + 密码（8-64 位） | ADR-010 `POST /api/auth/register`（受 `AUTH_PASSWORD_REGISTER_ENABLED` 控制） |

## 接口清单

统一信封 `{code:0, message:"ok", data:...}`；分页 `{list, total, page, size}`。
除标注「匿名」外均需 `Authorization: Bearer <jwt>`；`/api/admin/**` 需 ADMIN 角色。

### C 端（小程序/H5）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/auth/sms-code` | 发送验证码（匿名，dev 固定 123456，60s 频控） |
| POST | `/api/auth/login` | 验证码登录 → `{token, user}`（匿名，自动注册） |
| POST | `/api/auth/register` | 手机号/邮箱 + 密码注册（8-64 位，注册即登录）→ `{token, user}`（匿名，ADR-010） |
| POST | `/api/auth/login-password` | 手机号/邮箱 + 密码登录 → `{token, user}`（匿名；未设密码的验证码账号同样报「账号或密码错误」） |
| POST | `/api/auth/wechat` | 微信小程序静默登录 `{code}`（匿名）：jscode2session 换 openid/unionid（未配置密钥走确定性 mock），按 `wechat_openid` → `wechat_unionid` 查找或自动注册 C 端用户，`BANNED` 返回 403 → `{token, user}`（与 `/api/auth/login` 一致） |
| GET | `/api/users/me` | 当前用户信息（含 `theme_code`、`public_token`、`member_type`、`member_since`、`member_expire_at`、`is_member`） |
| GET | `/api/users/me/assets` | 读取公共信息资产 `{name,role,org,bio,phone,wechat,email,douyin,red,website,avatar,brand_logo}`；为空时用最近一张名片字段初始化返回 |
| PUT | `/api/users/me/assets` | 保存公共信息资产（`name` 必填，其余字符串限长；保存后失效用户主页缓存） |
| GET | `/api/users/me/homepage` | 用户唯一公开主页 → `{public_token, path:"/u/{token}", url:"{h5_base_url}/u/{token}"}` |
| PUT | `/api/users/me/theme` | 同步主题偏好：兼容数值 `{themeId}` 或字符串 `{themeId:"glass-night"}` / `{code:"glass-night"}` |
| GET | `/api/profiles` | 当前用户全部名片列表（`is_active` 优先，其次 `updated_at` 倒序） |
| POST | `/api/profiles` | 创建名片（支持从信息资产初始化；首张自动 `is_active=true`；创建即生成 public_token） |
| GET | `/api/profiles/mine` | 当前使用名片（优先 `is_active`，无则最新；无则 data=null） |
| PUT | `/api/profiles/{id}` | 编辑名片：基础字段 + `visibility` / `dynamic_config` + V7 版式字段（见下） |
| POST | `/api/profiles/{id}/activate` | 设为当前使用名片（事务内将其他名片 `is_active=false`） |
| DELETE | `/api/profiles/{id}` | 删除名片（仅本人；允许删到 0 张；删除当前名片时自动将最近更新的剩余名片设为当前；已绑定实体卡的名片禁止删除） |
| GET | `/api/holder/received` | 名片夹：我收到的名片列表（按 `created_at` 倒序，含 `snapshot`） |
| POST | `/api/holder/received` | 名片夹：保存名片 `{token}`（复用公开解析与过滤，重复保存幂等更新快照） |
| DELETE | `/api/holder/received/{id}` | 名片夹：移除收到的名片（仅本人可删） |
| GET | `/api/card-templates` | 我的模板：当前用户自存排版模板列表（按 `created_at` 倒序，`id` 为字符串，JSONB 字段还原为对象） |
| POST | `/api/card-templates` | 我的模板：保存模板 `{name, layout_preset?, layout_mode?, theme_key?, orientation?, surface_config?, layout_items, avatar_config?, show_prefixes?, kind?, id?}`（`name` 非空且 ≤64 字符，`layout_items` 数组元素复用名片版式校验；无 `id` 新增，带本人 `id` 覆盖更新）→ 完整模板对象 |
| DELETE | `/api/card-templates/{id}` | 我的模板：删除模板（仅本人可删，他人模板返回 404） |
| GET | `/api/themes` | 启用主题列表（V8 起为 Atmospheric Glass 四主题 `glass-day` / `glass-night` / `member-day` / `member-night`） |
| GET | `/api/templates?category=` | 模板列表（分类筛选） |
| POST | `/api/media/uploads` | 上传（multipart）；图片存 `data/uploads/` 返回 URL；视频（ADR-006 修订）：`video_enabled=true` 时允许动态区背景短视频（mp4/mov/webm、≤20MB），否则 501 |
| POST | `/api/designs` | 保存设计稿 artwork JSON（V7 `kind:"grid"` 网格或旧 `kind:"free"` mm 自由图层，原样存储并返回 `design_id` 与 `precheck`） |
| POST | `/api/designs/precheck` | 自动预检：网格模式校验空稿/占格越界与匹配/同面重叠/横竖排上限/卡背二维码固定预留区与内容/非姓名字号 <10px warning；自由模式校验最小字号/安全区越界/图层缺失/二维码 → `[{level,item,message}]` |
| POST | `/api/orders` | 下单 `{design_id, sku?, qty, shipping_address}`（服务端按 `product_sku` 上架 SKU 单价计价 + 设计快照冻结，ADR-005；`qty` 1-9999，未传 `sku` 默认 `pvc-frost`） |
| GET | `/api/orders?page=&size=` | 当前用户订单分页 |
| GET | `/api/orders/{id}` | 订单详情 |
| POST | `/api/orders/{id}/mock-pay` | dev 模拟支付：→ 已支付/待审核，生成 payment_record + physical_card（新 public_token，ADR-008 自动绑定默认名片并置 active）+ card_write_task（ADR-003） |
| POST | `/api/orders/{id}/pay/wechat` | 微信支付 v3 JSAPI 下单（仅本人且待支付、已绑定 `wechat_openid`，否则 400）：预写 `WECHAT` 待支付流水，向微信下单（`out_trade_no=order_no`）→ `{timeStamp, nonceStr, package, signType, paySign}` 供 `wx.requestPayment` |
| POST | `/api/orders/{id}/aftersale` | 申请售后 `{type, reason}` |
| GET | `/api/cards/mine` | 我的卡片 |
| GET | `/api/cards/lookup?card_no=` | 卡背编号查卡（激活前定位） |
| POST | `/api/cards/{id}/activate` | 激活绑定（ADR-008 幂等：已 active 直接成功；inactive 且属当前用户则绑定激活） |
| POST | `/api/cards/{id}/disable` | 挂失（写 audit_log） |
| POST | `/api/pay/virtual/prepare` | 虚拟支付下单准备 `{sku_id, code}`：`jscode2session` 校验/补写 `wechat_openid`（不一致 400），生成 22 位 `out_trade_no`（`VP+yyyyMMddHHmmss+6位随机数`）与固定键序 `sign_data`，计算双签名并落库 `CREATED` 订单 → `{out_trade_no, sign_data, pay_sig, signature, mode:"short_series_goods"}` |
| POST | `/api/pay/virtual/query` | 主动查单 `{out_trade_no}`（仅本人，他人 404）：已 `DELIVERED` 直接返回；否则调 `/xpay/query_order`，`2/3/4` 事务内幂等发货并尽力 `notify_provide_goods`，`5/8` 标记 `REFUNDED`，`6` 标记 `CLOSED` → `{out_trade_no, status, paid, member_type, member_expire_at, is_member}` |
| GET | `/api/pay/virtual/orders` | 当前用户虚拟支付订单列表（`created_at` 倒序，最多 50 条）→ `List<VirtualPayOrder>` |
| POST | `/api/pay/wechat/notify` | 微信支付 v3 支付结果回调（匿名）：`Wechatpay-*` 头验签 + 报文解密（SDK `NotificationParser` + 平台证书自动更新）；验签失败 401 / 非 `SUCCESS` 直接确认 / 金额校验 + 行级锁幂等推进订单（已支付/待审核）与流水（`trade_no=transaction_id`）并生成实体卡 + 写卡任务，成功 `{"code":"SUCCESS"}`、处理失败 `{"code":"FAIL","message":...}` 供微信重推 |

### 访客（匿名）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/p/{token}` | 名片公开数据：三级解析 ① `physical_card.public_token`（按卡状态 ACTIVE/LOST/INACTIVE）→ ② `sys_user.public_token`（查 `is_active` 名片，无 active 取最新，无名片 404）→ ③ `profile.public_token`（旧链接兼容）；`visibility=private` + `share_fields` 白名单双重过滤（空数组回退 `["name","role"]`）；返回 `{profile, themeToken, animConfig, dynamicConfig, cardStatus, orientation, layoutMode, layoutPreset, themeKey, surfaceConfig, layoutItems, avatarConfig, showPrefixes, backArt, ownerUserToken, shareFields}`；Redis 缓存 60s（`tou:p:card:` / `tou:p:user:` / `tou:p:profile:` 分 key，编辑/切换/更新资产时主动失效） |
| POST | `/api/p/{token}/events` | 触碰埋点 `{action}` → visitor_event（IP 频控） |
| POST | `/api/p/{token}/scheme` | 生成小程序收卡页 URL Scheme（先校验名片可访问，同 IP+token 60s 限 20 次）→ `{mock, scheme, path:"/pages/receive/index", query:"token=<token>", env_version}`；真接口经 `WechatTokenService` 获取 `stable_token`（Redis `tou:wx:access_token` 缓存提前 5 分钟过期 + 内存兜底）+ `generatescheme`（30 天有效），失败返回 502 |
| GET | `/api/config/public` | `{cardUnitPrice, freight, aiFreeQuota, videoEnabled, productionDays}`（全部读 sys_config） |
| GET | `/api/products/skus?category=` | 上架 SKU 列表（仅 `status=ENABLED`，`category` 为空返回全部上架 SKU，按 `sort`、`created_at` 升序）→ `List<ProductSku>`（`sku_id, name, category, description, spec, unit_price, chip_type, virtual_product_id, status, sort, created_at, updated_at`） |
| POST | `/api/pay/virtual/notify` | 米大师发货推送（XML 默认 / JSON，兼容大小写字段与 CDATA，`Event=xpay_goods_deliver_notify`，单号取 `OutTradeNo` / `out_trade_no` / `order_id`）：先调 `query_order` 核实已支付再幂等发货；成功返回 `<xml><ErrCode>0</ErrCode><ErrMsg>success</ErrMsg></xml>`（JSON 请求返回 `{"ErrCode":0,"ErrMsg":"success"}`），解析/核实失败返回非 0 `ErrCode` 供微信重试 |
| GET | `/c/{token}` | NFC 落地页分流：302 → `{h5_base_url}/c/{token}`（UA 细分留 TODO） |

### 管理后台（/api/admin/**，ADMIN 角色）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/admin/auth/login` | 管理员登录（匿名）→ `{token, user}` |
| GET | `/api/admin/dashboard` | 今日订单/待预检/待发货/售后中 + 近 7 日趋势 |
| GET | `/api/admin/orders` | 订单列表（状态筛选、分页） |
| GET | `/api/admin/orders/{id}` | 订单详情（含状态时间线） |
| POST | `/api/admin/orders/{id}/audit` | 审核 `{approve, reason?}`：通过→制作中，驳回→已取消 |
| POST | `/api/admin/orders/{id}/ship` | 发货回填 `{logistics_no}` |
| POST | `/api/admin/orders/{id}/cancel` | 取消订单 |
| GET | `/api/admin/prechecks` | 设计预检列表/详情 |
| POST | `/api/admin/prechecks/{id}/review` | 预检通过/驳回 |
| GET | `/api/admin/write-tasks` | 写卡任务列表 |
| POST | `/api/admin/write-tasks/{id}/complete` | 标记写入完成 |
| POST | `/api/admin/write-tasks/{id}/verify` | 录入读写校验 `{result:通过\|失败, remark?}` |
| POST | `/api/admin/write-tasks/{id}/batch` | 填写批次号（同步到卡） |
| GET | `/api/admin/aftersales` | 售后列表 |
| POST | `/api/admin/aftersales/{id}/review` | 售后审核 |
| POST | `/api/admin/aftersales/{id}/replace` | 换卡：旧卡停用 + 新卡新 token + 新写卡任务 → `{new_token}` |
| GET | `/api/admin/skus` | 全部 SKU（含下架），按 `sort`、`created_at` 升序 |
| POST | `/api/admin/skus` | 新增 SKU `{sku_id, name, category, description?, spec?, unit_price, chip_type?, virtual_product_id?, status?, sort?}`（`sku_id` 字母/数字/中划线/下划线 ≤64 位且唯一，重复 400「商品 ID 已存在」；`unit_price` 0-999999.99 且最多两位小数；`status` 默认 `ENABLED`；写 audit_log） |
| PUT | `/api/admin/skus/{skuId}` | 修改 SKU（`sku_id` 不可改，未传字段保持原值；不存在 404；写 audit_log） |
| DELETE | `/api/admin/skus/{skuId}` | 删除 SKU（不存在 404；若 `orders` 已有该 `sku` 订单则 400「该商品已有订单引用，建议改为下架」；写 audit_log） |
| GET | `/api/admin/configs` | 配置列表 |
| PUT | `/api/admin/configs/{key}` | 更新配置 `{value, remark?}`（写 audit_log + 失效缓存） |
| GET | `/api/admin/audits` | 审计日志列表 |

## 目录结构

```
server/
├── pom.xml                          # Spring Boot 3.3 / Java 17 / MyBatis-Plus / Flyway / jjwt
├── docker-compose.dev.yml           # 开发机 5432 端口冲突时的端口覆盖（不动 deploy 原文件）
├── scripts/smoke.sh                 # 端到端冒烟脚本（含多名片/资产/名片夹/微信登录与收卡 Scheme/我的模板/V7 落地页/商品 SKU 与计价/虚拟支付与双签名自测断言）
├── data/uploads/                    # 上传文件本地存储（M1；OSS 留 TODO）
└── src/main/
    ├── java/com/tou/server/
    │   ├── TouServerApplication.java
    │   ├── common/                  # 信封 R / 分页 / 异常 / public_token 生成 / JWT / Security / Redis 兜底 / JSONB 处理器 / wechat 客户端、配置与共用 WechatTokenService
    │   ├── account/                 # 用户（含会员字段）、认证（密码+微信静默登录+JWT）、信息资产、唯一主页、主题偏好
    │   ├── profile/                 # 多名片 CRUD、当前名片切换、V7 版式与字段校验（ProfileSchema）
    │   ├── holder/                  # 名片夹（saved_card 收卡快照）
    │   ├── template/                # 我的模板（card_template 用户自存名片排版模板）
    │   ├── media/                   # 上传（视频 501 槽位，ADR-006）
    │   ├── card/                    # 实体卡、写卡任务、/api/p 落地页三级解析、小程序收卡 URL Scheme、/c 分流、访客埋点
    │   ├── design/                  # 设计稿、自动预检、模板
    │   ├── order/                   # 订单、支付流水、地址、售后
    │   ├── product/                 # 商品 / SKU（product_sku：C 端上架列表 + 后台增删改）
    │   ├── pay/                     # 微信小程序虚拟支付（米大师 2.0：VirtualPayService / VirtualPayController / VirtualPaySigner / virtual_pay_order）
    │   ├── theme/                   # 主题 token（Atmospheric Glass 四主题）
    │   ├── config/                  # sys_config（ADR-005）
    │   ├── audit/                   # 审计日志
    │   └── admin/                   # 后台：登录/仪表盘/订单/预检/写卡/售后/配置/审计
    └── resources/
        ├── application.yml
        └── db/migration/            # V1 建表 / V2 种子 / V3 profile token / V4 dynamic_config / V5 email+密码 / V6-V7 动态模板 / V8 多名片+信息资产+名片夹+四主题 / V9 自存模板 / V10 微信 openid+unionid 唯一索引 / V11 商品 SKU / V12 虚拟支付与会员
```

## 关键设计

- **public_token**：128bit SecureRandom → base62 定长 22 字符（`common/PublicTokenGenerator`），唯一索引防遍历；实体卡、名片（ADR-008）与用户唯一主页（V8 `sys_user.public_token`）共用同一生成器，存量名片由 V3、存量用户由 V8 迁移回填。
- **多名片与版式（V8）**：`profile.is_active` 通过部分唯一索引 `WHERE is_active = TRUE` 保证每用户最多一张当前名片；`orientation`（portrait/landscape）、`layout_mode`（free/grid）、`layout_preset`（6 种母版）、`theme_key`（10 款动态主题）、`surface_config`（strength 0-100）、`layout_items`（x/y 0-100、size 10-40）、`avatar_config`、`show_prefixes`、`share_fields`、`back_art` 均在 `ProfileSchema` 校验。
- **Flyway V8 迁移**：新增 `sys_user.public_token` / `identity_assets`、`profile` V7 列并回填 `is_active`、新建 `saved_card`（`(owner_user_id, source_token)` 唯一）；写入 Atmospheric Glass V2.3 四主题（`glass-day`/`glass-night`/`member-day`/`member-night`），停用 `business`/`minimal-tech` 并将原偏好用户迁移到 `glass-day`。
- **Flyway V9 迁移（我的模板）**：新建 `card_template`（`user_id` 外键 + `(user_id, created_at DESC, id DESC)` 索引），字段与小程序 `CardTemplate` 一一对应（`id` 下发为字符串，`layout_items` / `surface_config` / `avatar_config` 为 JSONB，`kind` 默认 `dynamic`）；`POST /api/card-templates` 未传 `id` 新增、传本人 `id` 覆盖更新，删除仅限本人。
- **Flyway V10 迁移（微信登录）**：为 `sys_user.wechat_openid` 与 `wechat_unionid` 建部分唯一索引（`WHERE ... IS NOT NULL`），防并发登录重复建号，不影响手机号/密码/管理员账号。
- **Flyway V11 迁移（商品 / SKU）**：新建 `product_sku`（`sku_id` 主键，`category` 为 `physical_card` / `membership` / `virtual_goods`，含 `unit_price`、`chip_type`、`virtual_product_id`、`status`、`sort`），`orders.sku` 扩至 `VARCHAR(64)` 对齐 `sku_id` 长度；种子写入 3 款上架实体卡材质（`pvc-clear` / `pvc-frost` / `metal-core`，均 39.00）与 2 款下架会员（`member-monthly` / `member-yearly`，`ON CONFLICT DO NOTHING` 幂等）。
- **Flyway V12 迁移（虚拟支付与会员）**：`sys_user` 新增 `member_type`（`NULL` 非会员 / `forever` / `monthly` / `yearly`）、`member_since`、`member_expire_at`（`TIMESTAMPTZ`，`forever` 为 `NULL`，Java 侧统一用 `OffsetDateTime` 映射）；新建 `virtual_pay_order`（`out_trade_no` 主键、`user_id` 外键、`openid`、`sku_id`、`product_id`、`goods_price` 单位分、`env`、`status`：`CREATED`/`PAID`/`DELIVERED`/`CLOSED`/`REFUNDED`、`wx_order_id`、`paid_at`、`delivered_at` 及 `(user_id, created_at DESC)` 索引）；种子写入上架 `memberForever`（0.10 元，`virtual_product_id=memberForever`）。
- **Flyway V13 迁移（虚拟道具 ID 对齐）**：`product_sku.virtual_product_id` 由 `memberForever` 改为 `member`（新主体米大师后台道具 ID 为 `member`；不一致时拉起支付报 `-15010 道具未发布`）。仅改发给微信的道具 ID，发货仍按 `sku_id=memberForever` 判定。
- **虚拟支付双签名与幂等发货（米大师 2.0）**：`signData` 用 `LinkedHashMap` 固定键序序列化（不重排不美化），`pay_sig = HmacSHA256(activeAppKey, "requestVirtualPayment&" + signData)`，`signature = HmacSHA256(session_key 原始 UTF-8, signData)`，输出小写 hex（`pay/VirtualPaySigner`）；查单与发货通知按 `"/xpay/..." + 原始请求体 JSON` 计算 `pay_sig`，签名与发送共用同一字符串。发货（`deliverPaidOrder`）在 `@Transactional` 内对订单与用户行 `SELECT ... FOR UPDATE`，仅非 `DELIVERED` 订单可推进并发放会员：`memberForever` 置 `forever` 且 `member_expire_at=NULL`（用 `LambdaUpdateWrapper` 显式写 NULL），`member-monthly` / `member-yearly` 在未过期有效期上顺延 30 / 365 天（已是 `forever` 不降级）；事务提交后尽力调 `notify_provide_goods`，失败仅记 warn。匿名 `/api/pay/virtual/notify` 不信任推送报文，先经 `query_order` 核实已支付再发货。`access_token` 统一由 `common/wechat/WechatTokenService` 缓存（Redis + 内存兜底），供 Scheme 与虚拟支付共用。
- **计价**：下单金额 `amount = unitPrice × qty`（`qty` 1-9999），`total = amount + freight`（`freight` 仍读 `sys_config.freight`）。`unitPrice` 优先取 `product_sku` 中 `ENABLED` 的 `unit_price`；未传 `sku` 默认 `pvc-frost`；未命中或已下架时，仅兼容旧值 `standard` 回退 `sys_config.card_unit_price`，其余抛 400「所选商品不存在或已下架」；当时价格快照进订单（ADR-005），`GET /api/config/public` 字段保持不变。
- **写卡数据**：mock-pay 时生成 `write_payload = {uri: {h5_base_url}/c/{token}, text: 姓名|职位|公司(≤60字节)}`，NTAG213 容量内（ADR-003）。
- **状态枚举**：订单/设计/写卡/售后状态直接用中文枚举值存储（与管理后台契约一致）；实体卡 `activation_status` 用小写英文（inactive/active/lost/disabled），`/api/p` 映射为 ACTIVE/LOST/INACTIVE；商品 `status` 为 `ENABLED` / `DISABLED`。
- **命名策略**：Jackson 全局 SNAKE_CASE（后台/小程序契约）；`/api/p/{token}` 与 `/api/config/public` 用 Map 显式输出驼峰键（H5 契约）。
- **审计**：下单/支付/激活/挂失/审核/发货/写卡/换卡/配置变更/SKU 增删改（`sku.create` / `sku.update` / `sku.delete`）/虚拟支付发货（`virtual_pay.deliver`）全部写 audit_log。
- **C 端认证三通道（ADR-010）**：①短信验证码（自动注册，dev 固定 123456）；②手机号/邮箱 + 密码（`/api/auth/register` 注册即登录、`/api/auth/login-password`，BCrypt 复用管理员管线，账号不存在/密码为空/密码错误统一报「账号或密码错误」防账号探测）；③微信小程序静默登录（`/api/auth/wechat`，`WechatAuthService` + `common/wechat/WechatApiClient` JDK HttpClient 5s 超时，未配置密钥走确定性 mock，按 openid → unionid 查找或自动注册）。
- **动态展示区（dynamic_config，ADR-006 修订）**：`{mode:"canvas|video|template", video_url?, poster_url?, template_id?, decorations?:[{id,x,y,scale}]}`；校验：mode 必填枚举、video 模式必有 video_url、decorations ≤10 且 x/y∈[0,1]、scale∈[0.5,2]，非法 400。背景短视频仅局部恢复（≤15s 前端约束/≤20MB/mp4·mov·webm/本地存储），完整视频功能（转码/VOD）仍暂停。

## 遗留 TODO

- 已有手机号/密码账号绑定/解绑微信（ADR-010）：当前微信登录按 openid → unionid 查找或自动新建 C 端账号，账号合并/绑定接口后续补充。
- 微信支付退款：v3 JSAPI 支付与回调已接入（实体订单），退款（`payment_status→已退款`、售后联动退款接口）待接。
- 注册二次验证（ADR-010）：生产环境注册前需短信/邮箱验证防冒占，与短信服务商/SMTP 接入同批。
- 视频能力恢复：media 表/上传路由/sys_config 开关槽位已留，接云 VOD（ADR-006）。
- 上传改 OSS 直传 + CDN；`/c/{token}` UA 细分（微信内跳小程序 / App 唤起预留）。
- 短信服务商接入（生产环境验证码不再固定）。
