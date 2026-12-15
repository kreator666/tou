# 透 TOU 管理后台（admin/）

运营 / 生产人员使用的 Web 管理后台：设计预检、NFC 写卡任务管理、订单履约、售后、商品 SKU、系统配置与审计。技术栈：React 18 + TypeScript + Vite + Ant Design 5 + zustand + react-router v6 + axios。

## 启动方式

```bash
cd admin
pnpm install
pnpm dev        # 开发（默认端口 5174）
pnpm build      # 类型检查 + 生产构建（输出 dist/）
pnpm preview    # 预览生产构建
```

## Mock 开关

- **默认开启 mock**：`VITE_USE_MOCK` 未显式设置为 `false` 时，axios 在 adapter 层拦截所有 `/api` 请求并返回本地内存数据，**后端未启动也能完整演示所有页面**（登录、审核、发货、写卡、换卡、商品增删改查与上下架、改配置等操作都会生效并写入 mock 审计日志，刷新页面后重置）。
- **对接真实后端**：设置环境变量 `VITE_USE_MOCK=false` 后重启，例如：

  ```bash
  # Git Bash
  VITE_USE_MOCK=false pnpm dev
  # PowerShell
  $env:VITE_USE_MOCK="false"; pnpm dev
  ```

  此时 `/api` 由 vite proxy 转发到 `http://localhost:8080`（见 `vite.config.ts`）。

- Mock 登录账号：`admin / admin123`。

## 页面清单

| 路由 | 页面 | 说明 |
|---|---|---|
| `/login` | 登录 | POST 登录拿 JWT，存 localStorage |
| `/dashboard` | 仪表盘 | 今日订单 / 待预检 / 待发货 / 售后中 + 近 7 日趋势占位 |
| `/orders` | 订单管理 | 多条件筛选分页；详情抽屉（设计快照 JSON、地址脱敏、状态时间线）；审核通过/驳回、发货回填物流单号、取消 |
| `/precheck` | 设计预检 | artwork JSON 结构化预览（图层树 + 正反面占位画布渲染，含出血/安全区/芯片禁印区参考线）；通过 / 驳回（填原因） |
| `/write-tasks` | 写卡任务 | ADR-003 出厂前写卡：标记写入完成、录入读写校验结果、批次号填写 |
| `/aftersale` | 售后管理 | 错印/破损/芯片故障；核验通过 → 换卡（自动生成新 token、旧卡停用）/ 驳回 |
| `/skus` | 商品管理 | 实体卡 / 会员套餐 / 虚拟商品 SKU 分类筛选；新增 / 编辑 / 删除（已被订单引用时提示建议下架）、Switch 快速上下架 |
| `/configs` | 系统配置 | ADR-005：sys_config 键值行内编辑，实时生效提示 |
| `/audits` | 审计日志 | 只读，按操作人 / 动作类型筛选 |

## 目录结构

```
src/
├── api/            # axios 实例（拦截器）+ 接口函数
├── mock/           # 本地 mock：种子数据 + adapter 路由（内存态）
├── components/     # ArtworkPreview（artwork 占位画布渲染）
├── layouts/        # AdminLayout（侧边菜单 + 顶栏）
├── pages/          # 9 个页面
├── store/          # zustand 登录态
├── types.ts        # 与架构文档数据模型对齐的类型
└── App.tsx         # 路由
```

## 对接的后端接口

统一前缀 `/api`，响应信封 `{code:0, message, data}`，鉴权 `Authorization: Bearer <JWT>`：

- `POST /api/admin/auth/login` — 登录
- `GET /api/admin/dashboard` — 仪表盘统计
- `GET /api/admin/orders` / `GET /api/admin/orders/{id}` — 订单列表 / 详情
- `POST /api/admin/orders/{id}/audit` — 审核（approve / reason）
- `POST /api/admin/orders/{id}/ship` — 发货（logistics_no）
- `POST /api/admin/orders/{id}/cancel` — 取消
- `GET /api/admin/prechecks` / `GET /api/admin/prechecks/{id}` — 预检列表 / 详情
- `POST /api/admin/prechecks/{id}/review` — 预检通过 / 驳回
- `GET /api/admin/write-tasks` — 写卡任务列表
- `POST /api/admin/write-tasks/{id}/complete` — 标记写入完成
- `POST /api/admin/write-tasks/{id}/verify` — 录入读写校验结果
- `POST /api/admin/write-tasks/{id}/batch` — 填写批次号
- `GET /api/admin/aftersales` — 售后列表
- `POST /api/admin/aftersales/{id}/review` — 售后核验 / 驳回
- `POST /api/admin/aftersales/{id}/replace` — 换卡（返回新 token）
- `GET /api/admin/skus` / `POST /api/admin/skus` — 商品 SKU 列表 / 新增
- `PUT /api/admin/skus/{skuId}` / `DELETE /api/admin/skus/{skuId}` — 商品编辑与上下架 / 删除（订单引用返回 400）
- `GET /api/admin/configs` / `PUT /api/admin/configs/{key}` — 配置查询 / 修改
- `GET /api/admin/audits` — 审计日志
