// Mock 数据层：后端未启动时提供全功能演示数据
// 内存态 + storage 持久化（演示期间刷新不丢数据）
// 接口形状与真实后端（server 端契约）保持一致：
// - 全局 SNAKE_CASE；/config/public 为驼峰 Map（金额字符串、单位元）
// - 订单为 payment_status/fulfillment_status 中文枚举 + 分页 {list,total,page,size}
// - 名片联系方式为 contacts: [{type,value,visibility}] 数组
import Taro from '@tarojs/taro'
import {
  ApiEnvelope,
  Artwork,
  Design,
  Order,
  PhysicalCard,
  PrecheckItem,
  Profile,
  PublicConfig,
  Template,
  ThemeInfo,
  User,
} from '@/api/types'

const DB_KEY = 'tou_mock_db_v2'

interface MockDb {
  user: User
  /** 密码注册账号的演示密码（仅 mock 环境内存/存储，不对齐真实后端） */
  mockPassword?: string
  profile: Profile | null
  templates: Template[]
  themes: ThemeInfo[]
  designs: Design[]
  config: PublicConfig
  orders: Order[]
  cards: PhysicalCard[]
  seq: number
}

/** 卡面尺寸 mm 与安全区（出血 3mm，架构 4.4） */
const CARD_W = 85.6
const CARD_H = 54
const SAFE = 3

/** 账号格式：手机号 / 邮箱（与后端 AccountService、登录页校验同规则） */
const PHONE_RE = /^1\d{10}$/
const EMAIL_RE = /^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/
const ACCOUNT_RE = new RegExp(`${PHONE_RE.source}|${EMAIL_RE.source}`)

function seed(): MockDb {
  return {
    user: {
      user_id: 1001,
      phone: '13800000000',
      nickname: '透卡用户',
      avatar: '',
      theme_id: 1,
      role: 'USER',
      status: 'NORMAL',
    },
    profile: {
      profile_id: 1001,
      user_id: 1001,
      display_name: '林透',
      title: '产品设计师',
      company: '透 TOU 科技',
      bio: '专注电子名片与 NFC 透卡，让每一次交换名片都有记忆点。',
      avatar: '',
      contacts: [
        { type: 'phone', value: '13800000000', visibility: 'click' },
        { type: 'email', value: 'lintou@tou.example', visibility: 'click' },
        { type: 'wechat', value: 'tou_lin', visibility: 'private' },
      ],
      visibility: {
        display_name: 'public',
        title: 'public',
        company: 'public',
        bio: 'public',
        avatar: 'public',
      },
      // ADR-008：名片级公开 token，创建即有
      public_token: 'MockProfileTok3nXy9Ab',
      // ADR-010：动态展示区配置（动态模板=生成艺术背景），null=未配置按默认模板渲染
      dynamic_config: { mode: 'template', template_id: 'flow-ink', decorations: [] },
      is_default: true,
      updated_at: new Date().toISOString(),
    },
    templates: [
      { template_id: 1, name: '商务经典·横版', category: 'business', theme_tag: 'business', preview_url: '/assets/templates/biz-1.png', status: 'ENABLED' },
      { template_id: 2, name: '商务简约·竖版', category: 'business', theme_tag: 'business', preview_url: '/assets/templates/biz-2.png', status: 'ENABLED' },
      { template_id: 3, name: '科技线条·深色', category: 'tech', theme_tag: 'minimal-tech', preview_url: '/assets/templates/tech-1.png', status: 'ENABLED' },
      { template_id: 4, name: '科技渐变·浅色', category: 'tech', theme_tag: 'minimal-tech', preview_url: '/assets/templates/tech-2.png', status: 'ENABLED' },
      { template_id: 5, name: '樱吹雪', category: 'anime', theme_tag: 'anime', preview_url: '/assets/templates/anime-1.png', status: 'ENABLED' },
      { template_id: 6, name: '像素勇者', category: 'anime', theme_tag: 'anime', preview_url: '/assets/templates/anime-2.png', status: 'ENABLED' },
      { template_id: 7, name: '复古波点', category: 'comic', theme_tag: 'comic', preview_url: '/assets/templates/comic-1.png', status: 'ENABLED' },
      { template_id: 8, name: '星际漫画', category: 'comic', theme_tag: 'comic', preview_url: '/assets/templates/comic-2.png', status: 'ENABLED' },
      // 动态同款（ADR-011）：与名片动态区 4 款生成艺术模板一一对应，theme_tag = 动态模板 id
      { template_id: 9, name: '流墨·动态同款', category: 'dynamic', theme_tag: 'flow-ink', preview_url: '', status: 'ENABLED' },
      { template_id: 10, name: '极光·动态同款', category: 'dynamic', theme_tag: 'aurora-wave', preview_url: '', status: 'ENABLED' },
      { template_id: 11, name: '星网·动态同款', category: 'dynamic', theme_tag: 'star-web', preview_url: '', status: 'ENABLED' },
      { template_id: 12, name: '霓虹熔岩·动态同款', category: 'dynamic', theme_tag: 'lava-neon', preview_url: '', status: 'ENABLED' },
      { template_id: 13, name: '流丝·动态同款', category: 'dynamic', theme_tag: 'silk-flow', preview_url: '', status: 'ENABLED' },
      { template_id: 14, name: '远山·动态同款', category: 'dynamic', theme_tag: 'far-mountain', preview_url: '', status: 'ENABLED' },
      { template_id: 15, name: '星轨·动态同款', category: 'dynamic', theme_tag: 'star-trail', preview_url: '', status: 'ENABLED' },
      { template_id: 16, name: '青海波·动态同款', category: 'dynamic', theme_tag: 'sea-wave', preview_url: '', status: 'ENABLED' },
    ],
    themes: [
      { theme_id: 1, code: 'business', name: '商务·海军蓝', availability: 'ENABLED' },
      { theme_id: 2, code: 'minimal-tech', name: '极简科技·冰白', availability: 'ENABLED' },
    ],
    designs: [],
    config: {
      cardUnitPrice: '39.00',
      freight: '8.00',
      aiFreeQuota: 3,
      videoEnabled: true, // ADR-009：视频名片已开放
      productionDays: 7,
    },
    orders: [],
    cards: [
      {
        card_id: 9001,
        public_token: 'Kp9Qw3ZxRt7Ym2Nf4Hj6Ds',
        card_no: 'NO00000123',
        activation_status: 'inactive',
        bound_profile_name: null,
        batch_no: 'B20261101',
        order_id: 8001,
        created_at: new Date().toISOString(),
      },
      {
        card_id: 9002,
        public_token: 'Bn4Hs8WdEy5Tu1Vc9Gk3Lm',
        card_no: 'NO00000124',
        activation_status: 'active',
        bound_profile_name: '林透',
        batch_no: 'B20261101',
        order_id: 8002,
        created_at: new Date().toISOString(),
      },
    ],
    seq: 1000,
  }
}

let db: MockDb | null = null

function loadDb(): MockDb {
  if (db) return db
  try {
    const cached = Taro.getStorageSync(DB_KEY)
    if (cached) {
      db = typeof cached === 'string' ? JSON.parse(cached) : cached
      return db as MockDb
    }
  } catch {
    // 缓存损坏则重新播种
  }
  db = seed()
  persist()
  return db
}

function persist() {
  try {
    Taro.setStorageSync(DB_KEY, JSON.stringify(db))
  } catch {
    // 存储失败不影响本次会话内演示
  }
}

function ok(data: any): ApiEnvelope<any> {
  return { code: 0, message: 'ok', data }
}

function fail(code: number, message: string): ApiEnvelope<never> {
  return { code, message, data: null as never }
}

function nextId(): number {
  const d = loadDb()
  d.seq += 1
  return d.seq
}

function now(): string {
  return new Date().toISOString()
}

/** 自动预检规则（与后端规则保持一致的最小实现） */
function runPrecheck(artwork: Artwork): PrecheckItem[] {
  const items: PrecheckItem[] = []
  const sides: { name: string; side: Artwork['front'] }[] = [
    { name: '正面', side: artwork.front },
    { name: '背面', side: artwork.back },
  ]
  let fontOk = true
  let safeOk = true
  for (const { name, side } of sides) {
    for (const layer of side.layers) {
      if (!layer.visible) continue
      if (layer.type === 'text' && (layer.fontSize || 0) < 6) {
        fontOk = false
        items.push({
          level: 'error',
          item: '最小字号',
          message: `${name}文字「${layer.content || ''}」字号 ${layer.fontSize}pt，低于 6pt 最小印刷字号`,
        })
      }
      if (
        layer.x < SAFE ||
        layer.y < SAFE ||
        layer.x + layer.w > CARD_W - SAFE ||
        layer.y + layer.h > CARD_H - SAFE
      ) {
        safeOk = false
        items.push({
          level: 'warning',
          item: '安全区越界',
          message: `${name}${layerName(layer.type)}超出 3mm 安全区，存在裁切风险`,
        })
      }
    }
  }
  if (fontOk) items.push({ level: 'pass', item: '最小字号', message: '所有文字字号 ≥ 6pt' })
  if (safeOk) items.push({ level: 'pass', item: '安全区', message: '所有图层均在 3mm 安全区内' })

  const hasQrcode = artwork.back.layers.some((l) => l.type === 'qrcode' && l.visible)
  items.push(
    hasQrcode
      ? { level: 'pass', item: '二维码', message: '背面已包含名片二维码' }
      : { level: 'warning', item: '二维码缺失', message: '背面未开启二维码图层，访客将无法扫码访问名片' }
  )
  const hasNfc = sides.some(({ side }) => side.layers.some((l) => l.type === 'nfc' && l.visible))
  items.push(
    hasNfc
      ? { level: 'pass', item: 'NFC 标记', message: '已包含 NFC 感应区标记' }
      : { level: 'warning', item: 'NFC 标记缺失', message: '建议保留 NFC 感应区标记，便于用户找准碰一碰位置' }
  )
  return items
}

function layerName(type: string): string {
  return { text: '文字', image: '图片', qrcode: '二维码', nfc: 'NFC 标记' }[type] || '图层'
}

/** 模拟支付成功后生成实体卡（ADR-008：出厂即 active 且已绑定名片，不再有 inactive 新卡） */
function genCard(orderId: number): PhysicalCard {
  const d = loadDb()
  const card: PhysicalCard = {
    card_id: nextId(),
    public_token: Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10),
    card_no: `NO${String(d.seq).padStart(8, '0')}`,
    activation_status: 'active',
    bound_profile_name: d.profile?.display_name || null,
    batch_no: null,
    order_id: orderId,
    created_at: now(),
  }
  d.cards.unshift(card)
  return card
}

interface MockRequestOptions {
  url: string
  method: string
  data?: any
  token: string
}

/** mock 路由：按 method + url 分发，模拟 150ms 网络延迟 */
export async function mockRequest<T>(options: MockRequestOptions): Promise<ApiEnvelope<T>> {
  const { url, method, data } = options
  await new Promise((r) => setTimeout(r, 150))
  const d = loadDb()

  // ---- 认证 ----
  if (url === '/auth/sms-code' && method === 'POST') {
    if (!/^1\d{10}$/.test(data?.phone || '')) return fail(400, '手机号格式不正确')
    return ok({ sent: true, devCode: '123456', hint: '开发环境验证码固定为 123456' })
  }
  if (url === '/auth/login' && method === 'POST') {
    // mock 环境验证码固定 123456
    if (data?.code !== '123456') return fail(400, '验证码错误（mock 环境固定为 123456）')
    d.user.phone = data.phone
    persist()
    return ok({ token: `mock-token-${data.phone}`, user: d.user })
  }
  if (url === '/auth/register' && method === 'POST') {
    const acc = String(data?.account || '')
    const pwd = String(data?.password || '')
    if (!ACCOUNT_RE.test(acc)) return fail(400, '账号需为手机号或邮箱')
    if (pwd.length < 8 || pwd.length > 64) return fail(400, '密码长度需 8-64 位')
    if (PHONE_RE.test(acc)) {
      d.user.phone = acc
      d.user.nickname = `用户${acc.slice(-4)}`
    } else {
      d.user.email = acc
      d.user.nickname = acc.split('@')[0]
    }
    d.mockPassword = pwd
    persist()
    return ok({ token: `mock-token-${acc}`, user: d.user })
  }
  if (url === '/auth/login-password' && method === 'POST') {
    const acc = String(data?.account || '')
    const pwd = String(data?.password || '')
    if (acc !== d.user.phone && acc !== d.user.email) return fail(400, '账号或密码错误')
    if (d.mockPassword ? pwd !== d.mockPassword : pwd.length < 8) return fail(400, '账号或密码错误')
    return ok({ token: `mock-token-${acc}`, user: d.user })
  }

  // 以下接口需要登录态
  if (!options.token) return fail(401, '未登录或登录已过期')

  // ---- 用户 ----
  if (url === '/users/me' && method === 'GET') return ok(d.user)
  if (url === '/users/me/theme' && method === 'PUT') {
    const themeId = Number(data?.theme_id)
    if (!d.themes.some((t) => t.theme_id === themeId)) return fail(404, '主题不存在或未启用')
    d.user.theme_id = themeId
    persist()
    return ok(undefined as T)
  }

  // ---- 主题 ----
  if (url === '/themes' && method === 'GET') return ok(d.themes as T)

  // ---- 名片 ----
  if (url === '/profiles/mine' && method === 'GET') return ok(d.profile as T)
  if (url === '/profiles' && method === 'POST') {
    if (!data?.display_name) return fail(400, 'display_name 不能为空')
    d.profile = {
      profile_id: nextId(),
      user_id: d.user.user_id,
      display_name: data.display_name,
      title: data.title || '',
      company: data.company || '',
      bio: data.bio || '',
      avatar: data.avatar || '',
      contacts: data.contacts || [],
      visibility: data.visibility || {},
      // ADR-008：创建即生成名片级公开 token
      public_token: Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10),
      dynamic_config: data.dynamic_config ?? null,
      is_default: !d.profile,
      updated_at: now(),
    }
    persist()
    return ok(d.profile as T)
  }
  const profileMatch = url.match(/^\/profiles\/(\w+)$/)
  if (profileMatch && method === 'PUT') {
    if (!d.profile || String(d.profile.profile_id) !== profileMatch[1]) return fail(404, '名片不存在')
    d.profile = { ...d.profile, ...data, profile_id: d.profile.profile_id, updated_at: now() }
    persist()
    return ok(d.profile as T)
  }

  // ---- 模板 ----
  if (url === '/templates' && method === 'GET') {
    const list = data?.category
      ? d.templates.filter((t) => t.category === data.category)
      : d.templates
    return ok(list as T)
  }

  // ---- 设计稿 ----
  if (url === '/designs' && method === 'POST') {
    const design: Design = {
      design_id: Number(data?.design_id) || nextId(),
      user_id: d.user.user_id,
      template_id: Number(data?.template_id) || 0,
      artwork: data?.artwork,
      proof_status: '待预检',
      reject_reason: null,
      created_at: now(),
    }
    d.designs = [...d.designs.filter((x) => x.design_id !== design.design_id), design]
    persist()
    return ok(design as T)
  }
  if (url === '/designs/precheck' && method === 'POST') {
    return ok(runPrecheck(data?.artwork) as T)
  }

  // ---- 配置（驼峰 Map，金额字符串、单位元） ----
  if (url === '/config/public' && method === 'GET') return ok(d.config as T)

  // ---- 媒体上传（mock 下实际走 api/media.ts 的短路分支，此路由仅兜底） ----
  if (url === '/media/uploads' && method === 'POST') {
    return ok({ media_id: nextId(), url: data?.url || '/uploads/mock/placeholder.png', type: data?.type || 'avatar' } as T)
  }

  // ---- 订单 ----
  if (url === '/orders' && method === 'POST') {
    // 服务端计价：金额 = cardUnitPrice x 数量 + freight（ADR-005），下单即快照
    const qty = Math.max(1, Number(data?.qty) || 1)
    const unitPrice = parseFloat(d.config.cardUnitPrice)
    const freight = parseFloat(d.config.freight)
    const amount = unitPrice * qty
    const designId = Number(data?.design_id) || 0
    const design = d.designs.find((x) => x.design_id === designId)
    const order: Order = {
      order_id: nextId(),
      order_no: `TOU${Date.now()}`,
      user_id: d.user.user_id,
      design_id: designId,
      sku: data?.sku || 'standard',
      qty,
      amount,
      freight,
      total: amount + freight,
      payment_status: '待支付',
      fulfillment_status: '待支付',
      shipping_address: data?.shipping_address,
      design_snapshot: {
        design_id: designId,
        template_id: design?.template_id || Number(data?.template_id) || 0,
        artwork: design?.artwork,
      },
      logistics_no: null,
      reject_reason: null,
      created_at: now(),
      updated_at: now(),
    }
    d.orders.unshift(order)
    persist()
    return ok(order as T)
  }
  if (url === '/orders' && method === 'GET') {
    const page = Number(data?.page) || 1
    const size = Number(data?.size) || 10
    const start = (page - 1) * size
    return ok({
      list: d.orders.slice(start, start + size),
      total: d.orders.length,
      page,
      size,
    } as T)
  }
  const orderMatch = url.match(/^\/orders\/(\w+)$/)
  if (orderMatch && method === 'GET') {
    const order = d.orders.find((o) => String(o.order_id) === orderMatch[1])
    return order ? ok(order as T) : fail(404, '订单不存在')
  }
  const payMatch = url.match(/^\/orders\/(\w+)\/mock-pay$/)
  if (payMatch && method === 'POST') {
    const order = d.orders.find((o) => String(o.order_id) === payMatch[1])
    if (!order) return fail(404, '订单不存在')
    if (order.payment_status !== '待支付') return fail(400, '订单当前状态不可支付')
    // 模拟支付成功：已支付 -> 待审核（人工预检），并生成实体卡（与 server 一致）
    order.payment_status = '已支付'
    order.fulfillment_status = '待审核'
    order.updated_at = now()
    genCard(order.order_id)
    persist()
    return ok(order as T)
  }

  // ---- 实体卡 ----
  if (url === '/cards/mine' && method === 'GET') return ok(d.cards as T)
  if (url === '/cards/lookup' && method === 'GET') {
    const card = d.cards.find((c) => c.card_no === data?.card_no)
    return card ? ok(card as T) : fail(404, '未找到该卡背编号对应的卡片')
  }
  const activateMatch = url.match(/^\/cards\/(\w+)\/activate$/)
  if (activateMatch && method === 'POST') {
    const card = d.cards.find((c) => String(c.card_id) === activateMatch[1])
    if (!card) return fail(404, '卡片不存在')
    // ADR-008：激活接口幂等保留，已激活直接成功
    if (card.activation_status === 'active') return ok(card as T)
    if (card.activation_status !== 'inactive') return fail(400, '当前卡片状态不可激活')
    if (!d.profile) return fail(400, '请先创建名片再激活卡片')
    card.activation_status = 'active'
    card.bound_profile_name = d.profile.display_name
    persist()
    return ok(card as T)
  }
  const disableMatch = url.match(/^\/cards\/(\w+)\/disable$/)
  if (disableMatch && method === 'POST') {
    const card = d.cards.find((c) => String(c.card_id) === disableMatch[1])
    if (!card) return fail(404, '卡片不存在')
    if (card.activation_status === 'lost') return fail(400, '卡片已处于挂失状态')
    card.activation_status = 'lost'
    persist()
    return ok(card as T)
  }

  return fail(404, `mock 未实现的接口: ${method} ${url}`)
}
