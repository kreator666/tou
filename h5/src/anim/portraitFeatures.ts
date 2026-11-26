// 头像人物特征提取（ADR-007，程序化，不用 AI 模型）
// 从头像照片提取 发色/肤色/衣色/发型，供 pixelPerson.genPersonFromFeatures
// 生成"像本人"的卡通像素小人。
// ⚠️ 与 miniprogram 端（miniprogram/src/anim/portraitFeatures.ts）保持逐行一致：
//    采样区坐标、过滤条件、主色算法、发型推断阈值任何一侧修改都必须同步另一侧。
// 纯函数零依赖；平台相关部分（离屏 canvas / 图片加载）h5 端直接用 DOM 实现。

/** 提取结果：十六进制色值 + 发型编号（0 平头 / 1 侧分 / 2 蓬松） */
export interface PortraitFeatures {
  skin: string
  hair: string
  cloth: string
  style: 0 | 1 | 2
}

const SAMPLE = 32 // 采样画布边长
const MIN_ALPHA = 100 // 透明像素阈值（与 pixelate 一致）
const HAIR_LUM_MAX = 120 // 发色区暗像素亮度上限
const CLOTH_LUM_WHITE = 235 // 衣色区近白排除阈值
const HAIR_MATCH_DIST2 = 60 * 60 // 发型推断的发色近似距离（RGB 欧氏距离平方）

/** 亮度（感知加权） */
function luminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b
}

/** 比例坐标 → 采样像素坐标（统一 Math.round，双端一致） */
function z(f: number): number {
  return Math.round(f * SAMPLE)
}

function toHex(r: number, g: number, b: number): string {
  const to2 = (n: number) => n.toString(16).padStart(2, '0')
  return `#${to2(r)}${to2(g)}${to2(b)}`
}

/** 采样区内满足条件的像素下标（data 为 32x32 RGBA） */
function zoneIndices(
  data: Uint8ClampedArray,
  x0f: number,
  y0f: number,
  x1f: number,
  y1f: number,
  keep: (r: number, g: number, b: number, a: number) => boolean
): number[] {
  const out: number[] = []
  for (let y = z(y0f); y < z(y1f); y++) {
    for (let x = z(x0f); x < z(x1f); x++) {
      const i = (y * SAMPLE + x) * 4
      if (keep(data[i], data[i + 1], data[i + 2], data[i + 3])) out.push(i)
    }
  }
  return out
}

/**
 * 主色：4bit/通道量化分桶，取频次最高桶的平均色。
 * （量化思路与 pixelate.ts 一致，此处独立实现避免耦合）
 */
function dominantColor(data: Uint8ClampedArray, indices: number[]): string | null {
  if (indices.length === 0) return null
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>()
  for (const i of indices) {
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4)
    let bk = buckets.get(key)
    if (!bk) {
      bk = { n: 0, r: 0, g: 0, b: 0 }
      buckets.set(key, bk)
    }
    bk.n++
    bk.r += data[i]
    bk.g += data[i + 1]
    bk.b += data[i + 2]
  }
  let best: { n: number; r: number; g: number; b: number } | null = null
  buckets.forEach((bk) => {
    if (!best || bk.n > best.n) best = bk
  })
  if (!best) return null
  const b: { n: number; r: number; g: number; b: number } = best
  return toHex(Math.round(b.r / b.n), Math.round(b.g / b.n), Math.round(b.b / b.n))
}

/** 发色近似判定（与提取发色距离 ≤ 阈值） */
function nearColor(data: Uint8ClampedArray, i: number, hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  const dr = data[i] - r
  const dg = data[i + 1] - g
  const db = data[i + 2] - b
  return dr * dr + dg * dg + db * db <= HAIR_MATCH_DIST2
}

/** 从 32x32 ImageData 提取特征（纯函数，双端逐行一致） */
export function extractFromImageData(data: Uint8ClampedArray): PortraitFeatures | null {
  // 发色区：y 8%~30%、x 25%~75%，暗像素（亮度<120 且不透明）主色；无暗像素取全区主色
  const hairDark = zoneIndices(data, 0.25, 0.08, 0.75, 0.3, (r, g, b, a) => {
    return a >= MIN_ALPHA && luminance(r, g, b) < HAIR_LUM_MAX
  })
  const hairAll = zoneIndices(data, 0.25, 0.08, 0.75, 0.3, (_r, _g, _b, a) => a >= MIN_ALPHA)
  const hair = dominantColor(data, hairDark) ?? dominantColor(data, hairAll)
  if (!hair) return null

  // 肤色区：y 30%~55%、x 30%~70%，暖色像素（r>g 且 r>b）主色；无则取全区主色
  const skinWarm = zoneIndices(data, 0.3, 0.3, 0.7, 0.55, (r, g, b, a) => {
    return a >= MIN_ALPHA && r > g && r > b
  })
  const skinAll = zoneIndices(data, 0.3, 0.3, 0.7, 0.55, (_r, _g, _b, a) => a >= MIN_ALPHA)
  const skin = dominantColor(data, skinWarm) ?? dominantColor(data, skinAll)
  if (!skin) return null

  // 衣色区：y 65%~90%、x 20%~80%，排除近白（亮度>235）与透明；全被排除则取全区主色
  const clothClean = zoneIndices(data, 0.2, 0.65, 0.8, 0.9, (r, g, b, a) => {
    return a >= MIN_ALPHA && luminance(r, g, b) <= CLOTH_LUM_WHITE
  })
  const clothAll = zoneIndices(data, 0.2, 0.65, 0.8, 0.9, (_r, _g, _b, a) => a >= MIN_ALPHA)
  const cloth = dominantColor(data, clothClean) ?? dominantColor(data, clothAll)
  if (!cloth) return null

  // 发型推断：y 0~15%、x 25%~75% 高度带内"发色近似"像素覆盖率
  // >50% → 蓬松(2)；20%~50% → 平头(0)；<20% → 侧分(1)
  const band = zoneIndices(data, 0.25, 0, 0.75, 0.15, (_r, _g, _b, a) => a >= MIN_ALPHA)
  let near = 0
  for (const i of band) {
    if (nearColor(data, i, hair)) near++
  }
  const coverage = band.length === 0 ? 0 : near / band.length
  const style: 0 | 1 | 2 = coverage > 0.5 ? 2 : coverage >= 0.2 ? 0 : 1

  return { skin, hair, cloth, style }
}

// ---- 以下为 h5 平台相关部分（DOM 实现；miniprogram 端走 utils/canvas 抽象）----

/** 加载图片（跨域需 OSS/后端配 CORS；失败返回 null，由调用方回退随机像素小人） */
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

const featureCache = new Map<string, Promise<PortraitFeatures | null>>()

/**
 * 提取头像人物特征（按 URL 内存缓存，同 URL 不重复计算）。
 * 图片加载失败/跨域/数据异常返回 null，由调用方回退随机像素小人。
 */
export function extractPortraitFeatures(url: string): Promise<PortraitFeatures | null> {
  let p = featureCache.get(url)
  if (!p) {
    p = (async () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = SAMPLE
        canvas.height = SAMPLE
        const img = await loadImage(url)
        if (!img || !img.width || !img.height) return null
        const ctx = canvas.getContext('2d')!
        // 开平滑缩小到 32x32（默认即平滑，显式声明双端一致）
        ctx.imageSmoothingEnabled = true
        ctx.clearRect(0, 0, SAMPLE, SAMPLE)
        ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE)
        const imgData = ctx.getImageData(0, 0, SAMPLE, SAMPLE)
        return extractFromImageData(imgData.data)
      } catch {
        // 跨域 getImageData 抛 SecurityError 等，统一回退
        return null
      }
    })()
    featureCache.set(url, p)
  }
  return p
}
