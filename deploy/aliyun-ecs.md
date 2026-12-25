# 透 TOU 阿里云 ECS 部署记录

> 部署日期：2026-12-01。连接方式沿用 cd-agent 的运维通道（见 `D:\agent\cd-agent\docs\output\aliyun-ecs-ops-access.md`）。

## 服务器与访问

| 项目 | 值 |
|---|---|
| 公网 IP | `47.86.55.179`（cn-hongkong，Alibaba Cloud Linux 4，2C/3.5G） |
| SSH | `ssh claw`（`~/.ssh/claw_deploy` 免密密钥，root） |
| 备用通道 | `workbench exec -r cn-hongkong -i i-j6cefwm4czuvg3uklqpk -c "<cmd>"` |
| 安全组 | ~~仅放行 22/80/443~~ 2026-12-18 实测 **8000 也在对外放行**（cd-agent 直连入口，即本次入侵根因，待控制台关闭；4111 建议一并核对） |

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

### 2026-12-18 安全事件处置记录（入侵溯源）
- **时间线**：11-13 起攻击者经 cd-agent 公网 eval 接口（任意写文件）探测；11-17 07:59 植入 `/root/.kwork`（Go 版 Cobalt Strike 载荷，sha256 `21fc4cc8889ddb2f1d82886d899d1a566b1f075c37a243b689e2e1716303d56d`），双持久化（`kworker-crypto.service` + root crontab 每 10 分钟保活），同时写入 SSH 公钥 `cs-pentest-f9d80bb1`（来源 IP `154.36.161.239`）；12-01 14:47 二次回访，导出进程 env（OPENAI/MOONSHOT/DASHSCOPE/WJ/LANGSMITH/ANYWAY 商户密钥、`ADMIN_PASSWORD`）、bash 历史、Redis 数据、git 配置，**90 个转储文件放在 web 根目录公开可下载**
- **当日处置**：停用并删除全部持久化、清除木马进程、移除攻击者公钥、撤下 web 根全部泄露/探测文件；所有证据隔离于 `/root/incident-20261117/`（样本 chmod 000 留证）
- **根因修复（2026-12-18 完成，cd-agent `dd43cde`）**：`/skills/install`、`/skills/{name}` 卸载、`/skills/reload` 改为 `require_admin`（skill.py 会被服务端 import 执行）；eval 动态加载 skill_name 防路径穿越；JWT 引入 `.env` 的 `SECRET_KEY`（原为硬编码公开值，可伪造管理员 token）；uvicorn 收回 `127.0.0.1:8000` 并改 systemd `cd-agent.service` 托管（勿再用 nohup/0.0.0.0/--reload）；删除攻击者注册的 13 个账号；tou 的 `tou-server.service` 增加 `SERVER_ADDRESS=127.0.0.1`（8080 不再对外监听）并 chmod 600；已删除攻击者的 13 个注册账号（备份于 incident 目录）
- **服务器侧密钥已轮换（2026-12-18）**：cd-agent `ADMIN_PASSWORD` + 新增 `SECRET_KEY`（旧 JWT 全失效）、tou PG 密码 / `JWT_SECRET` / 管理后台 admin 密码（均存 `/root/incident-20261117/rotated-secrets.txt`，root 600）；系统已打安全补丁并重启（内核 6.6.102-9.2，198 天来首次重启，全服务自愈）
- **仍需人工处理（P0）**：① 云端密钥只能在平台侧轮换——`OPENAI_API_KEY` / `MOONSHOT_API_KEY` / `DASHSCOPE_API_KEY` / `WJ_API_KEY` / `LANGSMITH_API_KEY` / `ANYWAY_MERCHANT_API_KEY` / `ANYWAY_WEBHOOK_SIGNING_KEY`（均已泄露）、微信小程序 AppSecret（公众平台重置后更新 `/opt/tou/server/tou-server.env`）、acme.sh 账户密钥与 comedyclaw.cn 证书私钥（攻击者已枚举）；② 阿里云控制台删除安全组 8000 入方向规则（本机 workbench AK 已禁用无法程序化操作；主机层已不受影响）；③ 评估更换系统盘重装（root 载荷曾运行 35 天，虽全盘排查未见其他持久化，重装最稳妥）

### 2026-12-20 小程序 AppID 重新申请（响应密钥泄露）

- 旧小程序 `wx607bd40a0986883b` 的 AppSecret 已在入侵事件中泄露，放弃重置，直接重新申请新小程序 `wxc4d876e78ce933c9`（替代 12-18 P0① 的「重置 AppSecret」方案）。本仓库已同步：`miniprogram/project.config.json` 与本地 `server/application-local.yml` 换用新 AppID/Secret（`env-version` 保持 develop，发版后改 release）；上传密钥 `private.wxc4d876e78ce933c9.key` 放在 `miniprogram/` 根（`.gitignore` 已忽略 `*.key`），供 miniprogram-ci 免登录上传。
- **ECS 已同步（2026-12-20 16:37）**：`/opt/tou/server/tou-server.env` 更新 `WECHAT_MINIAPP_APPID` / `WECHAT_MINIAPP_SECRET`（备份 `tou-server.env.bak.20261220-appid`；`WECHAT_VIRTUAL_*` 四项注释置空——旧主体密钥既失效也已泄露，不留存）并 `systemctl restart tou-server`（10.2s 启动完成，重启后无 ERROR）。验证：ECS 直连微信 `jscode2session`（假 code）返回 `errcode=40029 invalid code`，即新 AppID/Secret 已被微信接受（密钥错应返回 40001/40125）；公网 `POST /api/auth/wechat` 返回 400 通用文案，应用日志确认运行中服务已用新凭证调微信。
- **注意**：openid 与 AppID 绑定，旧用户在新小程序下 openid 会变，库内既有 `wechat_openid` 关联不再命中；米大师虚拟支付 `offer-id`/AppKey 属旧主体，需在新小程序下重新开通后更新本地 yml 与 ECS 的 `WECHAT_VIRTUAL_*`（两侧均已注释置空）；公众平台还需为新 AppID 重新配置 request 合法域名（`https://comedyclaw.cn`）与（非个人主体时）Scheme 权限。

### 2026-12-21 小程序企业主体与发版推进

- 公众平台已为新 AppID 配置 request 合法域名（`https://comedyclaw.cn`）；新小程序主体为**企业**（非个人）。
- ECS `WECHAT_MINIAPP_ENV` 与本地 `application-local.yml` 已由 `develop` 切回 `release` 并重启（服务 active，`/api/config/public` code:0）。
- Scheme 权限验证：`generatescheme` 不再报 85407（个人主体无权限），企业主体权限已通过；当前报 `85079 miniprogram has no online release`——**线上版本尚未生效**。公众平台「版本管理」出现线上版本后 `/api/p/{token}/scheme` 即可直接返回 openlink，无需再改配置；体验成员 interim 测试可把 env 临时改 `trial`。
- 企业主体意味着可开微信支付商户号 + 标准版交易组件售卖实体名片；米大师虚拟支付密钥仍属旧主体，会员售卖恢复需在新主体下重新申请。

### 2026-12-21 提审与合规配置（浏览器代办）

- **版本 1.0.0 已提交审核**（14:07:48，预计 1-7 天）；备案（平台审核中）不阻塞提审，但**发布前必须备案通过**。
- **用户隐私保护指引已如实更新并生效**：手机号/邮箱（注册登录）、地址（收货）、订单信息、发布内容（名片）、选中的照片或视频（相册上传）、摄像头（拍摄上传）；联系方式 contact@comedyclaw.cn（占位，可换真实客服邮箱）。
- **审核测试账号已在生产库创建**：`19900000001` / `Tou123456`（BCrypt，已验证密码登录 code:0），同时提审说明中注明微信一键登录路径。
- 提审信息：需登录使用；订单中心 path `pages/orders/index`；版本描述见提审页。

### 2026-12-25 分享 URL Link（微信内直接唤起小程序）上线

- 服务端新增 `GET /api/users/me/homepage/urllink`（登录）→ 调微信 `wxa/generate_urllink` 生成 `https://wxaurl.cn/` 链接，path 指向收卡页 `/pages/receive/index?token={public_token}`；按 public_token 缓存 29 天（Redis `tou:urllink:u:{token}`，TTL 28 天），无权限（48001/85407/85099）返回空链接标记由前端回退 H5 主页地址。
- 小程序分享页（profile-share）复制/二维码优先使用 URL Link；C 端 H5（`/tou-app/`）同步重新构建部署（资源路径校验无 MSYS 污染、无 `process.env` 残留）。
- **微信参数坑**：`generate_urllink` 的 `expire_type` 枚举与直觉相反——`0`=失效时间戳（配 `expire_time`，最长 30 天）、`1`=失效间隔**天数**（配 `expire_interval`，单位是天不是秒）；误用会被 85401「time limit between 1min and 30days」拒绝。
- **当前阻塞**：1.0.0 尚未发布（审核中），微信返回 85079「miniprogram has no online release」——**URL Link 只能等线上版本生效后可用**，届时无需改代码自动恢复；期间分享页自动回退 H5 唯一主页链接（H5 内「保存到微信」的 Scheme 链路不受影响，Scheme 仅需企业主体权限已通）。
- **明文 Scheme 同被阻塞**：MP 平台「账号设置 → 基本设置 → 隐私与安全 → 明文scheme拉起此小程序」的 path 白名单校验**要求路径已存在于正式版**（否则报「小程序path格式不对」），1.0.0 发布后需回填 `pages/receive/index`（最多 200 个 path，`;` 分隔）。配置后印刷品/NFC 可用永久链接 `weixin://dl/business/?appid=wxc4d876e78ce933c9&path=pages/receive/index&query=token=XXX` 拉起小程序。
- jar 备份 `tou-server.jar.bak.20261225-urllink`；ECS 重启后 `/api/config/public` code:0，审核账号 E2E 登录 + 新端点路由正常（502 为微信侧 85079 预期返回）。

### 2026-12-23 米大师虚拟支付在新主体恢复

- 新主体虚拟支付开通：虚拟ID `1450780707`，沙箱/现网 AppKey 已配入 ECS `tou-server.env`（`WECHAT_VIRTUAL_*` 四项，env=0 现网）与本地 `application-local.yml`；重启后 `POST /api/pay/virtual/prepare` 路由 401 守卫正常。旧主体（1450772581）密钥已废弃不再留存。
- 会员售卖链路（小程序「我的→会员」0.10 元终生会员）随小程序新包发版后恢复可用；真机首购即完成现网联调验证（prepare 本地 HMAC 签名 → wx.requestVirtualPayment → 发货回调 notify/query）。

### 2026-12-21 微信支付商户接入与支付链路（浏览器代办）

- **商户号 1012554838**（普通商户，北京图灵智约科技有限公司，与小程序主体一致）已关联 AppID 并授权；MP 侧「微信支付→商户号管理」确认。
- **API 安全三项已配**：APIv3 密钥（2026-12-21 设置）、商户 API 证书（序列号 `2732275AB263F5366009224185A2F72718AA6464`，有效期至 2031-12-20，经 WXCertUtil 工具申请，私钥仅存本地/服务器文件）、**微信支付公钥**（`PUB_KEY_ID_0111213788742026122100292168002203`，新商户无 RSA 平台证书，必须公钥模式）。
- **密钥部署**：`/opt/tou/server/wxpay/`（`apiclient_key.pem` 600 / `apiclient_cert.pem` 644 / `wxp_pub_key.pem` 644）；`tou-server.env` 增加 `WECHAT_PAY_*` 七项（mchid/apiv3-key/cert-serial-no/private-key-path/notify-url/public-key-id/public-key-path，备份 `tou-server.env.bak.20261221-wxpay`）。
- **代码已上线**（`feat` 提交见 GitHub）：wechatpay-java 0.2.17，公钥模式 `RSAPublicKeyConfig`；`POST /api/orders/{id}/pay/wechat` 下单、`POST /api/pay/wechat/notify` 回调验签解密+幂等；初始化失败不再拖垮启动（未就绪返回 503 明确文案）。启动日志确认「微信支付初始化完成（公钥模式）」。
- **注意**：微信商户平台 PC 会话极短（闲置即过期），操作前需超管微信扫码；证书工具 WXCertUtil 需管理员运行（UIPI 会拦截非提权输入）。
- **待办**：小程序端真实支付需重新上传 weapp 包并发版后生效；交易组件（实物订单同步）随卖货到量后开通；退款链路待接。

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
