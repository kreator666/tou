# 透 TOU Android App

原生 Android 客户端，基于 Kotlin + Jetpack Compose 构建。

## 前置条件

- Android Studio Hedgehog (2023.1.1) 或更高版本
- JDK 17
- Android SDK 34
- 已启动的后端服务（默认 `http://10.0.2.2:8080`，模拟器访问本机）
- H5 落地页（默认 `http://10.0.2.2:5173`，用于动态名片 WebView 过渡渲染）

## 项目结构

```text
app/src/main/java/com/tou/android/
├── TouApplication.kt         # Hilt 入口
├── MainActivity.kt           # 单 Activity，处理 NFC / App Link Intent
├── data/
│   ├── local/                # DataStore + Room
│   ├── remote/               # Retrofit + API + 拦截器
│   └── repository/           # Repository 实现
├── di/                       # Hilt 模块
├── domain/model/             # 领域模型
├── navigation/               # 导航
├── nfc/                      # NFC Intent 解析与事件总线
├── ui/                       # Compose 页面
└── theme/                    # 主题
```

## 后端接口对接

默认 base URL：`http://10.0.2.2:8080`，可在 `app/build.gradle.kts` 的 `buildConfigField` 中修改。
H5 base URL：`http://10.0.2.2:5173`，用于动态名片过渡渲染。

主要接口：
- `POST /api/auth/login` — 短信登录
- `POST /api/auth/login-password` — 密码登录
- `GET /api/profiles/mine` — 我的名片
- `GET /api/cards/mine` — 我的卡片
- `GET /api/orders` — 我的订单
- `GET /api/templates` — 透卡模板
- `GET /api/p/{token}` — 公开名片数据

## 构建与运行

1. 配置 SDK 路径（首次）：
   ```bash
   cp local.properties.example local.properties
   # 编辑 local.properties，设置 sdk.dir
   ```

2. 编译：
   ```bash
   ./gradlew :app:assembleDebug
   ```

3. 安装到设备/模拟器：
   ```bash
   ./gradlew :app:installDebug
   ```

## 登录测试

开发环境短信验证码固定为 `123456`。

## NFC 碰卡

App 在前台时触碰 NFC 透卡，会解析 NDEF URI（`https://comedyclaw.cn/c/{token}`）并跳转到公开名片页。

## App Links

已配置 `https://comedyclaw.cn/c/{token}` 唤起 App。生产环境需在服务器部署 `/.well-known/assetlinks.json`，并替换其中的 SHA256 签名指纹为 release 签名证书指纹（当前文件中的指纹为本地 debug.keystore，仅开发调试用）。

资产链接文件：`server/src/main/resources/static/.well-known/assetlinks.json`

## 功能规划

- [x] 项目骨架与主题
- [x] JWT 登录/本地存储
- [x] 我的名片展示
- [x] NFC 读取
- [x] 我的卡片（激活/挂失）
- [x] 我的订单（模拟支付）
- [x] 透卡工坊模板列表
- [x] 动态名片渲染（WebView 过渡方案）
- [ ] 设计器（正反面图层编辑）
- [ ] 下单流程（选择模板 → 保存设计稿 → 下单）
- [ ] 离线缓存
