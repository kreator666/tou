# 透 TOU · H5 访客落地页(h5/)

电子名片公开主页:访客碰 NFC 透卡或扫码后,经短链 `https://域名/c/{token}` 打开本页面,
查看持卡人的动态名片(架构 4.2 触碰分流、4.3 名片二维动画,ADR-006/ADR-007)。

落地页为**纯匿名访客页**:仅提供名片浏览、3D 翻面、横竖版切换、下载 vCard、分享链接与
「保存到名片夹」入口;不承载短信登录、JWT 登录态或名片夹列表管理。「保存到名片夹」统一
通过后端匿名接口获取参数并拉起微信小程序收卡页(本地开发模式展示联调引导抽屉)。

技术栈:React 18 + TypeScript + Vite + pnpm,无 UI 框架,首屏体积优先。

## 启动方式

```bash
cd h5
pnpm install

# 联调模式:需要后端(Spring Boot)跑在 localhost:8080,/api 经 vite proxy 转发
pnpm dev

# mock 模式:后端未启动也能开发预览(内置本地 mock 数据)
VITE_USE_MOCK=true pnpm dev        # Git Bash / macOS / Linux
# Windows cmd:  set VITE_USE_MOCK=true && pnpm dev
# 或在 h5/ 下新建 .env.local,写入 VITE_USE_MOCK=true

pnpm build      # 类型检查 + 产物构建(输出 dist/)
pnpm preview    # 预览构建产物
```

dev server 默认端口 **5173**。

## 路由与 mock 预览入口

`/u/:token`、`/c/:token` 与 `/p/:token` 均渲染名片页。mock 模式下用 token 区分预览场景:

| 地址 | 场景 |
|---|---|
| `/c/demo` | V7 名片(编辑版式)+ 无头像兜底;保存时弹出「前往小程序保存」mock 引导抽屉 |
| `/c/minimal` | 居中版式 + 带头像 |
| `/c/grid` | 横版 85:54 + 4×5 网格模式 + 远山主题 |
| `/c/scheme` | 模拟返回 `mock:false` 与 URL Scheme,预览「正在打开微信…」兜底抽屉 |
| `/c/<themeKey>` | 预览对应 V7 动态主题(如 `spectrum`、`plasma`、`mountain`) |
| `/c/lost` | 卡片已挂失 → 受限提示页 |
| `/c/inactive` | 卡片未激活/停用 → 受限提示页 |

## 保存到名片夹(跳转微信小程序)

1. 访客点击「保存到名片夹」,按钮进入「正在唤起微信…」防重复点击状态,同时上报
   `save_holder_click` 埋点,并匿名调用 `POST /api/p/{token}/scheme`。
2. **真机模式**(`mock === false && scheme` 非空):直接执行 `window.location.href = scheme`
   拉起微信 App,直达小程序收卡页 `/pages/receive/index?token=...`;同时弹出轻量提示抽屉
   「正在打开微信…若未跳转，请确认已安装微信后重试」,提供「重试打开」与「下载联系人 .vcf」。
3. **本地开发模式**(`mock === true`)或**接口请求失败**:弹出「前往小程序保存」引导抽屉,
   说明本地未配置真实小程序 AppID,展示目标路径 `/pages/receive/index`、参数 `query` 与
   `env_version`,提供「复制收卡参数」「复制名片链接」「下载联系人 .vcf」兜底操作
   (请求失败时附带接口错误提示,并使用本地兜底 `token={token}` 参数)。

## 目录结构

```
h5/
├── index.html                  入口 HTML(viewport/标题/描述)
├── vite.config.ts              /api 与 /uploads → localhost:8080 代理
├── public/
│   └── mock-avatar.svg         mock 头像(扁平人像,供特征提取路径演示)
└── src/
    ├── main.tsx / App.tsx      入口与极简路由(/u/:token、/c/:token、/p/:token)
    ├── types.ts                CardData/Profile/Contact/ThemeToken/AnimConfig/WeappSchemeData 类型
    ├── api/
    │   ├── client.ts           request/ApiError、fetchCardData(GET /api/p/{token})、
    │   │                       fetchWeappScheme(POST /api/p/{token}/scheme)、reportEvent(sendBeacon 优先)
    │   └── mock.ts             本地 mock 名片数据与 scheme 模拟(VITE_USE_MOCK=true 时动态引入)
    ├── theme/themes.ts         business / minimal-tech 两套兜底主题,token JSON → CSS variables
    ├── anim/
    │   ├── portraitFeatures.ts 头像人物特征提取(发色/肤色/衣色/发型,
    │   │                       与 miniprogram 端逐行一致,按 URL 内存缓存)
    │   ├── pixelPerson.ts      卡通像素小人算法:genPersonFromFeatures(特征)
    │   │                       + genRandomPerson(随机兜底),双端严格一致
    │   ├── PixelPersonAnim.tsx 像素小人渲染:呼吸浮动、点击弹跳 + 撒花;
    │   │                       30fps 限帧、DPR≤2、IntersectionObserver 暂停、dt 限幅
    │   ├── pixelate.ts         【ADR-007 备选,当前未使用】整图像素化管线
    │   ├── AvatarAnim.tsx      【ADR-007 备选,当前未使用】像素化头像动画
    │   └── PixelAvatarStatic.tsx【ADR-007 备选,当前未使用】静态像素头像
    ├── dynamic/
    │   ├── templates.ts        动态区模板(flow-ink 流墨/aurora-wave 极光/star-web 星网/
    │   │                       lava-neon 霓虹熔岩,含旧 id 映射,与 miniprogram 端一致)
    │   ├── genart/
    │   │   ├── noise.ts        Simplex 2D 噪声(seed 注入,与 miniprogram 端逐行一致)
    │   │   └── engine.ts       生成式艺术引擎:4 算法 createArt(seed,palette,w,h)
    │   │                       →{step,draw,resize}(与 miniprogram 端逐行一致)
    │   ├── TemplateStage.tsx   模板舞台:genart 动态背景(30fps/DPR≤2/IO 暂停/
    │   │                       省流静态一帧)+ 特征卡通小人 + 名字头衔
    │   ├── VideoStage.tsx      视频舞台(autoplay muted loop playsinline,
    │   │                       省流/失败降级 poster+播放按钮,埋点 video_play)
    │   ├── decorations.ts      8 个 SVG 装饰图元数据(与 miniprogram 端一致)
    │   └── DecorationsLayer.tsx 装饰叠加层(动态区最上层,三种模式都渲染)
    ├── components/
    │   ├── CardPage.tsx        名片页:V7 卡面 + 快捷联系按钮 + 打码联系方式列表 + 保存到名片夹
    │   ├── WeappSaveSheet.tsx  保存引导玻璃抽屉(真机 scheme 重试 / 本地 mock 收卡参数复制)
    │   ├── StaticAvatar.tsx    静态照片头像(无头像/加载失败回退静态随机像素小人)
    │   ├── WeChatBanner.tsx    微信内小程序引导条(wx-open-launch-weapp 占位 TODO)
    │   └── RestrictedPage.tsx  LOST/INACTIVE 受限提示页
    ├── utils/
    │   ├── clipboard.ts        剪贴板复制(navigator.clipboard + execCommand 降级)
    │   ├── network.ts          弱网检测(saveData/2g)+ 省流模式手动开关(localStorage)
    │   ├── ua.ts               微信 UA 检测
    │   └── vcard.ts            vCard 3.0 生成与 .vcf 下载
    └── styles/global.css       全部颜色走 --tou-* CSS 变量,主题注入即换肤
```

## 降级策略一览

- **弱网/省流**:仅系统级 `navigator.connection.saveData` 自动进入省流(不用
  effectiveType 启发式——系统代理/VPN 会把它误判为 2g);「更多」弹层内
  「省流模式」可手动开关(覆盖自动检测,持久化到 localStorage,checkbox 可见当前状态)。
- **动态展示区**(按 `dynamicConfig.mode`,`null`=canvas):
  - canvas:有头像 → 提取人物特征生成"像本人"的像素小人(提取完成前随机小人占位);
    无头像 / 特征提取失败(跨域、加载错误)→ 随机像素小人(seed=displayName);省流模式 → 静态渲染。
  - video:省流模式或加载失败 → poster(无 poster 用主题色占位)+ 播放按钮,点击后才加载/重试。
  - template:头像加载失败 → 随机像素小人(保留模板描边)。
  - 装饰叠加层三种模式都渲染在最上层(template 取模板 accent,其余取主题主色)。
- **头部头像**:有头像 → 照片直显(onError 回退静态随机像素小人);无头像 → 静态随机像素小人。
- **卡片状态**:`cardStatus` 为 LOST/INACTIVE → 受限提示页,不渲染名片内容。
- **环境分流**:微信 UA 顶部显示小程序引导条(`wx-open-launch-weapp` 留 TODO,需真实小程序资质)。

## 后端接口对接点

| 接口 | 用途 | 代码位置 |
|---|---|---|
| `GET /api/p/{token}` | 名片公开数据,信封 `{code,message,data}` | `src/api/client.ts` fetchCardData |
| `POST /api/p/{token}/scheme` | 匿名获取微信小程序收卡页参数,`data:{mock,scheme,path,query,env_version}` | `src/api/client.ts` fetchWeappScheme |
| `POST /api/p/{token}/events` | 埋点 `{action}`:`enter` / `contact_click` / `wechat_copy` / `save_contact` / `save_holder_click`,sendBeacon 优先 | `src/api/client.ts` reportEvent |
| `/api` `/uploads` dev 代理 | vite proxy → `http://localhost:8080` | `vite.config.ts` |

data 字段约定:`profile(displayName,title,company,bio,avatar,contacts[{type,value,visibility}])`、
`themeToken`(主题 token JSON,`{name,vars}`,`vars` 为 `--tou-*` CSS 变量增量覆盖)、
`animConfig`(`{pixelSize,paletteColors,breathe,confetti}`,可空)、
`dynamicConfig`(`{mode,video_url,poster_url,template_id,decorations[{id,x,y,scale}]}`,可空,空=canvas)、
`cardStatus(ACTIVE/LOST/INACTIVE)`。

## 遗留 TODO

- `WeChatBanner.tsx`:接入 `<wx-open-launch-weapp>` 开放标签(需已认证小程序资质,见 ADR/架构 4.2 风险项)。
- 头像 OSS 需配置 CORS(特征提取以 `crossOrigin=anonymous` 读像素,失败会自动降级随机像素小人)。
