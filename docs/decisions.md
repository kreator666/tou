# 决策记录（ADR）

> 来源：2026-11-25 与产品负责人对齐，基于《透TOU_电子名片与NFC透卡_PRD_v1.0》。

## ADR-001 客户端形态：MVP 做 H5 + 微信小程序，App 延后
- 用户端：微信小程序（建名片、透卡工坊、下单、我的）。
- 访客端：H5 落地页为唯一兜底，永不失效。
- 自有 App（承担 NFC 离线主动读取、Universal Link 唤起）放入后续阶段，架构上预留 App Links / Universal Links 分流逻辑与接口兼容。

## ADR-002 后端技术栈：Java
- Spring Boot 3 + Spring Security(JWT) + MyBatis-Plus + PostgreSQL + Redis。
- 微信生态对接使用 wx-java（binarywang）SDK。

## ADR-003 写卡方式：出厂前由我方写卡，交付即已写入
- 流程：用户下单 → 生成卡片 token → 生产环节写卡（URI + 可选 Text 记录）→ 读写校验 → 发货。
- 用户收到卡后在小程序内激活（碰卡或扫码进入落地页确认绑定）。
- 后台需有 NFC 写卡任务管理与校验结果记录（card_write_task）。

## ADR-004 NFC 样品采购即刻启动（M0）
- 采购 NTAG213 / NTAG215 / NTAG216 样品及透明卡基，做兼容矩阵实测。

## ADR-005 商业参数配置化
- 定价、运费、制作时效、AI 生成免费额度、视频存储带宽计费标准等，全部不落硬编码：
  - 默认值放 `application.yml`；
  - 运行期可改值放数据库 `sys_config` 表，后台可维护；
  - 读取顺序：DB 覆盖 > 配置文件默认。

## ADR-006 短视频功能暂停，仅保留设计与扩展槽位
- 原因：视频上传/转码/存储/带宽是持续性成本（云 VOD 按量计费），MVP 阶段性价比低。
- M1 不含：视频上传、云点播转码、多码率播放。
- 保留槽位：
  - 数据模型保留 `media` 表（type/source/transcoding_status 字段不变），后续接入无需改表；
  - 接口保留 `POST /api/media/uploads` 路由位（M1 返回 501 + 配置开关）；
  - H5 名片页与小程序播放区组件按"封面+占位区"设计，视频能力由 `sys_config` 开关控制；
  - 访客首屏改为：文本 + 封面 + Canvas 二维动画（见 ADR-007）。
- 恢复时点：M2 之后按运营数据评估，届时再接云 VOD。
- 修订（2026-11-26）：**动态展示区背景视频局部恢复**——名片动态区三种展示方式之一为"上传视频"，
  限制 ≤15 秒、≤20MB、mp4/mov/webm，本地存储、静音循环播放，不经云转码；
  完整视频功能（转码/多码率/长视频/VOD）仍按本条暂停。由 sys_config.video_enabled 控制。

## ADR-007 名片动画 = Canvas 程序化二维动画（非大模型生成）
- 方案：用户上传照片 → 抠图 → Canvas 2D 像素化/二维化 → 程序化二维动画（呼吸、弹跳、走动、粒子等）。
- 不使用大模型生成动画；AI 仅可能用于抠图环节（亦可纯算法）。
- 参考实现：本机 `D:\agent\tinyworld`（成熟实现，229 commits）：
  - 二维化管线 `web/src/game/pixelate.ts`：众数采样降采样 → popularity 调色板量化(32色) → 3×3 众数滤波去杂色，纯函数零依赖，可直接抽离；
  - 动画引擎 `web/src/components/PixelRoom.tsx`：requestAnimationFrame + 正弦变换的程序化动画，30fps 限帧 + 离屏缓存 + IntersectionObserver 暂停，移动端性能策略成熟；
  - 抠图参考 `web/scripts/process-character-backgrounds.mjs`（白底洪水填充）。
- 差异点（tinyworld 输入是透明底立绘，我们输入是真实照片）：需在管线前加"照片抠图"环节（算法抠图或 AI 抠图 API），且调色板/采样参数需针对照片调参。
- 归属确认：tinyworld 无 LICENSE（private），默认按自有项目处理，复用前与作者（kreator666）确认。

## ADR-008 名片即时可用，实体卡出厂自动绑定（取消手动激活）
- 背景：卡就是名片，用户批量制卡（一次多张），逐个激活体验不可接受。
- 规则：
  - 用户保存名片资料后，名片立即获得 profile 级公开 token（短链/二维码），电子版随时可展示分享，不依赖任何实体卡。
  - 实体卡在写卡/发货环节由服务端自动绑定下单人的名片并置为 active，收卡即碰即用，无需手动激活。
  - 同一名片可绑定多张实体卡（批量制卡）。
  - 保留挂失/解绑能力；activate 接口保留但幂等（兼容空白卡库存等未来场景）。
- 影响：physical_card.activation_status 的 inactive 仅为出厂中间态；/api/p/{token} 同时支持解析 profile token 与 card token。

## ADR-009 名片动态展示区：三种展示方式 + 装饰层
- 三种方式（用户可选，存 profile.dynamic_config）：
  1. **Canvas 卡通小人**（默认）：头像特征提取生成，见 ADR-007；
  2. **上传视频**：≤15s/≤20MB/mp4-mov-webm，本地存储、静音循环（ADR-006 修订）；
  3. **模板**：内置 4 款设计模板（商务深蓝/极简光晕/暖橙杂志/暗夜霓虹）= 背景 + 头像摆位 + 名字头衔版式。
- 装饰层：8 种 SVG 装饰（star/ring/dots/sparkle/wave/bolt/heart/leaf），归一化坐标摆放、缩放 0.5–2、≤10 个，叠加于所有模式之上。
- 模板与装饰定义在 miniprogram/src/dynamic/ 与 h5/src/dynamic/ 双端各一份，逐行一致（文件头有同步警告注释）。
- 数据契约：dynamicConfig 经 GET /api/p/{token} 下发；PUT profiles 覆盖式更新（服务端校验 mode 枚举/坐标范围）。

## ADR-009 修订（2026-11-26）动态模板 = 生成式艺术背景 + 卡通小人
- 模板与 Canvas 小人合并为一个功能：模板不再是静态背景图，而是「生成式艺术动态背景 + 特征卡通小人 + 名字头衔」的合成体。
- 四款动态模板（参考 Tyler Hobbs Fidenza 流场、Gustavson Simplex 噪声、particles.js 星网）：
  flow-ink 流墨（粒子流场拖尾）/ aurora-wave 极光（噪声光带）/ star-web 星网（粒子连线）/ lava-neon 霓虹熔岩（发光 metaball）。
- 背景由 seeded PRNG（seed=displayName）驱动：同一人永远生成同一背景（"算法生成，独一无二"），纯 Canvas 2D 实现，30fps/DPR≤2/滚出暂停/省流静态帧。
- 编辑页改为两个 tab：动态模板 / 上传视频；旧模板 id 前端映射兼容（biz-navy→flow-ink 等）。
- genart 引擎（noise.ts/engine.ts）与 templates.ts 双端（miniprogram/h5）逐行一致。

## ADR-009 修订（2026-12-02）名字头衔位置可拖动
- 编辑页（动态模板 tab）里名字+头衔文字块可直接拖动挪位，与装饰同一交互（触摸命中 + 跟手移动 + 选中虚线框）。
- 存 `dynamic_config.text_pos`（顶层，x/y∈[0,1]，锚点=名字行中心、水平居中对齐），null/缺省=模板默认版式 textPos；与 decorations 同策略在 video 模式也保留。
- 拖动收边：文字块整体留在画布内（名字过长画布放不下时退化为仅限制中点范围）。
- 渲染双端同步：小程序端 TemplateStage 画布绘制覆盖默认锚点；h5 端 `.tpl-text-custom`（translate 上移名字行半高，口径与小程序一致）；工坊静态帧/genartFrame 只画背景，不受影响。
- 服务端 PUT profiles 校验补 text_pos.x/y ∈ [0,1]；GET /api/p/{token} JSONB 原样下发无需改动。
- 编辑页提供「恢复模板默认」入口；换模板不重置已自定义位置（用户版式选择跨模板保留）。

## ADR-009 修订（2026-12-03）TemplateStage 双层画布 + 缩略图重绘修复
- 小程序端 TemplateStage 拆双层画布：背景层只跑 genart，前景层每帧 clearRect 后画小人+名字头衔。
  起因：flow-ink 流墨是拖尾类算法（每帧只叠 5.5% 透明度底色、不全清），文字/小人画在同一画布上
  会随叠底慢慢消隐——拖动名字时拖出严重残影，小人呼吸也有轻微光晕。拆层后前景永远清晰，
  背景拖尾纯净；其余 7 款算法本就全量重绘，视觉不变（小人/文字从"嵌入背景"变为"浮于背景"，更锐利）。
- 修复编辑页模板缩略图白框：画布重建（name 异步就绪触发）时 setReady(false→true) 被 React
  批处理抵消成无变化，staticFrame 重绘 effect 不重跑，新画布永远空白。引入 initVer 计数器，
  onCanvasReady 递增，作为"画布已重建"的确定性信号驱动重绘/重启循环（不再依赖 ready 翻转）。
- h5 端不受影响：落地页文字/小人本就是 DOM 层，画布只有背景；无缩略图场景。

## ADR-009 修订（2026-12-03）像素小人可隐藏、可拖动摆位
- 与名字头衔同套交互与契约：`dynamic_config.show_person`（false=隐藏，缺省显示）+
  `person_pos`（x/y∈[0,1]，锚点=小人中心），缺省=模板默认摆位 personPos。
- 编辑页：模板卡内「像素小人」显隐开关；画布上小人可点选（虚线框）拖动，收边=整体留在画布内；
  「恢复默认摆位」入口与名字头衔各自独立。
- 渲染：小程序端 TemplateStage 前景层按 showPerson/customPersonPos 绘制；
  h5 端 `.tpl-person` 以 translate(-50%,-50%) 锚定中心，自定义位直接覆盖 left/top——
  顺带把 h5 默认垂直摆位从固定 55% 对齐为小程序口径（center=48%、其余=58%）。
- 服务端校验补 person_pos.x/y ∈ [0,1]、show_person 布尔；两字段与 text_pos 同策略在 video 模式也保留。

## ADR-010 C 端认证三通道：验证码自动注册 + 手机号/邮箱密码账号 + 微信绑定预留
- 背景：微信一键登录需已认证小程序资质（M1 无），但 C 端上线前需要完整账号体系，且后期要能绑定微信。
- 决策：
  - 保留短信验证码登录（自动注册，dev 固定 123456）不动。
  - 新增密码通道：`POST /api/auth/register`（手机号或邮箱 + 密码 8-64 位，注册即登录）与 `POST /api/auth/login-password`；BCrypt 复用管理员管线（`SecurityConfig` 的 `PasswordEncoder`）。
  - `sys_user` 加 `email` 列 + 唯一索引（V5，PG 唯一索引允许多 NULL，验证码存量账号不受影响）；`password` 列从仅管理员扩展为与 C 端共用。
  - 防账号探测：账号不存在 / 未设密码（验证码注册账号）/ 密码错误统一报「账号或密码错误」。
  - 微信绑定延后：`wechat_openid`/`wechat_unionid` 槽位已在 V1 预留，小程序上线后加绑定/解绑接口，与 `/api/auth/wechat` 一并接 wx-java。
- 影响：小程序登录页改为三 tab（验证码登录 / 密码登录 / 注册）；mock 层同步实现注册与密码登录。
- TODO(生产)：注册前短信/邮箱二次验证防冒占，与短信服务商/SMTP 同批接入；「已登录账号设置密码」接口后续按需补。

## ADR-011 透卡工坊「动态同款」：动态模板的静态定格进模板库
- 背景：工坊静态模板与名片动态区 4 款生成艺术模板（流墨/极光/星网/霓虹熔岩）风格割裂，用户在动态区看中的背景无法印到实体卡上。
- 决策：
  - 模板库新增 category='dynamic' 的 4 款「动态同款」模板（V6 迁移，theme_tag 存动态模板 id），与动态模板一一对应；后续新增动态模板时同步补对应静态模板。
  - 渲染单一事实源：静态帧 = genart 引擎 30×1/30s 预热后绘制一帧（与 TemplateStage staticFrame 同约定），`utils/genartFrame.ts` 收口；`utils/cardBg.ts` 统一分发（bgArt='gen:<id>' 走静态帧，其余走 bgArt 纹理），工坊列表预览/设计器画布/背景选择条三处一致。
  - 个人化种子：卡面 gen 背景 seed=displayName（存 artwork.bgSeedText），与名片动态区 seed 一致——卡面即"我的名片动态区"的定格；模板级预览用稳定种子。
  - 分类与交互：分类 tab 增加「动态同款」置前；卡片打「动态同款」角标，名片 dynamic_config 在用的模板再打「名片使用中」；动态区编辑页加反向入口「去透卡工坊印成实体卡」（switchTab）。
- 影响：Template.category 枚举加 'dynamic'；DesignSide 加 bgSeedText；mock 同步 4 条（id 9-12）；h5 端不涉及（无工坊）。
