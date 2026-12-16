// Mock 数据层：后端未启动时提供全功能演示数据
// 内存态 + storage 持久化（演示期间刷新不丢数据）
// 接口形状与真实后端（server 端契约）保持一致：
// - 全局 SNAKE_CASE；/config/public 为驼峰 Map（金额字符串、单位元）
// - 订单为 payment_status/fulfillment_status 中文枚举 + 分页 {list,total,page,size}
// - 名片联系方式为 contacts: [{type,value,visibility}] 数组
// - V7：多名片 /profiles（含 activate）、公共信息资产 /users/me/assets、唯一主页 /users/me/homepage、名片夹 /holder/received
import Taro from '@tarojs/taro'
import {
  ApiEnvelope,
  Artwork,
  CardTemplate,
  Design,
  HomepageInfo,
  IdentityAssets,
  Order,
  PhysicalCard,
  PrecheckItem,
  ProductSku,
  Profile,
  PublicCardData,
  PublicConfig,
  ReceivedCard,
  SaveReceivedCardPayload,
  Template,
  ThemeInfo,
  User,
  VirtualPayPrepareResult,
  VirtualPayQueryResult,
} from '@/api/types'
import { resolveSkuUnitPrice } from '@/config/skus'
import { ensureLayoutItems, profileToFields } from '@/utils/cardLayout'
import { md5 } from '@/utils/md5'
import { isGridArtwork, precheckGridArtwork } from '@/utils/printGrid'

const DB_KEY = 'tou_mock_db_v2'

interface MockDb {
  user: User
  /** 密码注册账号的演示密码（仅 mock 环境内存/存储，不对齐真实后端） */
  mockPassword?: string
  /** 微信 openid → 演示用户 ID 映射（与后端 dev mock 规则一致：mock_ + md5(code) 前 16 位） */
  wechat_openids: Record<string, number>
  /** 当前使用名片（与 profiles 中 is_active=true 的记录保持同步） */
  profile: Profile | null
  profiles: Profile[]
  assets: IdentityAssets
  received: ReceivedCard[]
  templates: Template[]
  card_templates: CardTemplate[]
  themes: ThemeInfo[]
  designs: Design[]
  config: PublicConfig
  orders: Order[]
  cards: PhysicalCard[]
  /** 虚拟支付订单（out_trade_no -> 订单记录，基础 mock 恒为未支付） */
  virtual_orders: Record<string, { out_trade_no: string; sku_id: string; paid: boolean; created_at: string }>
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

function randomToken(): string {
  return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10)
}

function makeSeedProfile(userId: number): Profile {
  return {
    profile_id: 1001,
    user_id: userId,
    display_name: '林澈',
    title: '产品设计师',
    company: '碰头科技',
    bio: '专注信息资产与多名片设计，让每一次碰头都有记忆点。',
    avatar: '',
    contacts: [
      { type: 'phone', value: '13800000000', visibility: 'click' },
      { type: 'email', value: 'linche@pengtou.example', visibility: 'click' },
      { type: 'wechat', value: 'pengtou_lin', visibility: 'private' },
    ],
    visibility: {
      display_name: 'public',
      title: 'public',
      company: 'public',
      bio: 'public',
      avatar: 'public',
    },
    public_token: 'MockProfileTok3nXy9Ab',
    dynamic_config: { mode: 'template', template_id: 'flow-ink', decorations: [] },
    is_default: true,
    is_active: true,
    orientation: 'portrait',
    layout_mode: 'free',
    layout_preset: 'editorial',
    theme_key: 'flow',
    surface_config: { style: 'frosted', strength: 30 },
    layout_items: ensureLayoutItems('editorial', [], 'portrait'),
    avatar_config: { visible: true, position: 'tl' },
    show_prefixes: false,
    share_fields: ['name', 'role'],
    back_art: null,
    updated_at: new Date().toISOString(),
  }
}

function seed(): MockDb {
  const profile = makeSeedProfile(1001)
  return {
    user: {
      user_id: 1001,
      phone: '13800000000',
      nickname: '碰头用户',
      avatar: '',
      theme_id: 1,
      theme_code: 'glass-day',
      public_token: 'MockUserToken9Ab3Cd4Ef',
      role: 'USER',
      status: 'NORMAL',
      member_type: null,
      member_since: null,
      member_expire_at: null,
      is_member: false,
    },
    wechat_openids: {},
    profile,
    profiles: [profile],
    assets: {
      name: profile.display_name,
      role: profile.title,
      org: profile.company,
      bio: profile.bio,
      phone: '13800000000',
      wechat: 'pengtou_lin',
      email: 'linche@pengtou.example',
      douyin: '',
      red: '',
      website: 'https://pengtou.example',
      avatar: '',
      brand_logo: '',
    },
    received: [
      {
        id: 3001,
        owner_user_id: 1001,
        source_user_id: 2002,
        source_token: 'MockReceivedTok8Kp2Lm',
        share_id: 'share-demo-001',
        snapshot: {
          name: '陈屿',
          role: '品牌主理人',
          org: '屿光工作室',
          bio: '用一张名片记录每次灵感碰头。',
          phone: '13911112222',
          wechat: 'chenyu_studio',
          email: 'hello@yuguang.example',
          website: 'https://yuguang.example',
        },
        created_at: new Date().toISOString(),
      },
    ],
    templates: [
      { template_id: 1, name: '简约理性·横版', category: 'business', theme_tag: 'glass-day', preview_url: '/assets/templates/biz-1.png', status: 'ENABLED' },
      { template_id: 2, name: '经典居中·竖版', category: 'business', theme_tag: 'glass-day', preview_url: '/assets/templates/biz-2.png', status: 'ENABLED' },
      { template_id: 3, name: '几何科技·深色', category: 'tech', theme_tag: 'glass-night', preview_url: '/assets/templates/tech-1.png', status: 'ENABLED' },
      { template_id: 4, name: '几何科技·浅色', category: 'tech', theme_tag: 'glass-day', preview_url: '/assets/templates/tech-2.png', status: 'ENABLED' },
      { template_id: 5, name: '樱吹雪', category: 'anime', theme_tag: 'anime', preview_url: '/assets/templates/anime-1.png', status: 'ENABLED' },
      { template_id: 6, name: '像素勇者', category: 'anime', theme_tag: 'anime', preview_url: '/assets/templates/anime-2.png', status: 'ENABLED' },
      { template_id: 7, name: '复古波点', category: 'comic', theme_tag: 'comic', preview_url: '/assets/templates/comic-1.png', status: 'ENABLED' },
      { template_id: 8, name: '星际漫画', category: 'comic', theme_tag: 'comic', preview_url: '/assets/templates/comic-2.png', status: 'ENABLED' },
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
      { theme_id: 1, code: 'glass-day', name: '清透白昼', availability: 'ENABLED' },
      { theme_id: 2, code: 'glass-night', name: '深邃夜幕', availability: 'ENABLED' },
      { theme_id: 3, code: 'member-day', name: '珍珠会员', availability: 'ENABLED' },
      { theme_id: 4, code: 'member-night', name: '烟晶会员', availability: 'ENABLED' },
    ],
    designs: [],
    card_templates: [
      {
        id: 'tpl_seed_minimal',
        name: '极简留白',
        layout_preset: 'minimal',
        layout_mode: 'free',
        theme_key: 'mountain',
        surface_config: { style: 'frosted', strength: 25 },
        layout_items: ensureLayoutItems('minimal', [], 'portrait'),
        avatar_config: { visible: true, position: 'tr' },
        show_prefixes: false,
        created_at: now(),
      },
      {
        id: 'tpl_seed_editorial',
        name: '编辑大字',
        layout_preset: 'editorial',
        layout_mode: 'grid',
        theme_key: 'coralGlow',
        surface_config: { style: 'motion', strength: 40 },
        layout_items: ensureLayoutItems('editorial', [], 'portrait'),
        avatar_config: { visible: true, position: 'tl' },
        show_prefixes: true,
        created_at: now(),
      },
    ],
    config: {
      cardUnitPrice: '39.00',
      freight: '8.00',
      aiFreeQuota: 3,
      videoEnabled: true,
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
        bound_profile_name: profile.display_name,
        batch_no: 'B20261101',
        order_id: 8002,
        created_at: new Date().toISOString(),
      },
    ],
    virtual_orders: {},
    seq: 3001,
  }
}

let db: MockDb | null = null

function normalizeProfile(p: Profile, userId: number, isActive: boolean): Profile {
  return {
    ...p,
    user_id: p.user_id || userId,
    contacts: p.contacts || [],
    visibility: p.visibility || {},
    is_default: p.is_default ?? isActive,
    is_active: p.is_active ?? isActive,
    orientation: p.orientation || 'portrait',
    layout_mode: p.layout_mode || 'free',
    layout_preset: p.layout_preset || 'editorial',
    theme_key: p.theme_key || 'flow',
    surface_config: p.surface_config ?? { style: 'frosted', strength: 30 },
    layout_items: p.layout_items || [],
    avatar_config: p.avatar_config ?? { visible: true, position: 'tl' },
    show_prefixes: p.show_prefixes ?? false,
    share_fields: p.share_fields || ['name', 'role'],
    back_art: p.back_art ?? null,
    updated_at: p.updated_at || new Date().toISOString(),
  }
}

/** 兼容旧版 tou_mock_db_v2 缓存：补齐 V7 字段与集合 */
function normalizeDb(raw: any): MockDb {
  const fresh = seed()
  const d: MockDb = { ...fresh, ...raw }
  d.user = {
    ...fresh.user,
    ...raw.user,
    theme_code: raw.user?.theme_code || 'glass-day',
    public_token: raw.user?.public_token || fresh.user.public_token,
    member_type: raw.user?.member_type ?? null,
    member_since: raw.user?.member_since ?? null,
    member_expire_at: raw.user?.member_expire_at ?? null,
    is_member: raw.user?.is_member ?? false,
  }
  d.wechat_openids = raw.wechat_openids || {}
  d.virtual_orders = raw.virtual_orders || {}

  const sourceList: Profile[] = Array.isArray(raw.profiles)
    ? raw.profiles
    : raw.profile
      ? [raw.profile]
      : fresh.profiles
  let profiles = sourceList.map((p) => normalizeProfile(p, d.user.user_id, !!p.is_default))
  if (profiles.length > 0 && !profiles.some((p) => p.is_active)) {
    profiles = profiles.map((p, idx) => ({ ...p, is_active: idx === 0, is_default: idx === 0 }))
  }
  d.profiles = profiles
  d.profile = profiles.find((p) => p.is_active) || null

  if (raw.assets) {
    d.assets = { ...fresh.assets, ...raw.assets }
  } else if (d.profile) {
    d.assets = {
      ...fresh.assets,
      name: d.profile.display_name,
      role: d.profile.title,
      org: d.profile.company,
      bio: d.profile.bio,
      avatar: d.profile.avatar || '',
      email: d.profile.contacts?.find((c) => c.type === 'email')?.value || '',
      wechat: d.profile.contacts?.find((c) => c.type === 'wechat')?.value || '',
    }
  }

  d.received = Array.isArray(raw.received) ? raw.received : fresh.received
  d.card_templates = Array.isArray(raw.card_templates) ? raw.card_templates : []

  const mergedThemes = [...(raw.themes || [])]
  for (const t of fresh.themes) {
    if (!mergedThemes.some((x) => x.code === t.code)) mergedThemes.push(t)
  }
  d.themes = mergedThemes
  if (typeof d.seq !== 'number' || d.seq < 3001) d.seq = 3001
  return d
}

function loadDb(): MockDb {
  if (db) return db
  try {
    const cached = Taro.getStorageSync(DB_KEY)
    if (cached) {
      const parsed = typeof cached === 'string' ? JSON.parse(cached) : cached
      db = normalizeDb(parsed)
      return db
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

function setActiveProfile(d: MockDb, profileId: number) {
  d.profiles = d.profiles.map((p) => ({
    ...p,
    is_active: p.profile_id === profileId,
    is_default: p.profile_id === profileId,
  }))
  d.profile = d.profiles.find((p) => p.profile_id === profileId) || null
}

function assetsToProfileFields(assets: IdentityAssets): Partial<Profile> {
  return {
    display_name: assets.name,
    title: assets.role,
    company: assets.org,
    bio: assets.bio,
    avatar: assets.avatar,
    contacts: [
      ...(assets.phone ? [{ type: 'phone', value: assets.phone, visibility: 'click' as const }] : []),
      ...(assets.email ? [{ type: 'email', value: assets.email, visibility: 'click' as const }] : []),
      ...(assets.wechat ? [{ type: 'wechat', value: assets.wechat, visibility: 'private' as const }] : []),
    ],
  }
}

/** 自动预检规则：网格模式与后端 V7 规则一致，自由图层沿用 mm 安全区/最小字号规则 */
function runPrecheck(artwork: Artwork): PrecheckItem[] {
  const d = loadDb()
  if (isGridArtwork(artwork)) {
    return precheckGridArtwork(artwork, d.assets)
  }
  const items: PrecheckItem[] = []
  const sides: { name: string; side: import('@/api/types').DesignSide }[] = [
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

/** 模拟支付成功后生成实体卡（出厂即 active 且已绑定名片） */
function genCard(orderId: number): PhysicalCard {
  const d = loadDb()
  const card: PhysicalCard = {
    card_id: nextId(),
    public_token: randomToken(),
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

/** 模拟 GET /api/p/{token}：三级解析（实体卡 → 用户唯一主页 → 名片 token）并按 share_fields 过滤 */
function buildPublicCardData(d: MockDb, token: string): PublicCardData | null {
  let profile: Profile | null | undefined
  let cardStatus = 'ACTIVE'
  const physical = d.cards.find((c) => c.public_token === token)
  if (physical) {
    cardStatus = physical.activation_status === 'active' ? 'ACTIVE' : physical.activation_status === 'lost' ? 'LOST' : 'INACTIVE'
    profile = d.profile || d.profiles[0] || null
  } else if (d.user.public_token === token) {
    profile = d.profile || d.profiles[0] || null
  } else {
    profile = d.profiles.find((p) => p.public_token === token) || null
  }
  if (!profile) return null

  const allFields = profileToFields(profile, d.assets)
  const rawShare = Array.isArray(profile.share_fields) && profile.share_fields.length > 0
    ? profile.share_fields
    : ['name', 'role']
  const allowed = new Set(rawShare)
  const isPublic = (key: string) =>
    allowed.has(key) && profile!.visibility?.[key] !== 'private' && Boolean(allFields[key])

  const contacts = (profile.contacts || []).filter(
    (c) => c.visibility !== 'private' && allowed.has(c.type)
  )
  const shareFields = rawShare.filter((key) => isPublic(key))

  return {
    profile: {
      displayName: isPublic('name') ? allFields.name : null,
      name: isPublic('name') ? allFields.name : null,
      title: isPublic('role') ? allFields.role : null,
      role: isPublic('role') ? allFields.role : null,
      company: isPublic('org') ? allFields.org : null,
      org: isPublic('org') ? allFields.org : null,
      bio: isPublic('bio') ? allFields.bio : null,
      avatar: isPublic('avatar') ? profile.avatar : null,
      contacts,
    },
    cardStatus,
    themeToken: { name: d.user.theme_code || 'glass-day', vars: {} },
    dynamicConfig: profile.dynamic_config || null,
    orientation: profile.orientation || 'portrait',
    layoutMode: profile.layout_mode || 'free',
    layoutPreset: profile.layout_preset || 'oversized',
    themeKey: profile.theme_key || 'flow',
    surfaceConfig: profile.surface_config || { style: 'frosted', strength: 30 },
    layoutItems: profile.layout_items || [],
    avatarConfig: profile.avatar_config || { visible: true, position: 'tl' },
    showPrefixes: !!profile.show_prefixes,
    backArt: profile.back_art || null,
    ownerUserToken: d.user.public_token || null,
    shareFields,
  }
}

/** 实体碰头卡 SKU：单价跟随当前 mock 配置的 cardUnitPrice */
function buildPhysicalCardSkus(d: MockDb): ProductSku[] {
  return [
    {
      sku_id: 'pvc-clear',
      name: '透明 PVC 碰头卡',
      category: 'physical_card',
      spec: '0.76mm 透明基材',
      description: '高透轻盈，色彩通透',
      unit_price: d.config.cardUnitPrice,
      chip_type: 'NTAG213',
      status: 'ENABLED',
      sort: 1,
    },
    {
      sku_id: 'pvc-frost',
      name: '磨砂半透碰头卡',
      category: 'physical_card',
      spec: '0.76mm 磨砂半透基材',
      description: '细腻磨砂质感，不易留指纹',
      unit_price: d.config.cardUnitPrice,
      chip_type: 'NTAG213',
      status: 'ENABLED',
      sort: 2,
    },
    {
      sku_id: 'metal-core',
      name: '金属芯碰头卡',
      category: 'physical_card',
      spec: '金属夹层 + 透明覆面',
      description: '挺括有分量，商务质感',
      unit_price: d.config.cardUnitPrice,
      chip_type: 'NTAG216',
      status: 'ENABLED',
      sort: 3,
    },
  ]
}

/** 会员虚拟商品 SKU（微信米大师道具 memberForever） */
function buildMembershipSkus(): ProductSku[] {
  return [
    {
      sku_id: 'memberForever',
      name: '终生会员',
      category: 'membership',
      spec: '终身有效 · 代表作/视频/专属模板',
      description: '一次开通，终身享受碰头会员权益',
      unit_price: '0.10',
      virtual_product_id: 'memberForever',
      status: 'ENABLED',
      sort: 1,
    },
  ]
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
  if (url === '/auth/wechat' && method === 'POST') {
    const code = String(data?.code || '').trim()
    if (!code) return fail(400, 'code 不能为空')
    // 与后端 dev mock 规则一致：mock_ + md5(code) 前 16 位作为 openid，映射到固定演示用户
    const openid = `mock_${md5(code).substring(0, 16)}`
    d.wechat_openids[openid] = d.user.user_id
    persist()
    return ok({ token: `mock-wechat-${openid}`, user: d.user })
  }

  // ---- 公开解析（匿名可访问） ----
  const publicMatch = url.match(/^\/p\/([^/?#]+)$/)
  if (publicMatch && method === 'GET') {
    const token = decodeURIComponent(publicMatch[1])
    if (token === 'lost' || token === 'inactive') {
      return ok({ ...buildPublicCardData(d, d.user.public_token!), cardStatus: token === 'lost' ? 'LOST' : 'INACTIVE' } as T)
    }
    const cardData = buildPublicCardData(d, token)
    if (!cardData) return fail(404, '卡片不存在或链接已失效')
    return ok(cardData as T)
  }

  // ---- 商品 SKU（匿名可访问，实体卡单价跟随 mock cardUnitPrice） ----
  if (url === '/products/skus' && method === 'GET') {
    const category = data?.category || 'physical_card'
    const allSkus = [...buildPhysicalCardSkus(d), ...buildMembershipSkus()]
    return ok(allSkus.filter((s) => s.category === category) as T)
  }

  // 以下接口需要登录态
  if (!options.token) return fail(401, '未登录或登录已过期')

  // ---- 虚拟支付 ----
  if (url === '/pay/virtual/prepare' && method === 'POST') {
    const skuId = String(data?.sku_id || '')
    const code = String(data?.code || '')
    const sku = buildMembershipSkus().find((s) => s.sku_id === skuId && s.status === 'ENABLED')
    if (!sku) return fail(404, '会员商品不存在或已下架')
    if (!code) return fail(400, 'code 不能为空')
    if (d.user.is_member && d.user.member_type === 'forever') {
      return fail(400, '您已是终生会员，无需重复开通')
    }
    const outTradeNo = `MOCKVIRT${Date.now()}${Math.floor(Math.random() * 1000)}`
    d.virtual_orders[outTradeNo] = { out_trade_no: outTradeNo, sku_id: skuId, paid: false, created_at: now() }
    persist()
    const result: VirtualPayPrepareResult = {
      out_trade_no: outTradeNo,
      sign_data: JSON.stringify({
        offerId: 'mock_offer',
        buyQuantity: 1,
        env: 1,
        currencyType: 'CNY',
        productId: sku.virtual_product_id || sku.sku_id,
        goodsPrice: Math.round(resolveSkuUnitPrice(sku) * 100),
        outTradeNo,
        attach: 'mock',
      }),
      pay_sig: 'mock_pay_sig',
      signature: 'mock_signature',
      mode: 'short_series_goods',
    }
    return ok(result as T)
  }
  if (url === '/pay/virtual/query' && method === 'POST') {
    const outTradeNo = String(data?.out_trade_no || '')
    const order = d.virtual_orders[outTradeNo]
    if (!order) return fail(404, '虚拟支付订单不存在')
    const result: VirtualPayQueryResult = {
      out_trade_no: outTradeNo,
      status: order.paid ? 'PAID' : 'CREATED',
      paid: order.paid,
      member_type: d.user.member_type ?? null,
      member_expire_at: d.user.member_expire_at ?? null,
      is_member: !!d.user.is_member,
    }
    return ok(result as T)
  }

  // ---- 用户 ----
  if (url === '/users/me' && method === 'GET') return ok(d.user)
  if (url === '/users/me/theme' && method === 'PUT') {
    const themeCode = String(data?.theme_code || d.themes.find((t) => t.theme_id === Number(data?.theme_id))?.code || '')
    const theme = d.themes.find((t) => t.code === themeCode && t.availability === 'ENABLED')
    if (!theme) return fail(404, '主题不存在或未启用')
    d.user.theme_id = theme.theme_id
    d.user.theme_code = theme.code
    persist()
    return ok(undefined as T)
  }
  if (url === '/users/me/assets' && method === 'GET') return ok(d.assets)
  if (url === '/users/me/assets' && method === 'PUT') {
    d.assets = { ...d.assets, ...data }
    if (d.profile) {
      d.profile = {
        ...d.profile,
        ...assetsToProfileFields(d.assets),
        updated_at: now(),
      }
      d.profiles = d.profiles.map((p) => (p.profile_id === d.profile!.profile_id ? d.profile! : p))
    }
    persist()
    return ok(d.assets)
  }
  if (url === '/users/me/homepage' && method === 'GET') {
    const configured = process.env.TARO_APP_SHARE_BASE
    const base = (configured
      ? configured.replace(/\/+$/, '').replace(/\/(u|c)$/, '')
      : process.env.NODE_ENV === 'production'
        ? 'https://comedyclaw.cn/tou'
        : 'http://localhost:5173'
    ).replace(/\/+$/, '')
    const info: HomepageInfo = {
      public_token: d.user.public_token!,
      path: `/u/${d.user.public_token}`,
      url: `${base}/u/${d.user.public_token}`,
      profile_id: d.profile?.profile_id ?? null,
    }
    return ok(info)
  }

  // ---- 主题 ----
  if (url === '/themes' && method === 'GET') return ok(d.themes as T)

  // ---- 我的名片模板（本地存储） ----
  if (url === '/card-templates' && method === 'GET') {
    const list = [...d.card_templates].sort((a, b) => b.created_at.localeCompare(a.created_at))
    return ok(list as T)
  }
  if (url === '/card-templates' && method === 'POST') {
    const name = String(data?.name || '').trim()
    if (!name) return fail(400, '模板名称不能为空')
    const tpl: CardTemplate = {
      id: data?.id || `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      layout_preset: data?.layout_preset || 'oversized',
      layout_mode: data?.layout_mode || 'free',
      theme_key: data?.theme_key || 'flow',
      surface_config: data?.surface_config ?? { style: 'frosted', strength: 30 },
      layout_items: Array.isArray(data?.layout_items) ? data.layout_items : [],
      avatar_config: data?.avatar_config ?? { visible: true, position: 'tl' },
      show_prefixes: !!data?.show_prefixes,
      created_at: now(),
    }
    d.card_templates = [tpl, ...d.card_templates.filter((item) => item.id !== tpl.id)]
    persist()
    return ok(tpl as T)
  }
  const cardTemplateMatch = url.match(/^\/card-templates\/([\w-]+)$/)
  if (cardTemplateMatch && method === 'DELETE') {
    d.card_templates = d.card_templates.filter((item) => item.id !== cardTemplateMatch[1])
    persist()
    return ok(undefined as T)
  }

  // ---- 多名片 ----
  if (url === '/profiles/mine' && method === 'GET') return ok(d.profile as T)
  if (url === '/profiles' && method === 'GET') return ok(d.profiles as T)
  if (url === '/profiles' && method === 'POST') {
    const name = data?.display_name || d.assets.name
    if (!name) return fail(400, 'display_name 不能为空')
    const shouldActivate = d.profiles.length === 0 || !!data?.is_active
    const profile: Profile = normalizeProfile(
      {
        ...assetsToProfileFields(d.assets),
        ...data,
        profile_id: nextId(),
        user_id: d.user.user_id,
        display_name: name,
        title: data.title ?? d.assets.role,
        company: data.company ?? d.assets.org,
        bio: data.bio ?? d.assets.bio,
        avatar: data.avatar ?? d.assets.avatar,
        contacts: data.contacts || assetsToProfileFields(d.assets).contacts || [],
        visibility: data.visibility || { display_name: 'public', title: 'public', company: 'public', bio: 'public', avatar: 'public' },
        public_token: randomToken(),
        dynamic_config: data.dynamic_config ?? { mode: 'template', template_id: 'flow-ink', decorations: [] },
        is_default: shouldActivate,
        is_active: shouldActivate,
        updated_at: now(),
      },
      d.user.user_id,
      shouldActivate
    )
    d.profiles.push(profile)
    if (shouldActivate) setActiveProfile(d, profile.profile_id)
    persist()
    return ok(profile as T)
  }

  const profileActivateMatch = url.match(/^\/profiles\/(\w+)\/activate$/)
  if (profileActivateMatch && method === 'POST') {
    const id = Number(profileActivateMatch[1])
    const target = d.profiles.find((p) => p.profile_id === id)
    if (!target) return fail(404, '名片不存在')
    setActiveProfile(d, id)
    persist()
    return ok(d.profile as T)
  }

  const profileMatch = url.match(/^\/profiles\/(\w+)$/)
  if (profileMatch && method === 'PUT') {
    const id = Number(profileMatch[1])
    const idx = d.profiles.findIndex((p) => p.profile_id === id)
    if (idx < 0) return fail(404, '名片不存在')
    const updated = normalizeProfile(
      { ...d.profiles[idx], ...data, profile_id: id, updated_at: now() },
      d.user.user_id,
      !!d.profiles[idx].is_active
    )
    d.profiles[idx] = updated
    if (updated.is_active) d.profile = updated
    persist()
    return ok(updated as T)
  }
  if (profileMatch && method === 'DELETE') {
    const id = Number(profileMatch[1])
    const target = d.profiles.find((p) => p.profile_id === id)
    if (!target) return fail(404, '名片不存在')
    d.profiles = d.profiles.filter((p) => p.profile_id !== id)
    if (target.is_active) {
      if (d.profiles.length > 0) {
        setActiveProfile(d, d.profiles[0].profile_id)
      } else {
        d.profile = null
      }
    }
    persist()
    return ok(undefined as T)
  }

  // ---- 名片夹（收卡） ----
  if (url === '/holder/received' && method === 'GET') return ok(d.received as T)
  if (url === '/holder/received' && method === 'POST') {
    const payload: SaveReceivedCardPayload = data || {}
    const token = String(payload.token || payload.source_token || '').trim()
    if (!token) return fail(400, 'token 不能为空')
    const shareId = payload.share_id || null
    const publicData = buildPublicCardData(d, token)
    if (!publicData && !payload.snapshot) return fail(404, '卡片不存在或链接已失效')
    const snapshot = publicData || payload.snapshot!
    const existing = d.received.find((c) => c.source_token === token)
    if (existing) {
      existing.snapshot = snapshot
      existing.source_user_id = publicData?.ownerUserToken === d.user.public_token ? d.user.user_id : existing.source_user_id
      persist()
      return ok(existing as T)
    }
    const card: ReceivedCard = {
      id: nextId(),
      owner_user_id: d.user.user_id,
      source_user_id: publicData?.ownerUserToken === d.user.public_token ? d.user.user_id : null,
      source_token: token,
      share_id: shareId,
      snapshot,
      created_at: now(),
    }
    d.received.unshift(card)
    persist()
    return ok(card as T)
  }
  const receivedMatch = url.match(/^\/holder\/received\/(\w+)$/)
  if (receivedMatch && method === 'DELETE') {
    const id = Number(receivedMatch[1])
    if (!d.received.some((c) => c.id === id)) return fail(404, '收卡记录不存在')
    d.received = d.received.filter((c) => c.id !== id)
    persist()
    return ok(undefined as T)
  }

  // ---- 模板 ----
  if (url === '/templates' && method === 'GET') {
    const list = data?.category
      ? d.templates.filter((t) => t.category === data.category)
      : d.templates
    return ok(list as T)
  }

  // ---- 设计稿 ----
  if (url === '/designs' && method === 'GET') {
    const list = d.designs
      .filter((x) => x.user_id === d.user.user_id)
      .sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at))
    return ok(list as T)
  }
  if (url === '/designs' && method === 'POST') {
    const prev = d.designs.find((x) => x.design_id === Number(data?.design_id))
    const design: Design = {
      design_id: prev?.design_id || nextId(),
      user_id: d.user.user_id,
      template_id: Number(data?.template_id) || 0,
      artwork: data?.artwork,
      proof_status: '待预检',
      reject_reason: null,
      created_at: prev?.created_at || now(),
      updated_at: now(),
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

  // ---- 媒体上传 ----
  if (url === '/media/uploads' && method === 'POST') {
    return ok({ media_id: nextId(), url: data?.url || '/uploads/mock/placeholder.png', type: data?.type || 'avatar' } as T)
  }

  // ---- 订单 ----
  if (url === '/orders' && method === 'POST') {
    const qty = Math.min(9999, Math.max(1, Number(data?.qty) || 1))
    const skuId = data?.sku || 'pvc-clear'
    const sku = buildPhysicalCardSkus(d).find((s) => s.sku_id === skuId)
    const unitPrice = resolveSkuUnitPrice(sku, d.config.cardUnitPrice)
    const freight = parseFloat(d.config.freight)
    const amount = Math.round(unitPrice * qty * 100) / 100
    const designId = Number(data?.design_id) || 0
    const design = d.designs.find((x) => x.design_id === designId)
    const order: Order = {
      order_id: nextId(),
      order_no: `PT${Date.now()}`,
      user_id: d.user.user_id,
      design_id: designId,
      sku: skuId,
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
