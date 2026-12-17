# 透 TOU 阿里云 ECS 部署记录

> 部署日期：2026-12-01。连接方式沿用 cd-agent 的运维通道（见 `D:\agent\cd-agent\docs\output\aliyun-ecs-ops-access.md`）。

## 服务器与访问

| 项目 | 值 |
|---|---|
| 公网 IP | `47.86.55.179`（cn-hongkong，Alibaba Cloud Linux 4，2C/3.5G） |
| SSH | `ssh claw`（`~/.ssh/claw_deploy` 免密密钥，root） |
| 备用通道 | `workbench exec -r cn-hongkong -i i-j6cefwm4czuvg3uklqpk -c "<cmd>"` |
| 安全组 | 仅放行 22/80/443（**未新开端口**，全部走 443 路径分流） |

## 访问入口（生产/演示环境）

| 端 | URL |
|---|---|
| H5 落地页 | `https://comedyclaw.cn/tou/`（名片页 `/tou/c/{token}`） |
| 管理后台 | `https://comedyclaw.cn/tou-admin/`（账号 `admin`，生产密码已于 2026-12-15 修改，初始密码由 `ADMIN_INITIAL_PASSWORD` 控制） |
| C 端 H5 | `https://comedyclaw.cn/tou-app/`（登录页 `#/pages/login/index`） |
| 后端 API | `https://comedyclaw.cn/api/**`（NFC 分流 `/c/{token}` → 302 到 `/tou/c/{token}`） |

## 架构决策

- **为什么路径分流而不是端口/子域名**：安全组只放行 80/443 且无法程序化修改（服务器上 aliyun CLI 凭据无效）；`freetoken.xin`/`comedyclaw.cn` 均无泛解析。故复用 comedyclaw.cn 的 443 默认站点，新增 `^~` location 块（见 `deploy/nginx-tou-snippet.conf`，已注入 `/etc/nginx/conf.d/frontend.conf`，原文件备份为 `frontend.conf.bak.tou.*`）。
- **与现有站点隔离**：cd-agent 后端（uvicorn 8000）无 `/api`、`/uploads`、`/c` 前缀路由，无冲突；tinyworld（agent.freetoken.xin）独立 server 块不受影响。
- **数据库**：PG 15.19 原生安装（非 Docker），库 `tou` / 用户 `tou`（密码在 systemd 单元里）；pg_hba 已从 ident 改为 scram-sha-256。
- **Redis**：复用服务器已有实例（127.0.0.1:6379，无密码），tou 键均有 `tou:` 前缀。
- **JDK**：Corretto 21 解压于 `/opt/tou/jdk21`（仓库只有 JDK 8/11，Spring Boot 3 需要 17+）。

## 服务器布局

```
/opt/tou/
├── jdk21/                  # Corretto 21
├── server/
│   ├── tou-server.jar      # 后端（systemd: tou-server.service）
│   ├── tou-server.env      # 微信小程序密钥（chmod 600，EnvironmentFile 挂载，不入仓）
│   ├── scripts/smoke.sh    # 冒烟脚本（支持传 base_url）
│   └── data/uploads/       # 上传文件（WorkingDirectory 相对路径）
└── web/
    ├── h5/                 # 落地页（vite base=/tou/，支持 /tou/u/{token} 与 /tou/c/{token}）
    ├── admin/              # 管理后台（vite base=/tou-admin/）
    └── app/                # C 端 H5（Taro publicPath=/tou-app/）
```

- 服务管理：`systemctl status|restart tou-server`，日志 `/var/log/tou-server.log`
- 环境变量：DB 密码、`JWT_SECRET`、`H5_BASE_URL` 在 `/etc/systemd/system/tou-server.service`；微信小程序 `WECHAT_MINIAPP_APPID` / `WECHAT_MINIAPP_SECRET` / `WECHAT_MINIAPP_ENV` 以及生产安全开关 `SPRING_PROFILES_ACTIVE=prod`、`AUTH_PASSWORD_REGISTER_ENABLED=false`（关闭免验证密码注册）在 `/opt/tou/server/tou-server.env`（通过 `EnvironmentFile=-/opt/tou/server/tou-server.env` 加载）。模拟登录（123456 验证码 / Mock 微信 openid）已从代码中彻底移除。
- `sys_config.h5_base_url` 已改为 `https://comedyclaw.cn/tou`（库内值优先于环境变量），用户唯一主页为 `{h5_base_url}/u/{user_token}`
- **HTTPS 证书续期（2026-12-14 修复）**：`comedyclaw.cn` 由 `acme.sh`（ECC，webroot `/var/www/frontend`）签发至 `/etc/nginx/ssl/comedyclaw.{crt,key}`。原 crontab 仅有 `certbot renew` 导致证书 2026-12-07 过期，已续期至 2027-03-14 并补充定时任务：`17 3 * * * /root/.acme.sh/acme.sh --cron --home /root/.acme.sh > /dev/null`。
- C 端「分享名片」短链由前端 `SHORT_LINK_BASE` 拼接（`miniprogram/src/config/index.ts`）：生产构建默认 `https://comedyclaw.cn/tou/c`，本地 dev 默认 `http://localhost:5173/c`，可用 `TARO_APP_SHARE_BASE` 覆盖；自有短域名 `t.*` 上线后统一切换

## 发布流程（Windows 本机 → ECS）

**⚠️ Git Bash 构建必须用 cmd 包装**：MSYS 会把 `--base=/tou/` 和环境变量里的 `/tou-app/` 篡改成 `C:/Program Files/Git/...`，导致产物资源路径全错（白屏）。`MSYS_NO_PATHCONV=1` 又会让 pnpm 自身崩掉，唯一可靠姿势是 cmd 包装：

```bash
# 1. 构建（在仓库根目录的 Git Bash 里；先停掉本地 8080 后端避免 Windows jar 文件锁）
cd server && mvn -q -DskipTests package && cd ..
cd h5 && cmd //c "pnpm build --base=/tou/" && cd ..
cd admin && cmd //c "set VITE_USE_MOCK=false&& pnpm build --base=/tou-admin/" && cd ..
cd miniprogram && cmd //c "set TARO_APP_MOCK=false&& set TARO_PUBLIC_PATH=/tou-app/&& pnpm build:h5" && cd ..
# 微信小程序真机/线上包（指向线上 API；勿用 dev:weapp 未压缩产物点预览，会超 2MB 报 80051）
cd miniprogram && TARO_APP_MOCK=false TARO_APP_API_BASE=https://comedyclaw.cn/api pnpm build:weapp && cd ..
# 验证：三个 index.html 的 src 应以 /tou/ /tou-admin/ /tou-app/ 开头（不能含 Program Files）

# 2. 备份并上传
ssh claw 'cp /opt/tou/server/tou-server.jar /opt/tou/server/tou-server.jar.bak.$(date +%Y%m%d)'
scp server/target/tou-server.jar claw:/opt/tou/server/
scp server/scripts/smoke.sh claw:/opt/tou/server/scripts/
tar -czf - -C h5/dist . | ssh claw 'rm -rf /opt/tou/web/h5/* && tar -xzf - -C /opt/tou/web/h5'
tar -czf - -C admin/dist . | ssh claw 'rm -rf /opt/tou/web/admin/* && tar -xzf - -C /opt/tou/web/admin'
tar -czf - -C miniprogram/dist-h5 . | ssh claw 'rm -rf /opt/tou/web/app/* && tar -xzf - -C /opt/tou/web/app'

# 3. 重启后端（前端静态文件即时生效，无需重启）
ssh claw 'systemctl restart tou-server'

# 4. 验证
# 注意：线上已配置真实微信凭证，smoke.sh 的 mock 微信登录断言需用临时 mock 实例跑（如 SERVER_PORT=8081 WECHAT_MINIAPP_MOCK=true），期望 PASS=113 FAIL=0
curl -s https://comedyclaw.cn/api/config/public                                # 期望 code:0
```

### 2026-12-14 碰头 V7 上线记录
- 后端升级至 V8~V10（多名片与用户唯一 `public_token`、`saved_card`、`card_template`、微信 openid/unionid 唯一索引、Atmospheric Glass 四主题种子）；`tou-server.env` 配置真实小程序 `wx607bd40a0986883b`（2026-12-15 更新）。
- 前端 `h5/` 收敛为纯匿名落地页（新增 `/tou/u/{token}` 唯一主页、Canvas 2D 十款动态背景、调 `/api/p/{token}/scheme` 引导小程序收卡）；`miniprogram` 新增名片夹、动态编辑器、打印网格工坊与会员 UI；个人主体小程序无 Scheme 权限时返回 `no_scheme_permission:true` 优雅降级。
- 生产库（PostgreSQL 15.19 + Redis）全量冒烟 **PASS=108 FAIL=0**（移除模拟登录后）；同步修复 `comedyclaw.cn` 过期 SSL 证书并补齐 `acme.sh` 自动续期 crontab。
- 修复小程序原生 `<input>` 默认高度被 padding 挤压成半高的问题（全局及编辑器/登录/数量输入框统一显式 `height` 与 `line-height`）；彻底移除 `123456` 模拟验证码与 Mock 微信登录，前端 `MOCK_ENABLED` 默认改为 `false`。
- 真机上线前需在微信公众平台「开发管理 → 服务器域名」将 `https://comedyclaw.cn` 加入 `request` 合法域名。

### 2026-12-17 会员订单管理上线记录
- 后端新增 `GET /api/admin/virtual-orders`（本地 `virtual_pay_order` 全量分页/状态与单号筛选，openid 脱敏）与 `POST /api/admin/virtual-orders/{outTradeNo}/sync`（调微信 query_order 核实，已支付未发货幂等补发货）；微信虚拟支付仅有按单号查单接口、无全量拉单 API，列表以本地表为事实源
- 管理后台新增「会员订单」页（侧栏/登录页/页面标题同步改为「碰头管理后台」）；本版 admin 产物 `index-_AEzHYFh.js`
- `query_order` 非 0 报错带出微信 errcode/errmsg；errcode 268490002（数据不存在）单独映射为「微信侧无此订单（支付未实际发起）」——待支付单同步时若用户未实际走到微信支付侧即为此提示，管理员可据此判断 abandons
- 线上验证（2026-12-17 15:50）：`/api/config/public` code:0；admin 登录 + 列表 + 已发货单同步（跳微信直接返回会员视图）+ 待支付单同步（微信侧无单，返回明确文案）均符合预期；jar 备份 `tou-server.jar.bak.20261217-memberorders`
- 线上已出现首笔真实虚拟支付：VP20261216170614063222（memberForever，DELIVERED，含微信单号）
- 小程序虚拟支付错误码表对齐官方（-15001～-15021，含 -15014 道具发布生效中）；weapp 包需在微信开发者工具重新上传发版后对用户生效

**Taro 环境变量注入（白屏教训，2026-12-01）**：`TARO_APP_*` 变量由 `miniprogram/config/index.ts` 的 `defineConstants` 无条件注入（未设置=空串，走 `src/config` 默认值分支）。新增 `process.env.TARO_APP_XXX` 引用时必须同步加进 defineConstants——未设置的变量会以字面量残留在产物里，浏览器运行时 `process is not defined`，**整个应用白屏**。构建后可用 `grep -o "process\.env\.[A-Z_a-z]*" dist-h5/js/*.js` 检查残留（应为空）。

**Taro H5 入口 query 参数**：hash 路由启动时会把入口 URL 的 query（如 `#/pages/login/index?mode=register`）从地址栏规范化掉，`src/index.html` 已在 Taro 启动前把原始 hash 暂存到 `window.__TOU_ENTRY_HASH__`，页面读取入口参数需带这个兜底（参考 `pages/login/index.tsx`）。

## 首次部署已执行的一次性步骤（重装参考）

1. `dnf install -y postgresql-server && postgresql-setup --initdb && systemctl enable --now postgresql`
2. `sed -i -E '/^host/ s/(ident|md5)/scram-sha-256/g' /var/lib/pgsql/data/pg_hba.conf && systemctl reload postgresql`
3. 建库：`CREATE USER tou WITH PASSWORD '...'; CREATE DATABASE tou OWNER tou;`（密码重置用 `SET password_encryption='scram-sha-256'; ALTER ROLE ...`）
4. Corretto 21 解压到 `/opt/tou/jdk21`
5. 写 systemd 单元（见服务器 `/etc/systemd/system/tou-server.service`）→ `systemctl enable --now tou-server`（Flyway 自动建表+种子）
6. `UPDATE sys_config SET value='https://comedyclaw.cn/tou' WHERE key='h5_base_url';`
7. nginx 注入 `deploy/nginx-tou-snippet.conf` 到 frontend.conf 的 `location /` 之前 → `nginx -t && systemctl reload nginx`

## 遗留事项

- 前端静态资源目前 `no-cache`（staging 简化），上量后可对 hash 资源加 7d 缓存
- 若后续在控制台放行端口或加 DNS 子域名，可迁移到独立端口/域名方案（架构文档规划的 `api.*`/`t.*`/`admin.*`）
- 服务器 3.5G 内存已用 2G，后端限 `-Xmx512m`；如多个项目继续加服务需关注内存
