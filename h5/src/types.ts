// 名片公开数据结构,与后端 GET /api/p/{token} 响应信封的 data 字段一一对应
// 响应信封:{ code: 0, message: "ok", data: CardData }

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
  title?: string
  company?: string
  bio?: string
  avatar?: string
  contacts: Contact[]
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
}
