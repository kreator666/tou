# 透 TOU 后端服务（server/）

电子名片 × NFC 透卡产品的后端 API：Spring Boot 3 单体、按模块分包（account / profile / media / card / design / order / theme / config / audit / admin / common），MyBatis-Plus + PostgreSQL + Flyway + Redis（可选降级）+ JWT 双体系认证。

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

# 4. 冒烟（应用启动后另开终端）
bash scripts/smoke.sh
```

配置默认值均在 `src/main/resources/application.yml`，可用环境变量覆盖：
`SERVER_PORT` / `DB_URL` / `DB_USER` / `DB_PASSWORD` / `REDIS_HOST` / `REDIS_PORT` / `JWT_SECRET` / `JWT_TTL` / `H5_BASE_URL` / `UPLOAD_DIR`。

说明：
- Redis 连接失败不影响启动与运行：缓存/频控全部 try/catch 降级为直查数据库（`common/redis/RedisHelper`）。
- 首次启动自动执行 Flyway 迁移建表 + 种子数据（主题 2 条 / 模板 8 条 / sys_config 全键），并创建管理员账号。

## 种子账号

| 体系 | 账号 | 说明 |
|---|---|---|
| 后台管理员 | `admin` / `admin123` | BCrypt 存储，`POST /api/admin/auth/login` |
| C 端用户 | 任意手机号 + 验证码 `123456` | dev 环境固定验证码，响应中返回 `devCode` 提示 |
| C 端密码账号 | 手机号或邮箱 + 密码（8-64 位） | ADR-010 `POST /api/auth/register` 注册即登录；注册无二次验证（生产接短信/邮箱验证 TODO） |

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
| POST | `/api/auth/wechat` | 微信登录（501 占位 TODO，绑定一并接） |
| GET | `/api/users/me` | 当前用户信息 |
| PUT | `/api/users/me/theme` | 同步主题偏好 `{themeId}` |
| POST | `/api/profiles` | 创建名片（首个自动设主名片；ADR-008 创建即生成 public_token） |
| GET | `/api/profiles/mine` | 我的名片（含 public_token；无则 data=null） |
| PUT | `/api/profiles/{id}` | 编辑名片（visibility 字段级 JSON；dynamic_config 动态展示区，见下） |
| GET | `/api/themes` | 启用主题列表 |
| GET | `/api/templates?category=` | 模板列表（分类筛选） |
| POST | `/api/media/uploads` | 上传（multipart）；图片存 `data/uploads/` 返回 URL；视频（ADR-006 修订）：`video_enabled=true` 时允许动态区背景短视频（mp4/mov/webm、≤20MB），否则 501 |
| POST | `/api/designs` | 保存设计稿 artwork JSON |
| POST | `/api/designs/precheck` | 自动预检（最小字号/安全区越界/图层缺失/二维码）→ `[{level,item,message}]` |
| POST | `/api/orders` | 下单（服务端按 sys_config 计价 + 设计快照冻结，ADR-005） |
| GET | `/api/orders?page=&size=` | 当前用户订单分页 |
| GET | `/api/orders/{id}` | 订单详情 |
| POST | `/api/orders/{id}/mock-pay` | dev 模拟支付：→ 已支付/待审核，生成 payment_record + physical_card（新 public_token，ADR-008 自动绑定默认名片并置 active）+ card_write_task（ADR-003） |
| POST | `/api/orders/{id}/aftersale` | 申请售后 `{type, reason}` |
| GET | `/api/cards/mine` | 我的卡片 |
| GET | `/api/cards/lookup?card_no=` | 卡背编号查卡（激活前定位） |
| POST | `/api/cards/{id}/activate` | 激活绑定（ADR-008 幂等：已 active 直接成功；inactive 且属当前用户则绑定激活） |
| POST | `/api/cards/{id}/disable` | 挂失（写 audit_log） |
| POST | `/api/pay/wechat/notify` | 微信支付回调（501 占位 TODO） |

### 访客（匿名）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/p/{token}` | 名片公开数据 `{profile:{displayName,title,company,bio,avatar,contacts}, themeToken, animConfig, dynamicConfig, cardStatus}`；ADR-008 双解析：先查卡 token（按卡状态 ACTIVE/LOST/INACTIVE），未命中查 profile token（按 ACTIVE 语义）；private 字段不下发；dynamicConfig 无配置为 null；Redis 缓存 60s（卡/名片分 key） |
| POST | `/api/p/{token}/events` | 触碰埋点 `{action}` → visitor_event（IP 频控） |
| GET | `/api/config/public` | `{cardUnitPrice, freight, aiFreeQuota, videoEnabled, productionDays}`（全部读 sys_config） |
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
| GET | `/api/admin/configs` | 配置列表 |
| PUT | `/api/admin/configs/{key}` | 更新配置 `{value, remark?}`（写 audit_log + 失效缓存） |
| GET | `/api/admin/audits` | 审计日志列表 |

## 目录结构

```
server/
├── pom.xml                          # Spring Boot 3.3 / Java 17 / MyBatis-Plus / Flyway / jjwt
├── docker-compose.dev.yml           # 开发机 5432 端口冲突时的端口覆盖（不动 deploy 原文件）
├── scripts/smoke.sh                 # 端到端冒烟脚本（42 项断言）
├── data/uploads/                    # 上传文件本地存储（M1；OSS 留 TODO）
└── src/main/
    ├── java/com/tou/server/
    │   ├── TouServerApplication.java
    │   ├── common/                  # 信封 R / 分页 / 异常 / public_token 生成 / JWT / Security / Redis 兜底 / JSONB 处理器
    │   ├── account/                 # 用户、认证（短信+JWT）、管理员种子、主题偏好
    │   ├── profile/                 # 名片（字段级可见性）
    │   ├── media/                   # 上传（视频 501 槽位，ADR-006）
    │   ├── card/                    # 实体卡、写卡任务、/api/p 落地页数据、/c 分流、访客埋点
    │   ├── design/                  # 设计稿、自动预检、模板
    │   ├── order/                   # 订单、支付流水、地址、售后
    │   ├── theme/                   # 主题 token
    │   ├── config/                  # sys_config（ADR-005）
    │   ├── audit/                   # 审计日志
    │   └── admin/                   # 后台：登录/仪表盘/订单/预检/写卡/售后/配置/审计
    └── resources/
        ├── application.yml
        └── db/migration/            # V1 建表 / V2 种子 / V3 profile 公开 token（ADR-008）/ V4 dynamic_config + video_enabled=true（ADR-006 修订）/ V5 sys_user.email + 密码复用（ADR-010）
```

## 关键设计

- **public_token**：128bit SecureRandom → base62 定长 22 字符（`common/PublicTokenGenerator`），唯一索引防遍历；实体卡与名片（ADR-008）共用同一生成器，存量名片由 V3 迁移回填。
- **计价**：下单金额 = `sys_config.card_unit_price` × qty + `freight`，当时价格快照进订单（ADR-005）。
- **写卡数据**：mock-pay 时生成 `write_payload = {uri: {h5_base_url}/c/{token}, text: 姓名|职位|公司(≤60字节)}`，NTAG213 容量内（ADR-003）。
- **状态枚举**：订单/设计/写卡/售后状态直接用中文枚举值存储（与管理后台契约一致）；实体卡 `activation_status` 用小写英文（inactive/active/lost/disabled），`/api/p` 映射为 ACTIVE/LOST/INACTIVE。
- **命名策略**：Jackson 全局 SNAKE_CASE（后台/小程序契约）；`/api/p/{token}` 与 `/api/config/public` 用 Map 显式输出驼峰键（H5 契约）。
- **审计**：下单/支付/激活/挂失/审核/发货/写卡/换卡/配置变更全部写 audit_log。
- **C 端认证三通道（ADR-010）**：①短信验证码（自动注册，dev 固定 123456）；②手机号/邮箱 + 密码（`/api/auth/register` 注册即登录、`/api/auth/login-password`，BCrypt 复用管理员管线，账号不存在/密码为空/密码错误统一报「账号或密码错误」防账号探测）；③微信登录（TODO）。`wechat_openid`/`wechat_unionid` 槽位已在 V1 预留，小程序上线后加绑定/解绑接口。
- **动态展示区（dynamic_config，ADR-006 修订）**：`{mode:"canvas|video|template", video_url?, poster_url?, template_id?, decorations?:[{id,x,y,scale}]}`；校验：mode 必填枚举、video 模式必有 video_url、decorations ≤10 且 x/y∈[0,1]、scale∈[0.5,2]，非法 400。背景短视频仅局部恢复（≤15s 前端约束/≤20MB/mp4·mov·webm/本地存储），完整视频功能（转码/VOD）仍暂停。

## 遗留 TODO

- 微信登录（`/api/auth/wechat` 501 占位）与微信支付（`/api/pay/wechat/notify` 501 占位）：接 wx-java SDK；已有账号绑定/解绑微信（openid 槽位已留，ADR-010）一并实现。
- 注册二次验证（ADR-010）：生产环境注册前需短信/邮箱验证防冒占，与短信服务商/SMTP 接入同批。
- 视频能力恢复：media 表/上传路由/sys_config 开关槽位已留，接云 VOD（ADR-006）。
- 上传改 OSS 直传 + CDN；`/c/{token}` UA 细分（微信内跳小程序 / App 唤起预留）。
- 短信服务商接入（生产环境验证码不再固定）。
