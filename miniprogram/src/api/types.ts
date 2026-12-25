// 接口数据类型定义（以 server 端真实契约为准）
// 命名约定：除 /api/p 与 /api/config/public 为驼峰外，全局 Jackson SNAKE_CASE

/** 统一响应信封 */
export interface ApiEnvelope<T = any> {
  code: number
  message: string
  data: T
}

/** 统一分页结构（对应 server PageResult） */
export interface PageResult<T = any> {
  list: T[]
  total: number
  page: number
  size: number
}

/** 用户（sys_user，SNAKE_CASE） */
export interface User {
  user_id: number
  phone: string
  /** 邮箱（密码注册账号的登录名，验证码账号可能为空） */
  email?: string
  nickname: string
  avatar?: string
  /** 服务端主题偏好（theme 表数值 ID，与本地主题 code 的映射见 api/user.ts） */
  theme_id: number | null
  /** V7 主题 code：glass-day / glass-night / member-day / member-night */
  theme_code?: string
  /** 用户级唯一公开主页 token（22 位 base62） */
  public_token?: string
  role: string
  status: string
  /** 会员类型：forever=终生会员，monthly/yearly 预留 */
  member_type?: 'forever' | 'monthly' | 'yearly' | null
  /** 会员开通时间（ISO） */
  member_since?: string | null
  /** 会员到期时间（ISO，终生会员为 null） */
  member_expire_at?: string | null
  /** 当前是否为有效会员 */
  is_member?: boolean
}

/** 名片基础字段的字段级可见性：公开 / 仅联系人 / 私密 */
export type VisibilityLevel = 'public' | 'contacts' | 'private'

/** 联系方式条目的可见性（server contacts JSON：public|click|private） */
export type ContactVisibility = 'public' | 'click' | 'private'

/** 联系方式条目（server profile.contacts JSONB 元素） */
export interface ContactItem {
  type: 'phone' | 'email' | 'wechat' | string
  value: string
  visibility: ContactVisibility
}

/** 动态展示区模式 */
export type DynamicMode = 'canvas' | 'video' | 'template'

/** 装饰项（dynamic_config.decorations 元素，x/y∈[0,1]，scale∈[0.5,2]，≤10 个） */
export interface DynamicDecoration {
  id: string
  x: number
  y: number
  scale: number
}

/** 名字头衔自定义位置（dynamic_config.text_pos）：x/y∈[0,1]，锚点=名字行中心 */
export interface DynamicTextPos {
  x: number
  y: number
}

/**
 * 名片动态展示区配置（Profile.dynamic_config，PUT profiles 覆盖式更新）。
 * null = 未配置，按 canvas（特征卡通小人）渲染。
 */
export interface DynamicConfig {
  mode: DynamicMode
  video_url?: string
  poster_url?: string
  template_id?: string
  /** 名字头衔自定义位置（模板模式，编辑页拖动）：缺省=模板默认版式 textPos */
  text_pos?: DynamicTextPos
  /** 像素小人自定义位置（锚点=小人中心）：缺省=模板默认摆位 personPos */
  person_pos?: DynamicTextPos
  /** 是否显示像素小人：false=隐藏，缺省显示 */
  show_person?: boolean
  decorations?: DynamicDecoration[]
}

/** 名片（profile），contacts/visibility 为 JSONB，响应中已还原为对象 */
export interface Profile {
  profile_id: number
  user_id: number
  display_name: string
  title: string
  company: string
  bio: string
  avatar: string
  contacts: ContactItem[]
  visibility: Record<string, VisibilityLevel>
  /** 名片级公开 token（创建即有，ADR-008）：分享短链 /c/{token} 与 /api/p/{token} 用它 */
  public_token: string
  /** 动态展示区配置（ADR-009），null=未配置按 canvas 渲染 */
  dynamic_config?: DynamicConfig | null
  is_default: boolean
  /** 是否当前使用名片（每用户唯一） */
  is_active?: boolean
  /** 卡面方向：竖版 54×85mm / 横版 85×54mm */
  orientation?: CardOrientation
  layout_mode?: CardLayoutMode
  layout_preset?: CardLayoutPreset
  /** V7 动态主题标识（flow / spectrum / plasma 等 10 款） */
  theme_key?: string
  surface_config?: SurfaceConfig | null
  layout_items?: LayoutItem[]
  avatar_config?: AvatarConfig | null
  show_prefixes?: boolean
  /** 公开主页/分享默认展示字段白名单（默认 ["name","role"]） */
  share_fields?: string[]
  back_art?: BackArt | null
  /** 微信二维码图片（打印网格卡背资产） */
  wechat_qr?: string
  updated_at: string
}

export type CardOrientation = 'portrait' | 'landscape'
export type CardLayoutMode = 'free' | 'grid'
export type CardLayoutPreset =
  | 'oversized'
  | 'asymmetric'
  | 'modular'
  | 'minimal'
  | 'editorial'
  | 'centered'

export interface SurfaceConfig {
  style: 'motion' | 'frosted'
  /** 表面磨砂强度 0-100 */
  strength: number
  color?: string
}

export interface LayoutItem {
  id: string
  field: string | null
  text?: string
  x: number
  y: number
  w: number
  h: number
  size: number
  hidden?: boolean
  cells?: number[]
  grid_w?: number
  grid_h?: number
  /** 客户端标记：是否被手动拖动/放置过（切换母版时用于确认与撤销） */
  moved?: boolean
}

/** 我的动态名片模板（本地 Mock 存储） */
export interface CardTemplate {
  id: string
  name: string
  layout_preset: CardLayoutPreset
  layout_mode: CardLayoutMode
  theme_key: string
  surface_config?: SurfaceConfig | null
  layout_items: LayoutItem[]
  avatar_config?: AvatarConfig | null
  show_prefixes: boolean
  created_at: string
}

export interface AvatarConfig {
  visible: boolean
  position: 'tl' | 'tr' | 'bl' | 'br' | 'custom'
  x?: number
  y?: number
}

export interface BackArt {
  type: 'portfolio' | 'logo' | 'photo'
  media_url: string
  title: string
}

/** 公共信息资产（GET/PUT /users/me/assets） */
export interface IdentityAssets {
  name: string
  role: string
  org: string
  bio: string
  phone: string
  wechat: string
  email: string
  douyin: string
  red: string
  website: string
  avatar: string
  brand_logo: string
  /** 微信二维码图片（用于实体打印卡背） */
  wechat_qr?: string
}

/** 用户唯一公开主页（GET /users/me/homepage） */
export interface HomepageInfo {
  public_token: string
  url: string
  path?: string
  profile_id?: number | null
}

/** 唯一主页小程序 URL Link（GET /users/me/homepage/urllink 响应 data） */
export interface HomepageUrllinkInfo {
  mock?: boolean
  /** https://wxaurl.cn/... 微信内点开直接唤起小程序收卡页；为空表示未生成成功 */
  url_link: string
  /** 小程序无 URL Link 权限（未认证等），前端应回退 H5 主页地址 */
  no_urllink_permission?: boolean
}

/** 名片夹收到的名片快照（saved_card） */
export interface ReceivedCard {
  id: number
  owner_user_id: number
  source_user_id?: number | null
  source_token: string
  share_id?: string | null
  snapshot: Record<string, any>
  created_at: string
}

export interface SaveReceivedCardPayload {
  /** 分享标识（用户唯一主页 token / 名片 token / 实体卡 token），对应后端 body.token */
  token?: string
  source_token?: string
  share_id?: string
  snapshot?: Record<string, any>
}

/** 公开解析 GET /p/{token} 返回的驼峰名片视图（后端已按 share_fields 与 visibility 过滤） */
export interface PublicCardProfile {
  displayName?: string | null
  name?: string | null
  title?: string | null
  role?: string | null
  company?: string | null
  org?: string | null
  bio?: string | null
  avatar?: string | null
  contacts?: ContactItem[]
}

export interface PublicCardData {
  profile: PublicCardProfile
  cardStatus: string
  themeToken?: { name: string; vars: Record<string, string> } | null
  animConfig?: unknown
  dynamicConfig?: DynamicConfig | null
  orientation?: CardOrientation
  layoutMode?: CardLayoutMode
  layoutPreset?: CardLayoutPreset
  themeKey?: string
  surfaceConfig?: SurfaceConfig | null
  layoutItems?: LayoutItem[] | null
  avatarConfig?: AvatarConfig | null
  showPrefixes?: boolean
  backArt?: BackArt | null
  ownerUserToken?: string | null
  shareFields?: string[] | null
}

/** 透卡模板（server template 表，SNAKE_CASE） */
export interface Template {
  template_id: number
  name: string
  /** dynamic = 动态同款（ADR-011，名片动态区模板的静态定格，theme_tag 存动态模板 id） */
  category: 'business' | 'tech' | 'anime' | 'comic' | 'dynamic'
  theme_tag: string
  /** 预览图 URL（M1 为占位路径，列表页用本地兜底色渲染） */
  preview_url: string
  status: string
}

/** 设计稿图层 */
export interface DesignLayer {
  id: string
  type: 'text' | 'image' | 'qrcode' | 'nfc'
  /** 卡片坐标系，单位 mm（卡面 85.6 x 54） */
  x: number
  y: number
  w: number
  h: number
  visible: boolean
  content?: string // 文字内容
  fontSize?: number // 单位 pt
  color?: string
  bindField?: 'display_name' | 'title' // 文字图层绑定的名片字段
}

/** 单面 artwork */
export interface DesignSide {
  layers: DesignLayer[]
  bgColor: string
  /** 生成艺术背景模板 id（utils/bgArt 内置模板），缺省为纯色 */
  bgArt?: string
  /** 生成艺术随机种子，保存后同一设计稿纹理可复现 */
  bgSeed?: number
  /** 动态同款背景（bgArt='gen:*'）的字符串种子：存 displayName，
   *  与名片动态区 seed 一致时卡面即动态区背景的静态定格（ADR-011） */
  bgSeedText?: string
}

/** 制卡需求（随打印网格设计稿保存并进入订单快照） */
export interface PrintRequirements {
  use: string
  budget: string
  /** 未选 / 细纹 / 哑光 / 高白 */
  paper: string
  reference: string
}

export type GridDirection = 'horizontal' | 'vertical'
export type GridMarker = 'icon' | 'prefix' | 'plain'

/** 打印网格字段块：竖版 4×10 / 横版 10×4，行优先索引 */
export interface GridItem {
  id: string
  cells: number[]
  w: number
  h: number
  direction: GridDirection
  /** 字号 10-20px，姓名默认 16，其余默认 12 */
  size?: number
  /** 标记方式：icon=图标+内容 / prefix=文字前缀+内容 / plain=仅内容（姓名固定 plain） */
  marker?: GridMarker
  /** 覆盖公共信息资产的文字；为空时读取信息资产 */
  text?: string
  /** 头像 / Logo 等图片字段的已上传图片地址 */
  image?: string
  hidden?: boolean
}

/** 打印网格 artwork（kind='grid'） */
export interface GridArtwork {
  kind: 'grid'
  orientation: CardOrientation
  /** 10 套预设配色索引 0-9 */
  palette: number
  show_nfc_sticker: boolean
  requirements: PrintRequirements
  template_series?: string
  /** 真实微信二维码图片地址（data URI / 上传后的 URL） */
  qr_image?: string
  front: GridItem[]
  back: GridItem[]
}

/** 自由图层 artwork（mm 坐标系，兼容旧版设计稿） */
export interface FreeArtwork {
  kind?: 'free'
  front: DesignSide
  back: DesignSide
}

/** 设计稿 artwork JSON（打印网格或自由图层双模式并存） */
export type Artwork = GridArtwork | FreeArtwork

/**
 * 设计稿（server card_design 实体直出）。
 * 注意：真实接口中 artwork 为 JSON 字符串，api/design.ts 已统一解析为对象。
 */
export interface Design {
  design_id: number
  user_id: number
  template_id: number
  artwork: Artwork
  proof_status: string
  reject_reason?: string | null
  created_at: string
  updated_at?: string
}

/** 预检结果项（V7 网格契约 ok|warning|error，兼容自由图层旧契约 pass|warning|error） */
export interface PrecheckItem {
  level: 'ok' | 'pass' | 'warning' | 'error'
  item: string
  message: string
}

/**
 * 公开配置（GET /api/config/public，驼峰 Map 输出，金额为字符串、单位元）
 */
export interface PublicConfig {
  cardUnitPrice: string // 透卡单价（元），如 "39.00"
  freight: string // 运费（元），如 "8.00"
  aiFreeQuota: number
  videoEnabled: boolean
  productionDays: number // 制作时效（天）
  /** 是否开放短信验证码登录（生产未接短信服务商时关闭） */
  smsLoginEnabled?: boolean
  /** 是否开放无二次验证的密码注册 */
  passwordRegisterEnabled?: boolean
}

/** 商品 SKU 分类 */
export type ProductSkuCategory = 'physical_card' | 'membership' | 'virtual_goods'

/** 商品 SKU 上下架状态 */
export type ProductSkuStatus = 'ENABLED' | 'DISABLED'

/** 商品 SKU（GET /api/products/skus，SNAKE_CASE；unit_price 单位元，兼容数值或字符串） */
export interface ProductSku {
  sku_id: string
  name: string
  category: ProductSkuCategory
  description?: string
  spec?: string
  unit_price: number | string
  chip_type?: string
  virtual_product_id?: string
  status: ProductSkuStatus
  sort: number
}

/** 虚拟支付下单结果（POST /api/pay/virtual/prepare，SNAKE_CASE） */
export interface VirtualPayPrepareResult {
  out_trade_no: string
  /** JSON 字符串，原样传给 wx.requestVirtualPayment，禁止重新序列化 */
  sign_data: string
  pay_sig: string
  signature: string
  mode: 'short_series_goods'
}

/** 虚拟支付订单状态 */
export type VirtualPayOrderStatus = 'CREATED' | 'PAID' | 'DELIVERED' | 'CLOSED' | 'REFUNDED'

/** 虚拟支付查单结果（POST /api/pay/virtual/query，SNAKE_CASE） */
export interface VirtualPayQueryResult {
  out_trade_no: string
  status: VirtualPayOrderStatus
  paid: boolean
  member_type: 'forever' | 'monthly' | 'yearly' | null
  member_expire_at: string | null
  is_member: boolean
}

/** 收货地址 */
export interface Address {
  receiver: string
  phone: string
  region: string
  detail: string
}

/** 支付状态（server 中文枚举） */
export type PaymentStatus = '待支付' | '已支付'

/** 履约状态（server 中文枚举） */
export type FulfillmentStatus =
  | '待支付'
  | '待审核'
  | '制作中'
  | '已发货'
  | '已签收'
  | '售后中'
  | '已取消'

/** 订单（server OrderService.toView，金额为数值、单位元） */
export interface Order {
  order_id: number
  order_no: string
  user_id: number
  design_id: number
  /** 材质标记（透传下单时的 sku_id，材质选项来自 GET /products/skus，本地常量为兜底） */
  sku: string
  qty: number
  amount: number // 商品金额，元
  freight: number // 运费，元
  total: number // 合计，元
  payment_status: PaymentStatus
  fulfillment_status: FulfillmentStatus
  shipping_address: Address
  design_snapshot: { design_id: number; template_id: number; artwork?: Artwork }
  logistics_no: string | null
  reject_reason?: string | null
  created_at: string
  updated_at: string
}

/** 微信支付 v3 JSAPI 下单返回参数（后端 WechatPayService，直传 Taro.requestPayment） */
export interface WechatPrepayParams {
  timeStamp: string
  nonceStr: string
  /** 预支付交易会话标识，固定前缀 prepay_id=... */
  package: string
  /** 签名方式，v3 固定 RSA */
  signType: string
  paySign: string
}

/** 实体卡状态 */
export type CardStatus = 'inactive' | 'active' | 'lost' | 'disabled'

/** 实体 NFC 卡（server CardService.toView） */
export interface PhysicalCard {
  card_id: number
  public_token: string
  card_no: string // 卡背编号
  activation_status: CardStatus
  bound_profile_name: string | null
  batch_no: string | null
  order_id: number
  created_at?: string
}

/** 主题（GET /api/themes，SNAKE_CASE） */
export interface ThemeInfo {
  theme_id: number
  code: string // 与本地主题 id 一致：glass-day / glass-night / member-day / member-night
  name: string
  availability: string
}
