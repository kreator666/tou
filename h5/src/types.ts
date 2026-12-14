// 名片公开数据结构,与后端 GET /api/p/{token} 响应信封的 data 字段一一对应
// 响应信封:{ code: 0, message: "ok", data: CardData }
// V7 起公开接口下发驼峰版式字段;旧字段(dynamicConfig/themeToken 等)保留兼容

export type ContactType = 'wechat' | 'phone' | 'email' | 'address' | 'link' | (string & {})

/** public=直接展示;click=默认打码、点击后展示并上报;private=不对外展示 */
export type Visibility = 'public' | 'click' | 'private'

export interface Contact {
  type: ContactType
  value: string
  visibility: Visibility
}

export interface Profile {
  displayName: string
  /** V7 公共信息资产别名(与 displayName/title/company 同值下发) */
  name?: string
  role?: string
  org?: string
  title?: string
  company?: string
  bio?: string
  avatar?: string
  contacts: Contact[]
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
  /** 表面磨砂/反光强度 0-100 */
  strength: number
  color?: string
}

/** 卡面字段块:x/y/w/h 为百分比坐标(0-100);grid 模式下可用 cells(4×5 行优先)与 grid_w/grid_h 占格 */
export interface LayoutItem {
  id: string
  field: string | null
  text?: string
  x: number
  y: number
  w?: number
  h?: number
  /** 字号 px(10-40,以 340px 宽卡面为基准等比缩放) */
  size: number
  hidden?: boolean
  cells?: number[]
  grid_w?: number
  grid_h?: number
}

export interface AvatarConfig {
  visible: boolean
  position: 'tl' | 'tr' | 'bl' | 'br' | 'custom'
  x?: number
  y?: number
}

export interface BackArt {
  type: 'portfolio' | 'logo' | 'photo'
  /** 后端 JSONB 存 media_url;兼容驼峰 mediaUrl */
  media_url?: string
  mediaUrl?: string
  title: string
}

/** ACTIVE=正常;LOST=已挂失;INACTIVE=未激活/已停用 */
export type CardStatus = 'ACTIVE' | 'LOST' | 'INACTIVE'

/** 主题 token JSON:name 指向内置兜底主题,vars 为增量 CSS 变量覆盖 */
export interface ThemeToken {
  name?: string
  vars?: Record<string, string>
}

/** 动画配置 JSON;为空(null)时头像降级为静态圆形头像 */
export interface AnimConfig {
  pixelSize?: number // 像素画边长,默认 64
  paletteColors?: number // 调色板色数,默认 32
  breathe?: boolean // 呼吸浮动,默认开
  confetti?: boolean // 点击撒花,默认开
}

/** 动态展示区模式:canvas=特征像素小人;video=视频;template=模板名片 */
export type DynamicMode = 'canvas' | 'video' | 'template'

/** 装饰叠加层条目:x/y 为动态区内比例坐标,scale 默认 1(基准 28px) */
export interface DecorationSpec {
  id: string
  x: number
  y: number
  scale?: number
}

/** 名字头衔自定义位置(模板模式):x/y∈[0,1],锚点=名字行中心;缺省=模板默认版式 */
export interface TextPosSpec {
  x: number
  y: number
}

/** 动态展示区配置(与 themeToken 同级;null=未配置,按 canvas 渲染) */
export interface DynamicConfig {
  mode: DynamicMode
  video_url?: string | null
  poster_url?: string | null
  template_id?: string | null
  text_pos?: TextPosSpec | null
  /** 像素小人自定义位置:锚点=小人中心;缺省=模板默认摆位 */
  person_pos?: TextPosSpec | null
  /** 是否显示像素小人:false=隐藏,缺省显示 */
  show_person?: boolean | null
  decorations?: DecorationSpec[] | null
}

export interface CardData {
  profile: Profile
  themeToken: ThemeToken | null
  animConfig: AnimConfig | null
  dynamicConfig?: DynamicConfig | null
  cardStatus: CardStatus
  /** 卡面方向:portrait=4:5 竖版;landscape=85:54 横版 */
  orientation?: CardOrientation
  layoutMode?: CardLayoutMode
  layoutPreset?: CardLayoutPreset
  /** V7 动态主题标识(flow / spectrum / plasma / mountain / sunset / sinkingTide / tide / blueArc / coralGlow / redCurrent) */
  themeKey?: string
  surfaceConfig?: SurfaceConfig | null
  layoutItems?: LayoutItem[] | null
  avatarConfig?: AvatarConfig | null
  showPrefixes?: boolean
  backArt?: BackArt | null
  /** 名片主人唯一公开主页 token */
  ownerUserToken?: string | null
  /** 公开共享字段白名单(后端已按此过滤 profile) */
  shareFields?: string[] | null
}

/** 拉起微信小程序收卡页参数(POST /api/p/{token}/scheme 响应 data) */
export interface WeappSchemeData {
  /** true=本地开发未配置真实小程序 AppID,仅返回 path/query 供联调 */
  mock: boolean
  /** 微信 URL Scheme(weixin://dl/business/?t=...),mock 时为空串 */
  scheme: string
  /** 小程序收卡页路径,如 /pages/receive/index */
  path: string
  /** 小程序页面 query 参数,如 token=... */
  query: string
  /** 小程序版本:develop / trial / release */
  env_version: string
  /** true=个人主体或未认证小程序无 URL Scheme 生成权限，需走扫码/开发者工具兜底 */
  no_scheme_permission?: boolean
}
