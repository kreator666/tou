// 卡通像素小人（ADR-007）
// 两条生成路径，均为纯函数零依赖、同输入输出完全一致：
// - genPersonFromFeatures：用特征色（头像照片提取或随机抽取）生成 12x12 网格
// - genRandomPerson：无头像兜底，FNV-1a+mulberry32 按固定顺序取色后走同一布局
// ⚠️ 与 h5 端（h5/src/anim/pixelPerson.ts）保持严格一致：
//    布局规则、PRNG 调用顺序（①肤色 → ②发色 → ③衣色 → ④发型）、暗化系数，
//    任何一侧修改都必须同步另一侧，保证双端视觉一致。

/** FNV-1a 32bit 哈希（seed 字符串 → 种子整数）。导出供 genart 等生成式模块复用 */
export function fnv1a(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** mulberry32 PRNG（确定性随机序列）。导出供 genart 等生成式模块复用 */
export function mulberry32(seed: number): () => number {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// 色板（与 h5 端一致，顺序不可变）
const SKIN_COLORS = ['#f5d0b0', '#e8b48c', '#c98d64', '#8d5a3b']
const HAIR_COLORS = ['#2b2b2b', '#5a3a22', '#8a5a2b', '#9a9a9a', '#3a4a6b', '#7a3a4a']
const CLOTH_COLORS = ['#0f4c81', '#12805c', '#c0392b', '#8e44ad', '#d4a017', '#2c3e50', '#16a085', '#e67e22']
const EYE_COLOR = '#222222'

export const PIXEL_PERSON_SIZE = 12

/** 像素格：颜色字符串或 null（透明） */
export type PixelGrid = (string | null)[][]

/** 颜色暗化（factor 0-1，用于腿部 = 衣色暗化 30%） */
function darken(hex: string, factor: number): string {
  const r = Math.round(parseInt(hex.slice(1, 3), 16) * factor)
  const g = Math.round(parseInt(hex.slice(3, 5), 16) * factor)
  const b = Math.round(parseInt(hex.slice(5, 7), 16) * factor)
  const to2 = (n: number) => n.toString(16).padStart(2, '0')
  return `#${to2(r)}${to2(g)}${to2(b)}`
}

/** 人物特征：色值（十六进制）+ 发型编号（0 平头 / 1 侧分 / 2 蓬松） */
export interface PersonFeatures {
  skin: string
  hair: string
  cloth: string
  style: number
}

/**
 * 生成 12x12 随机像素小人（无头像兜底）。
 * ⚠️ PRNG 调用顺序固定（与 h5 端一致）：肤色 → 发色 → 衣色 → 发型，
 * 取色后走 genPersonFromFeatures 同一布局，输出与拆分前完全一致。
 */
export function genRandomPerson(seed: string): PixelGrid {
  const rand = mulberry32(fnv1a(seed || 'TOU'))
  const skin = SKIN_COLORS[Math.floor(rand() * SKIN_COLORS.length)]
  const hair = HAIR_COLORS[Math.floor(rand() * HAIR_COLORS.length)]
  const cloth = CLOTH_COLORS[Math.floor(rand() * CLOTH_COLORS.length)]
  const style = Math.floor(rand() * 3) // 0 平头 / 1 侧分 / 2 蓬松
  return genPersonFromFeatures({ skin, hair, cloth, style })
}

/**
 * 用给定特征生成 12x12 像素小人（透明底、左右镜像对称）。
 * 布局：r1-2 头发（3 种发型）、r3-5 脸（r4 行 x4/x7 眼睛）、
 *      r6-9 身体（x3-8 + r6-7 双臂 x2/x9）、r10-11 腿（x3-4 与 x7-8，衣色暗化 30%）。
 * 形状本身按镜像对称构造，因此只需随机左半边的约束天然满足。
 */
export function genPersonFromFeatures({ skin, hair, cloth, style }: PersonFeatures): PixelGrid {
  const grid: PixelGrid = Array.from({ length: PIXEL_PERSON_SIZE }, () =>
    Array<string | null>(PIXEL_PERSON_SIZE).fill(null)
  )
  const set = (r: number, c: number, color: string) => {
    grid[r][c] = color
  }
  const span = (r: number, c0: number, c1: number, color: string) => {
    for (let c = c0; c <= c1; c++) set(r, c, color)
  }

  // 脸 r3-5（x2-9 肤色）
  for (let r = 3; r <= 5; r++) span(r, 2, 9, skin)

  // 头发（画在脸上层，形状镜像对称）
  if (style === 0) {
    // 平头
    span(1, 3, 8, hair)
    span(2, 2, 9, hair)
  } else if (style === 1) {
    // 侧分（镜像处理后为中分缝）：r1 留 x5-6 发缝，r3 两侧垂发
    span(1, 2, 4, hair)
    span(1, 7, 9, hair)
    span(2, 2, 9, hair)
    set(3, 2, hair)
    set(3, 9, hair)
  } else {
    // 蓬松：顶部再高一行 + 两侧垂发
    span(0, 4, 7, hair)
    span(1, 2, 9, hair)
    span(2, 2, 9, hair)
    set(3, 2, hair)
    set(3, 9, hair)
  }

  // 眼睛：r4 行 x4 与 x7（x5-6 留肤色）
  set(4, 4, EYE_COLOR)
  set(4, 7, EYE_COLOR)

  // 身体 r6-9（x3-8 衣色）+ 双臂 r6-7（x2/x9）
  for (let r = 6; r <= 9; r++) span(r, 3, 8, cloth)
  span(6, 2, 2, cloth)
  span(6, 9, 9, cloth)
  span(7, 2, 2, cloth)
  span(7, 9, 9, cloth)

  // 腿 r10-11（x3-4 与 x7-8，衣色暗化 30%）
  const pants = darken(cloth, 0.7)
  for (let r = 10; r <= 11; r++) {
    span(r, 3, 4, pants)
    span(r, 7, 8, pants)
  }

  return grid
}

/** 把像素小人画到 canvas 2d 上下文（目标矩形 dx/dy/dw/dh，关闭平滑保持像素风） */
export function drawPixelPerson(
  ctx: any,
  grid: PixelGrid,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const cw = dw / PIXEL_PERSON_SIZE
  const ch = dh / PIXEL_PERSON_SIZE
  for (let r = 0; r < PIXEL_PERSON_SIZE; r++) {
    for (let c = 0; c < PIXEL_PERSON_SIZE; c++) {
      const color = grid[r][c]
      if (!color) continue
      ctx.fillStyle = color
      // 向上取整消除格子间缝隙
      ctx.fillRect(dx + c * cw, dy + r * ch, Math.ceil(cw), Math.ceil(ch))
    }
  }
}
