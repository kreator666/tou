import type { CSSProperties } from 'react'
import type {
  AvatarConfig,
  CardLayoutMode,
  CardLayoutPreset,
  CardOrientation,
  IdentityAssets,
  LayoutItem,
  Profile,
  SurfaceConfig,
} from '@/api/types'

export interface V7ThemeOption {
  key: string
  name: string
  fallback: string
}

export const V7_THEME_OPTIONS: V7ThemeOption[] = [
  { key: 'flow', name: '流体渐变', fallback: 'radial-gradient(ellipse at 32% 42%,#087bcb,transparent 65%),linear-gradient(155deg,#273d9d,#07182e)' },
  { key: 'spectrum', name: '光谱构成', fallback: 'conic-gradient(from 262deg at 24% 52%,#10112a,#4644bb 10%,#a976d3 15%,#163194 22%,#111123 39%)' },
  { key: 'plasma', name: '等离子', fallback: 'radial-gradient(ellipse at 51% 46%,#6a49a9,transparent 25%),linear-gradient(105deg,#0a0612 37%,#30114e 49%,#09594e 53%,#0a0612 62%)' },
  { key: 'mountain', name: '远山', fallback: 'linear-gradient(165deg,#183252 28%,#678395 47%,#354e69 48%,#354e69 63%,#203c56 64%,#142c4a)' },
  { key: 'sunset', name: '日照弥散', fallback: 'radial-gradient(ellipse at 60% 50%,#ffcd80,transparent 55%),linear-gradient(150deg,#57788f,#a85039,#33394f)' },
  { key: 'sinkingTide', name: '潮汐下沉', fallback: 'radial-gradient(ellipse at 64% 34%,#adc6da,transparent 55%),linear-gradient(160deg,#496d98,#10243c)' },
  { key: 'tide', name: '潮汐晕染', fallback: 'linear-gradient(160deg,#fff8c0,#4df9eb 38%,#2cb5ff 67%,#024f7f)' },
  { key: 'blueArc', name: '蓝弧', fallback: 'linear-gradient(158deg,#050713 53%,#37c6ff 63%,#002fa7 68%)' },
  { key: 'coralGlow', name: '珊瑚流光', fallback: 'radial-gradient(ellipse at 78% 75%,#4cffeb,transparent 58%),linear-gradient(110deg,#f28464,#255a81)' },
  { key: 'redCurrent', name: '绯青流', fallback: 'radial-gradient(ellipse at 65% 55%,#48dddb,transparent 53%),linear-gradient(130deg,#c51f28,#175775 72%)' },
]

export const LAYOUT_PRESETS: { key: CardLayoutPreset; label: string; order: string[] }[] = [
  { key: 'oversized', label: '大字主导式', order: ['name', 'role', 'org'] },
  { key: 'asymmetric', label: '不对称构成式', order: ['name', 'org', 'role'] },
  { key: 'modular', label: '模块几何式', order: ['org', 'name', 'role'] },
  { key: 'minimal', label: '留白极简式', order: ['name', 'role'] },
  { key: 'editorial', label: '文字编辑式', order: ['role', 'name', 'org'] },
  { key: 'centered', label: '经典居中式', order: ['name', 'org', 'role'] },
]

export const CARD_FIELD_LABELS: Record<string, string> = {
  name: '姓名',
  role: '身份或职位',
  org: '公司',
  bio: '简介',
  phone: '电话',
  wechat: '微信',
  email: '邮箱',
  douyin: '抖音',
  red: '小红书',
  website: '个人网站',
}

export const CARD_FIELD_ORDER = ['name', 'role', 'org', 'bio', 'phone', 'wechat', 'email']

export const AVATAR_POSITION_OPTIONS: { value: NonNullable<AvatarConfig['position']>; label: string }[] = [
  { value: 'tl', label: '左上' },
  { value: 'tr', label: '右上' },
  { value: 'bl', label: '左下' },
  { value: 'br', label: '右下' },
]

export const GRID_COLS = 4
export const GRID_ROWS = 5
export const GRID_CELL_COUNT = GRID_COLS * GRID_ROWS
export const GRID_SPANS = [1, 2, 4]

const PRESET_PORTRAIT_POSITIONS: Record<CardLayoutPreset, Record<string, { x: number; y: number; w: number; size: number }>> = {
  oversized: {
    name: { x: 8, y: 34, w: 84, size: 36 },
    role: { x: 8, y: 50, w: 84, size: 15 },
    org: { x: 8, y: 60, w: 84, size: 13 },
  },
  asymmetric: {
    name: { x: 8, y: 20, w: 72, size: 30 },
    org: { x: 30, y: 44, w: 62, size: 15 },
    role: { x: 30, y: 56, w: 62, size: 13 },
  },
  modular: {
    org: { x: 8, y: 12, w: 84, size: 12 },
    name: { x: 8, y: 42, w: 84, size: 30 },
    role: { x: 8, y: 58, w: 84, size: 14 },
  },
  minimal: {
    name: { x: 10, y: 38, w: 80, size: 28 },
    role: { x: 10, y: 52, w: 80, size: 14 },
  },
  editorial: {
    role: { x: 8, y: 16, w: 84, size: 12 },
    name: { x: 8, y: 30, w: 84, size: 32 },
    org: { x: 8, y: 48, w: 84, size: 14 },
  },
  centered: {
    name: { x: 10, y: 36, w: 80, size: 30 },
    org: { x: 10, y: 50, w: 80, size: 14 },
    role: { x: 10, y: 62, w: 80, size: 13 },
  },
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

export function profileToFields(
  profile: Profile | null | undefined,
  assets?: IdentityAssets | null
): Record<string, string> {
  const contactOf = (type: string) => profile?.contacts?.find((c) => c.type === type)?.value || ''
  return {
    name: profile?.display_name || assets?.name || '',
    role: profile?.title || assets?.role || '',
    org: profile?.company || assets?.org || '',
    bio: profile?.bio || assets?.bio || '',
    phone: contactOf('phone') || assets?.phone || '',
    wechat: contactOf('wechat') || assets?.wechat || '',
    email: contactOf('email') || assets?.email || '',
    douyin: assets?.douyin || '',
    red: assets?.red || '',
    website: assets?.website || '',
  }
}

export function resolveItemText(item: LayoutItem, fields: Record<string, string>): string {
  return item.text ?? (item.field ? fields[item.field] || '' : '')
}

export function formatItemLabel(item: LayoutItem, fields: Record<string, string>, showPrefixes?: boolean): string {
  const text = resolveItemText(item, fields)
  if (!text) return ''
  if (showPrefixes && item.field) return `${CARD_FIELD_LABELS[item.field] || item.field}：${text}`
  return text
}

export function normalizeGridSpan(span?: number): number {
  return span === 2 || span === 4 ? span : 1
}

export function getItemSpan(item: LayoutItem): number {
  return normalizeGridSpan(item.grid_w)
}

export function getItemWidth(item: LayoutItem, mode: CardLayoutMode): number {
  if (mode === 'grid') return Math.min(22 + (getItemSpan(item) - 1) * 25, 97 - item.x)
  return clampNumber(item.w || 60, 12, 100 - item.x)
}

export function estimateItemHeight(item: LayoutItem, showPrefixes?: boolean): number {
  const lines = item.field === 'bio' ? 3 : 1
  const prefixExtra = showPrefixes && item.field && item.field !== 'name' ? 4 : 0
  return clampNumber(((item.size + 8) * lines) / 4.4 + prefixExtra, 6, 30)
}

export function ensureLayoutItems(
  presetKey: CardLayoutPreset | undefined,
  items?: LayoutItem[] | null,
  orientation: CardOrientation = 'portrait',
  applyPresetPositions = false
): LayoutItem[] {
  const preset = LAYOUT_PRESETS.find((p) => p.key === presetKey) || LAYOUT_PRESETS[0]
  const source = Array.isArray(items) ? items : []
  const visibleOrder = [
    ...preset.order,
    ...CARD_FIELD_ORDER.filter((field) => !preset.order.includes(field)),
  ]
  const presetPos = PRESET_PORTRAIT_POSITIONS[preset.key] || PRESET_PORTRAIT_POSITIONS.oversized
  const fields = visibleOrder.map((field, index) => {
    const old = source.find((item) => item.field === field)
    const inOrder = preset.order.includes(field)
    const base = presetPos[field]
    const fallback = {
      x: 10 + (index % 2) * 40,
      y: 12 + Math.floor(index / 2) * 18,
      w: 44,
      size: field === 'name' ? 28 : 14,
    }
    const pos = base || fallback
    const scaleX = orientation === 'landscape' ? 0.9 : 1
    const usePreset = applyPresetPositions || !old
    return {
      id: field,
      field,
      text: old?.text,
      x: clampNumber(usePreset ? pos.x * scaleX : old.x, 0, 92),
      y: clampNumber(usePreset ? pos.y : old.y, 0, 92),
      w: clampNumber(usePreset ? pos.w * scaleX : old.w || pos.w * scaleX, 16, 90),
      h: old?.h || 10,
      size: clampNumber(old?.size || pos.size, 10, 40),
      hidden: usePreset ? !inOrder : old.hidden ?? !inOrder,
      grid_w: normalizeGridSpan(old?.grid_w),
      grid_h: old?.grid_h || 1,
      cells: old?.cells,
      moved: applyPresetPositions ? false : old?.moved,
    }
  })
  const custom = source.filter((item) => !item.field).map((item) => ({
    ...item,
    w: clampNumber(item.w || 50, 12, 92),
    h: item.h || 10,
    size: clampNumber(item.size || 14, 10, 40),
    grid_w: normalizeGridSpan(item.grid_w),
  }))
  return [...fields, ...custom]
}

export function gridCellPoint(index: number): { x: number; y: number; cells: number[] } {
  const col = index % GRID_COLS
  const row = Math.floor(index / GRID_COLS)
  return { x: 5 + col * 25, y: 10 + row * 17, cells: [index] }
}

export function snapPoint(x: number, y: number): { x: number; y: number; cells: number[] } {
  const col = Math.round(clampNumber((x - 5) / 25, 0, GRID_COLS - 1))
  const row = Math.round(clampNumber((y - 10) / 17, 0, GRID_ROWS - 1))
  return gridCellPoint(row * GRID_COLS + col)
}

export function canPlace(
  items: LayoutItem[],
  item: LayoutItem,
  x: number,
  y: number,
  span: number = getItemSpan(item)
): boolean {
  if (x + 25 * (span - 1) > 80 || y > 80) return false
  return !items.some(
    (other) =>
      other.id !== item.id &&
      !other.hidden &&
      Math.abs(other.y - y) < 1 &&
      x < other.x + 25 * getItemSpan(other) &&
      other.x < x + 25 * span
  )
}

export function placeGridItem(
  items: LayoutItem[],
  itemId: string,
  point: { x: number; y: number; cells: number[] },
  span?: number
): { ok: boolean; items: LayoutItem[] } {
  const item = items.find((entry) => entry.id === itemId)
  if (!item) return { ok: false, items }
  const nextSpan = normalizeGridSpan(span ?? item.grid_w)
  if (!canPlace(items, item, point.x, point.y, nextSpan)) {
    return { ok: false, items }
  }
  return {
    ok: true,
    items: items.map((entry) =>
      entry.id === itemId
        ? { ...entry, x: point.x, y: point.y, cells: point.cells, grid_w: nextSpan, hidden: false, moved: true }
        : entry
    ),
  }
}

export function snapItemsToGrid(items: LayoutItem[]): LayoutItem[] {
  const places = Array.from({ length: GRID_CELL_COUNT }, (_, index) => gridCellPoint(index))
  const placed: LayoutItem[] = []
  return items.map((item) => {
    if (item.hidden) return item
    const candidates = places.filter((point) => canPlace(placed, item, point.x, point.y))
    const nearest = candidates.sort(
      (a, b) => Math.hypot(a.x - item.x, a.y - item.y) - Math.hypot(b.x - item.x, b.y - item.y)
    )[0]
    if (!nearest) return { ...item, hidden: true }
    const next = { ...item, ...nearest, moved: item.moved }
    placed.push(next)
    return next
  })
}

export function findOccupantAt(
  items: LayoutItem[],
  point: { x: number; y: number },
  excludeId?: string
): LayoutItem | undefined {
  return items.find(
    (item) =>
      !item.hidden &&
      item.id !== excludeId &&
      Math.abs(item.y - point.y) < 1 &&
      point.x >= item.x &&
      point.x < item.x + 25 * getItemSpan(item)
  )
}

export function checkItemsOverflow(
  items: LayoutItem[],
  mode: CardLayoutMode,
  showPrefixes?: boolean
): string[] {
  const issues: string[] = []
  for (const item of items) {
    if (item.hidden) continue
    const w = getItemWidth(item, mode)
    const h = estimateItemHeight(item, showPrefixes)
    if (item.x < 0 || item.y < 0 || item.x + w > 100.5 || item.y + h > 100.5) {
      issues.push(item.id)
    }
  }
  return issues
}

export function getAvatarStyle(config?: AvatarConfig | null): CSSProperties {
  const size = '56px'
  const base: CSSProperties = { position: 'absolute', width: size, height: size, zIndex: 3 }
  const pos = config?.position || 'tl'
  const cx = config?.x
  const cy = config?.y
  if (pos === 'custom' && typeof cx === 'number' && Number.isFinite(cx) && typeof cy === 'number' && Number.isFinite(cy)) {
    return {
      ...base,
      left: `${clampNumber(cx, 0, 82)}%`,
      top: `${clampNumber(cy, 0, 82)}%`,
    }
  }
  const edge = '14px'
  if (pos === 'tr') return { ...base, top: edge, right: edge }
  if (pos === 'bl') return { ...base, bottom: edge, left: edge }
  if (pos === 'br') return { ...base, bottom: edge, right: edge }
  return { ...base, top: edge, left: edge }
}

export function defaultSurfaceConfig(profile?: Profile | null): SurfaceConfig {
  return profile?.surface_config || { style: 'frosted', strength: 30 }
}
