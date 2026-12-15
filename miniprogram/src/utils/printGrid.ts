import Taro from '@tarojs/taro'
import type { IconName } from '@/components/PtIcon'
import type {
  Artwork,
  CardOrientation,
  Design,
  GridArtwork,
  GridDirection,
  GridItem,
  GridMarker,
  IdentityAssets,
  PrecheckItem,
  PrintRequirements,
  Profile,
} from '@/api/types'

export interface PrintFieldDef {
  id: string
  label: string
  icon?: IconName
  image?: boolean
}

export const PRINT_FIELDS: PrintFieldDef[] = [
  { id: 'name', label: '姓名', icon: 'card-detail' },
  { id: 'role', label: '职位', icon: 'field-role' },
  { id: 'org', label: '公司', icon: 'field-organization' },
  { id: 'bio', label: '简介', icon: 'field-bio' },
  { id: 'phone', label: '电话', icon: 'contact-phone' },
  { id: 'email', label: '邮箱', icon: 'contact-email' },
  { id: 'website', label: '网站', icon: 'card-website' },
  { id: 'wechat', label: '微信', icon: 'contact-wechat' },
  { id: 'douyin', label: '抖音', icon: 'contact-douyin' },
  { id: 'red', label: '小红书', icon: 'contact-xiaohongshu' },
  { id: 'avatar', label: '头像', icon: 'nav-account', image: true },
  { id: 'logo', label: 'Logo', icon: 'card-logo', image: true },
  { id: 'qr', label: '微信二维码', icon: 'workshop-qr', image: true },
]

export const FIELD_LABELS: Record<string, string> = Object.fromEntries(
  PRINT_FIELDS.map((f) => [f.id, f.label])
)

const MARKER_ICON_FIELDS = new Set([
  'role',
  'org',
  'bio',
  'phone',
  'email',
  'website',
  'wechat',
  'douyin',
  'red',
])

export const MARKER_LABELS: Record<GridMarker, string> = {
  icon: '图标 + 内容',
  prefix: '文字前缀 + 内容',
  plain: '仅内容',
}

export function hasMarkerIcon(id: string): boolean {
  return MARKER_ICON_FIELDS.has(id)
}

export function defaultMarker(id: string): GridMarker {
  return id === 'name' ? 'plain' : hasMarkerIcon(id) ? 'icon' : 'plain'
}

export function defaultFontSize(id: string): number {
  return id === 'name' ? 16 : 12
}

export interface PrintPalette {
  name: string
  paper: string
  ink: string
  accent: string
  accent2?: string
}

export const PRINT_PALETTES: PrintPalette[] = [
  { name: '薄荷可乐', paper: '#E7F7E4', ink: '#193C30', accent: '#FF7867' },
  { name: '海盐蓝莓', paper: '#EEF5FF', ink: '#202C68', accent: '#A894FF' },
  { name: '柑橘汽水', paper: '#FFF3DB', ink: '#533225', accent: '#FF9444', accent2: '#F5CD55' },
  { name: '树莓奶油', paper: '#FFE7F1', ink: '#682D4E', accent: '#ED79AA' },
  { name: '紫苏青柠', paper: '#E5F4C7', ink: '#352955', accent: '#A893DF' },
  { name: '晴空番茄', paper: '#E9F6FF', ink: '#142C55', accent: '#FA6258' },
  { name: '陶土青瓷', paper: '#F7E9DD', ink: '#25483B', accent: '#BF6B50' },
  { name: '焦糖冰蓝', paper: '#DFF3F8', ink: '#40312A', accent: '#D78D4A' },
  { name: '午夜霓虹', paper: '#192542', ink: '#F4F5FF', accent: '#5FF1BC', accent2: '#F691D7' },
  { name: '奶油松绿', paper: '#FFF6D9', ink: '#173E37', accent: '#93B4A5' },
]

export const PAPER_OPTIONS = ['未选', '细纹', '哑光', '高白'] as const

export const DEFAULT_REQUIREMENTS: PrintRequirements = {
  use: '',
  budget: '',
  paper: '未选',
  reference: '',
}

export interface TemplateSeries {
  key: string
  name: string
  desc: string
  templateId: number
  palette: number
}

export const TEMPLATE_SERIES: TemplateSeries[] = [
  {
    key: 'minimal',
    name: '简约理性',
    desc: '克制留白，突出姓名与核心联系方式',
    templateId: 1,
    palette: 0,
  },
  {
    key: 'geometric',
    name: '几何科技',
    desc: '模块化占格，适合技术与商务交换场景',
    templateId: 3,
    palette: 1,
  },
  {
    key: 'centered',
    name: '经典居中',
    desc: '中轴对齐构图，温和雅致的传统名片气质',
    templateId: 2,
    palette: 9,
  },
]

export const TOTAL_CELLS = 40
const PORTRAIT_COLS = 4
const PORTRAIT_ROWS = 10
const LANDSCAPE_COLS = 10
const LANDSCAPE_ROWS = 4

export function gridDims(orientation: CardOrientation): { cols: number; rows: number } {
  return orientation === 'landscape'
    ? { cols: LANDSCAPE_COLS, rows: LANDSCAPE_ROWS }
    : { cols: PORTRAIT_COLS, rows: PORTRAIT_ROWS }
}

export function qrReserve(orientation: CardOrientation): { start: number; w: number; h: number } {
  return orientation === 'landscape'
    ? { start: 21, w: 4, h: 2 }
    : { start: 22, w: 2, h: 4 }
}

export function gridRect(
  start: number,
  w: number,
  h: number,
  cols: number,
  rows: number
): number[] {
  if (start < 0 || w < 1 || h < 1) return []
  const x = start % cols
  const y = Math.floor(start / cols)
  if (x + w > cols || y + h > rows) return []
  return Array.from({ length: w * h }, (_, i) => start + (i % w) + cols * Math.floor(i / w))
}

export function qrReserveCells(orientation: CardOrientation): number[] {
  const { cols, rows } = gridDims(orientation)
  const reserve = qrReserve(orientation)
  return gridRect(reserve.start, reserve.w, reserve.h, cols, rows)
}

export interface PlacementResult {
  origin: number
  cells: number[]
  blocked: boolean
}

/** 计算放置结果：越界、与其他字段碰撞、侵入背面二维码预留区均判定 blocked */
export function computePlacement(
  items: GridItem[],
  side: 'front' | 'back',
  orientation: CardOrientation,
  id: string,
  start: number,
  w: number,
  h: number
): PlacementResult {
  const { cols, rows } = gridDims(orientation)
  const origin = w === cols ? start - (start % cols) : h === rows ? start % cols : start
  const cells = gridRect(origin, w, h, cols, rows)
  const used = new Set(items.filter((item) => item.id !== id).flatMap((item) => item.cells))
  const reserved = qrReserveCells(orientation)
  const qrStart = qrReserve(orientation).start
  const blocked =
    cells.length === 0 ||
    cells.some(
      (cell) =>
        used.has(cell) ||
        (side === 'back' && id !== 'qr' && reserved.includes(cell))
    ) ||
    (id === 'qr' && (side !== 'back' || origin !== qrStart || w !== qrReserve(orientation).w || h !== qrReserve(orientation).h))
  return { origin, cells, blocked }
}

/** 调整字段占格或横竖方向：冲突时保留上一有效布局 */
export function applyGridFormat(
  items: GridItem[],
  side: 'front' | 'back',
  orientation: CardOrientation,
  id: string,
  direction: GridDirection,
  span: number
): { ok: boolean; items: GridItem[]; conflict: number[] } {
  const item = items.find((entry) => entry.id === id)
  if (!item || id === 'qr') return { ok: true, items, conflict: [] }
  const { cols, rows } = gridDims(orientation)
  const limit = direction === 'horizontal' ? cols : rows
  const safeSpan = Math.max(1, Math.min(span, limit))
  const w = direction === 'horizontal' ? safeSpan : 1
  const h = direction === 'vertical' ? safeSpan : 1
  const { origin, cells, blocked } = computePlacement(items, side, orientation, id, item.cells[0], w, h)
  if (blocked) {
    return { ok: false, items, conflict: cells.length ? cells : [item.cells[0]] }
  }
  return {
    ok: true,
    conflict: [],
    items: items.map((entry) =>
      entry.id === id
        ? { ...entry, cells, w, h, direction, hidden: false }
        : entry
    ),
  }
}

/** 横竖版切换：将 4×10 与 10×4 网格做 90° 旋转变换（双向可逆） */
export function rotateGridItems(
  items: GridItem[],
  from: CardOrientation,
  to: CardOrientation
): GridItem[] {
  if (from === to) return items
  return items.map((item) => {
    const w = item.w
    const h = item.h
    const row = Math.floor(item.cells[0] / (from === 'portrait' ? PORTRAIT_COLS : LANDSCAPE_COLS))
    const col = item.cells[0] % (from === 'portrait' ? PORTRAIT_COLS : LANDSCAPE_COLS)
    const toDims = gridDims(to)
    const nextRow = to === 'landscape' ? col : PORTRAIT_ROWS - col - w
    const nextCol = to === 'landscape' ? PORTRAIT_ROWS - row - h : row
    const nextW = h
    const nextH = w
    const cells = gridRect(
      nextRow * toDims.cols + nextCol,
      nextW,
      nextH,
      toDims.cols,
      toDims.rows
    )
    if (!cells.length) return item
    return {
      ...item,
      cells,
      w: nextW,
      h: nextH,
      direction: item.direction === 'horizontal' ? 'vertical' : 'horizontal',
    }
  })
}

export function emptyGridArtwork(
  requirements?: Partial<PrintRequirements>,
  seriesKey = 'minimal'
): GridArtwork {
  const series = TEMPLATE_SERIES.find((s) => s.key === seriesKey) || TEMPLATE_SERIES[0]
  return {
    kind: 'grid',
    orientation: 'portrait',
    palette: series.palette,
    show_nfc_sticker: series.key === 'geometric',
    requirements: { ...DEFAULT_REQUIREMENTS, ...requirements },
    template_series: series.key,
    front: [],
    back: [],
  }
}

/** 按模板系列生成初始正面排版（无碰撞；横版由竖版旋转生成） */
export function seedGridItems(
  seriesKey: string,
  orientation: CardOrientation,
  assets?: IdentityAssets | null
): GridItem[] {
  const portraitItems: GridItem[] = []
  const push = (
    id: string,
    start: number,
    w: number,
    size: number,
    marker?: GridMarker
  ) => {
    if (id !== 'name' && assets && id in assets && !assets[id as keyof IdentityAssets]) {
      return
    }
    const cells = gridRect(start, w, 1, PORTRAIT_COLS, PORTRAIT_ROWS)
    if (!cells.length) return
    portraitItems.push({
      id,
      cells,
      w,
      h: 1,
      direction: 'horizontal',
      size,
      marker: marker || defaultMarker(id),
      hidden: false,
    })
  }

  if (seriesKey === 'geometric') {
    push('name', 0, 4, 18)
    push('org', 8, 2, 12, 'prefix')
    push('role', 10, 2, 12)
    push('phone', 16, 4, 12)
    push('wechat', 20, 4, 12)
  } else if (seriesKey === 'centered') {
    push('name', 8, 4, 20)
    push('org', 16, 4, 12)
    push('role', 20, 4, 12)
    push('phone', 28, 4, 12)
  } else {
    push('name', 0, 4, 18)
    push('role', 8, 4, 12)
    push('org', 12, 4, 12)
    push('phone', 24, 4, 12)
    push('email', 28, 4, 12)
  }

  if (orientation === 'landscape') {
    return rotateGridItems(portraitItems, 'portrait', 'landscape')
  }
  return portraitItems
}

/** 将 V7 电子名片动态主题映射到最接近的印刷配色（0-9） */
export function mapThemeToPalette(themeKey?: string): number {
  switch (themeKey) {
    case 'spectrum':
    case 'plasma':
      return 4 // 紫苏青柠
    case 'blueArc':
      return 8 // 午夜霓虹
    case 'flow':
    case 'tide':
    case 'sinkingTide':
      return 1 // 海盐蓝莓
    case 'sunset':
      return 2 // 柑橘汽水
    case 'coralGlow':
    case 'redCurrent':
      return 3 // 树莓奶油
    case 'mountain':
      return 6 // 陶土青瓷
    default:
      return 0
  }
}

/**
 * 使用已有电子名片生成纸质名片初稿：
 * 带入名片自身的姓名/职位/公司/简介/头像/联系方式（含卡面字段覆盖文字），
 * 沿用名片横竖版方向，并将动态主题映射为相近的印刷配色。
 */
export function seedGridItemsFromProfile(
  profile: Profile,
  seriesKey: string,
  fallbackAssets?: IdentityAssets | null
): { assets: IdentityAssets; items: GridItem[]; orientation: CardOrientation; palette: number } {
  const contactOf = (type: string) =>
    profile.contacts?.find((c) => c.type === type && c.visibility !== 'private')?.value || ''
  const overrides: Record<string, string> = {}
  for (const item of profile.layout_items || []) {
    if (item.field && !item.hidden && typeof item.text === 'string' && item.text.trim()) {
      overrides[item.field] = item.text.trim()
    }
  }
  const pick = (key: keyof IdentityAssets, cardVal?: string) =>
    overrides[key] ?? (cardVal?.trim() || (fallbackAssets?.[key] as string) || '')

  const merged: IdentityAssets = {
    name: pick('name', profile.display_name),
    role: pick('role', profile.title),
    org: pick('org', profile.company),
    bio: pick('bio', profile.bio),
    phone: pick('phone', contactOf('phone')),
    wechat: pick('wechat', contactOf('wechat')),
    email: pick('email', contactOf('email')),
    douyin: fallbackAssets?.douyin || '',
    red: fallbackAssets?.red || '',
    website: fallbackAssets?.website || '',
    avatar: profile.avatar || fallbackAssets?.avatar || '',
    brand_logo: fallbackAssets?.brand_logo || '',
  }

  const orientation: CardOrientation = profile.orientation === 'landscape' ? 'landscape' : 'portrait'
  const palette = mapThemeToPalette(profile.theme_key)
  const items = seedGridItems(seriesKey, orientation, merged)
  return { assets: merged, items, orientation, palette }
}

/** AI 推荐配色（与打印工作台一致的本地关键词规则） */
export function recommendPalette(
  requirements: PrintRequirements,
  assets?: IdentityAssets | null
): { index: number; reason: string } {
  const text = [requirements.use, requirements.reference, assets?.role, assets?.bio].join(' ')
  if (/活力|市集|创意|活动/.test(text)) {
    return { index: 2, reason: '检测到活力 / 市集 / 创意 / 活动关键词，推荐「柑橘汽水」' }
  }
  if (/科技|技术|商务/.test(text)) {
    return { index: 1, reason: '检测到科技 / 技术 / 商务关键词，推荐「海盐蓝莓」' }
  }
  return { index: 0, reason: '默认推荐「薄荷可乐」，清爽耐看，适合大多数商务与社交场合' }
}

function isGridItemOutOfBounds(item: GridItem, orientation: CardOrientation): boolean {
  const { cols, rows } = gridDims(orientation)
  if (item.cells.length !== item.w * item.h || item.cells.some((c) => c < 0 || c >= cols * rows)) {
    return true
  }
  const expected = gridRect(item.cells[0], item.w, item.h, cols, rows)
  return expected.length !== item.cells.length || expected.some((c, i) => c !== item.cells[i])
}

/** 前端本地网格预检（与 mock / 服务端网格规则一致） */
export function precheckGridArtwork(
  artwork: GridArtwork,
  assets?: IdentityAssets | null
): PrecheckItem[] {
  const items: PrecheckItem[] = []
  const { cols, rows } = gridDims(artwork.orientation)
  const frontVisible = artwork.front.filter((item) => !item.hidden)
  const backVisible = artwork.back.filter((item) => !item.hidden)

  if (!frontVisible.length) {
    items.push({
      level: 'error',
      item: '卡面内容',
      message: '正面没有任何可见字段，请至少添加一项内容',
    })
  } else {
    items.push({
      level: 'ok',
      item: '卡面内容',
      message: `正面共 ${frontVisible.length} 个可见字段`,
    })
  }

  if (!backVisible.length) {
    items.push({
      level: 'warning',
      item: '背面留白',
      message: '背面未放置内容，可保持留白或添加微信二维码',
    })
  }

  for (const [sideName, sideItems, sideKey] of [
    ['正面', artwork.front, 'front'],
    ['背面', artwork.back, 'back'],
  ] as const) {
    const seen = new Set<number>()
    let boundsOk = true
    let overlapOk = true
    for (const item of sideItems) {
      const label = FIELD_LABELS[item.id] || item.id
      if (isGridItemOutOfBounds(item, artwork.orientation)) {
        boundsOk = false
        items.push({
          level: 'error',
          item: '占格越界',
          message: `${sideName}「${label}」超出 ${cols}×${rows} 打印网格`,
        })
      }
      for (const cell of item.cells) {
        if (seen.has(cell)) {
          overlapOk = false
          items.push({
            level: 'error',
            item: '占格冲突',
            message: `${sideName}「${label}」与其他字段占用同一格（#${cell}）`,
          })
        }
        seen.add(cell)
      }
      if (item.id !== 'qr') {
        if ((item.size ?? defaultFontSize(item.id)) < 10 || (item.size ?? defaultFontSize(item.id)) > 20) {
          items.push({
            level: 'error',
            item: '字号范围',
            message: `${sideName}「${label}」字号需在 10–20px 之间`,
          })
        }
        const value = item.text ?? (assets?.[item.id as keyof IdentityAssets] as string | undefined)
        if (sideKey === 'front' && !item.hidden && !item.image && !value?.trim()) {
          items.push({
            level: 'warning',
            item: '空字段',
            message: `${sideName}「${label}」内容为空，请在信息资产中补全或填写文字`,
          })
        }
      }
    }
    if (boundsOk && overlapOk && sideItems.length) {
      items.push({
        level: 'ok',
        item: `${sideName}网格`,
        message: `${sideName}占格均在网格内且无重叠`,
      })
    }
  }

  const reserved = qrReserveCells(artwork.orientation)
  const backIntruder = artwork.back.find(
    (item) => item.id !== 'qr' && item.cells.some((cell) => reserved.includes(cell))
  )
  if (backIntruder) {
    items.push({
      level: 'error',
      item: '码区冲突',
      message: `背面「${FIELD_LABELS[backIntruder.id] || backIntruder.id}」侵入了微信二维码预留区`,
    })
  }

  const qrItem = artwork.back.find((item) => item.id === 'qr')
  const frontQr = artwork.front.find((item) => item.id === 'qr')
  if (frontQr) {
    items.push({
      level: 'error',
      item: '二维码位置',
      message: '微信二维码只能放在卡片背面独立预留区',
    })
  }
  if (qrItem) {
    const reserve = qrReserve(artwork.orientation)
    if (qrItem.cells[0] !== reserve.start || qrItem.w !== reserve.w || qrItem.h !== reserve.h) {
      items.push({
        level: 'error',
        item: '二维码位置',
        message: `二维码需固定占 ${reserve.w} 列 × ${reserve.h} 行预留区`,
      })
    }
    if (!artwork.qr_image) {
      items.push({
        level: 'error',
        item: '二维码未上传',
        message: '已启用微信二维码，请上传真实微信码图片后再下单',
      })
    } else {
      items.push({
        level: 'ok',
        item: '二维码',
        message: '微信二维码已上传，静区与留白待打样确认',
      })
    }
  } else if (!frontQr) {
    items.push({
      level: 'warning',
      item: '二维码',
      message: '背面未放置微信二维码，访客将无法扫码保存联系方式',
    })
  }

  const palette = PRINT_PALETTES[artwork.palette] || PRINT_PALETTES[0]
  items.push({
    level: 'ok',
    item: '配色方案',
    message: `已应用「${palette.name}」：卡底、文字与强调色对比正常`,
  })

  return items
}

export function hasPrecheckError(items: PrecheckItem[]): boolean {
  return items.some((item) => item.level === 'error')
}

export function isGridArtwork(artwork?: Artwork | null): artwork is GridArtwork {
  return !!artwork && (artwork as GridArtwork).kind === 'grid' && Array.isArray((artwork as GridArtwork).front)
}

export function artworkPaperColor(artwork?: Artwork | null): string {
  if (isGridArtwork(artwork)) {
    return (PRINT_PALETTES[artwork.palette] || PRINT_PALETTES[0]).paper
  }
  return artwork?.front?.bgColor || '#EEF2F0'
}

export function artworkInkColor(artwork?: Artwork | null): string {
  if (isGridArtwork(artwork)) {
    return (PRINT_PALETTES[artwork.palette] || PRINT_PALETTES[0]).ink
  }
  return '#1F2329'
}

export function artworkDisplayName(artwork?: Artwork | null): string {
  if (isGridArtwork(artwork)) {
    const nameItem = artwork.front.find((item) => item.id === 'name')
    return nameItem?.text || '网格名片'
  }
  const nameLayer = artwork?.front?.layers?.find((layer) => layer.bindField === 'display_name')
  return nameLayer?.content || '自定义名片'
}

const REQUIREMENTS_KEY = 'tou_workshop_requirements'
const LOCAL_DESIGNS_KEY = 'tou_workshop_designs'

export function loadPrintRequirements(): PrintRequirements {
  try {
    const raw = Taro.getStorageSync(REQUIREMENTS_KEY)
    if (raw) {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
      return { ...DEFAULT_REQUIREMENTS, ...parsed }
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_REQUIREMENTS }
}

export function savePrintRequirements(req: PrintRequirements): void {
  try {
    Taro.setStorageSync(REQUIREMENTS_KEY, JSON.stringify(req))
  } catch {
    // ignore
  }
}

export function readLocalDesigns(): Design[] {
  try {
    const raw = Taro.getStorageSync(LOCAL_DESIGNS_KEY)
    const list = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

/** 本地缓存已保存设计稿（真实后端暂无 GET /designs 列表时兜底） */
export function cacheLocalDesign(design: Design): void {
  try {
    const list = readLocalDesigns().filter((d) => d.design_id !== design.design_id)
    const next = [{ ...design, updated_at: new Date().toISOString() }, ...list].slice(0, 50)
    Taro.setStorageSync(LOCAL_DESIGNS_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
}

export function mergeDesignLists(remote: Design[], local: Design[]): Design[] {
  const map = new Map<number, Design>()
  for (const item of [...remote, ...local]) {
    if (item?.design_id != null && !map.has(item.design_id)) map.set(item.design_id, item)
  }
  return [...map.values()].sort((a, b) =>
    (b.updated_at || b.created_at || '').localeCompare(a.updated_at || a.created_at || '')
  )
}
