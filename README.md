# 透 TOU — 电子名片 × NFC 透卡

> 碰一下，不只是交换联系方式，而是认识一个人。

依据《透TOU_电子名片与NFC透卡_PRD_v1.0》实现的 MVP。设计与计划见 `docs/`：

- [docs/decisions.md](docs/decisions.md) — 技术决策记录（ADR-001~007）
- [docs/architecture-v1.md](docs/architecture-v1.md) — 架构设计
- [docs/dev-plan.md](docs/dev-plan.md) — 开发计划
- 文档 HTML 版：`python tools/build_docs_html.py` 生成到 `docs/html/`

## 仓库结构

| 目录 | 说明 | 技术栈 |
|---|---|---|
| `server/` | 后端 API 服务 | Spring Boot 3 / Java 17 / MyBatis-Plus / PostgreSQL / Redis / Flyway |
| `miniprogram/` | 用户端（名片、透卡工坊、订单、我的） | Taro + React |
| `h5/` | 访客落地页 `/c/{token}` | React + Vite |
| `admin/` | 管理后台（订单/预检/写卡任务/配置） | React + Vite + Ant Design |
| `android/` | 安卓原生 App | Kotlin + Jetpack Compose |
| `deploy/` | docker-compose（postgres/redis/nginx） | Docker |
| `docs/` | PRD 衍生设计文档 | Markdown |
| `tools/` | 工具脚本 | Python |

## 快速开始

```bash
# 1. 启动依赖（PostgreSQL + Redis）
docker compose -f deploy/docker-compose.yml up -d

# 1b. 若本机 5432 被其他 PostgreSQL 占用：叠加 server/docker-compose.dev.yml
#     （DB 映射到 55432，不改 deploy 原文件）
docker compose -f deploy/docker-compose.yml -f server/docker-compose.dev.yml up -d

# 2. 后端（默认端口 8080；JDK17/Maven 不在 PATH 时见 server/README.md）
cd server && mvn -q -DskipTests package
java -jar target/tou-server.jar
#    使用 55432 端口映射时：
DB_URL="jdbc:postgresql://localhost:55432/tou" java -jar target/tou-server.jar
#    冒烟验证（应用启动后）：bash scripts/smoke.sh（42 项断言）

# 3. H5 落地页（默认端口 5173，与后端 h5_base_url 种子配置一致）
cd h5 && pnpm install && pnpm dev

# 4. 管理后台（默认端口 5174，管理员 admin / admin123）
cd admin && pnpm install && pnpm dev

# 5. 小程序（微信开发者工具导入 miniprogram/dist）
cd miniprogram && pnpm install && pnpm dev:weapp

# 6. Android 原生 App（需 JDK 17+、Android SDK 34；默认后端地址 10.0.2.2:8080 供模拟器）
cd android && ./gradlew :app:assembleDebug
```

### mock / 真接口切换

四端默认均可脱离后端演示，联调时切真接口：

| 端 | mock | 真接口 |
|---|---|---|
| `h5/` | `VITE_USE_MOCK=true pnpm dev` | 缺省即真接口（vite 代理 /api→8080） |
| `admin/` | 缺省即 mock | `VITE_USE_MOCK=false pnpm dev` |
| `miniprogram/` | 缺省即 mock（`src/mock/`） | `TARO_APP_MOCK=false pnpm dev:weapp`（`TARO_APP_API_BASE` 可改后端地址，默认 `http://localhost:8080/api`） |
| `server/` | — | C 端手机验证码 `123456`（dev 固定）或手机号/邮箱+密码注册登录（ADR-010） |

契约要点：统一信封 `{code,message,data}`；分页 `{list,total,page,size}`；
除 `/api/p/{token}` 与 `/api/config/public` 为驼峰 Map 外，全局 Jackson SNAKE_CASE；
订单/设计/写卡/售后状态为中文字符串枚举（详见 server/README.md 接口清单）。

## MVP 闭环

建名片 → 分享短链/二维码 → 访客 H5（Canvas 二维动画名片）→ 透卡模板设计 →
下单（模拟支付）→ 后台预检/写卡任务/发货 → 收卡激活 → 碰卡访问。

视频功能本期暂停（ADR-006，槽位已留）；名片动画为 Canvas 程序化二维动画（ADR-007）。

## 部署

已部署到阿里云 ECS（47.86.55.179，与 comedyclaw.cn 共用 443 路径分流）：

- 落地页 `https://comedyclaw.cn/tou/` · 管理后台 `/tou-admin/` · C 端 H5 `/tou-app/` · API `/api/`
- 架构、发布流程（含 Windows Git Bash 构建注意事项）、服务器布局详见 [deploy/aliyun-ecs.md](deploy/aliyun-ecs.md)
