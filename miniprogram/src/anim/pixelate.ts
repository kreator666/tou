// 名片头像整图二维化管线（ADR-007，移植自 h5/src/anim/pixelate.ts，h5 版又移植自 tinyworld）
//
// ⚠️ 状态：备选方案，当前未被产品代码引用——头像已改为"特征提取 + 卡通像素小人"
//    （见 portraitFeatures.ts / pixelPerson.ts），整图像素化仅作为备选保留。
//
// 管线：头像图片 → 预降采样 → 中心方形裁剪 → 众数采样降采样
//   → popularity 调色板量化（默认 32 色，含稀有色保护名额）
//   → 3×3 众数滤波去杂色 → 像素画离屏缓存
// 平台差异（离屏 canvas / 图片加载）统一走 utils/canvas.ts 抽象。
import { createOffscreen2d, loadCanvasImage } from '@/utils/canvas'

const QBITS = 4 // 投票/调色板统一的量化位数：4bit/通道（16 级）
const QSHIFT = 8 - QBITS
const QMASK = (1 << QBITS) - 1
const MIN_ALPHA = 100 // 采样时忽略的半透明边缘阈值
const RESERVE_RARE = 4 // 稀有色保护名额
const PREVIEW_MAX = 256 // 参与采样的源图最大边长

export const DEFAULT_PIXEL_SIZE = 64
export const DEFAULT_PALETTE_COLORS = 32

export interface PixelateOptions {
  pixelSize?: number // 像素画边长，默认 64
  paletteColors?: number // 调色板色数，默认 32
}

/** 12bit 量化色 <-> [r,g,b]（桶中值） */
function quantKey(r: number, g: number, b: number): number {
  return ((r >> QSHIFT) << (QBITS * 2)) | ((g >> QSHIFT) << QBITS) | (b >> QSHIFT)
}
function keyRGB(key: number): [number, number, number] {
  return [
    (((key >> (QBITS * 2)) & QMASK) << QSHIFT) | (1 << (QSHIFT - 1)),
    (((key >> QBITS) & QMASK) << QSHIFT) | (1 << (QSHIFT - 1)),
    ((key & QMASK) << QSHIFT) | (1 << (QSHIFT - 1)),
  ]
}

/** 亮度（感知加权），细节保护用 */
function luminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b
}

// ---- 平台分支：离屏 canvas 与图片加载（已上移到 utils/canvas.ts，此处别名保持下文不变） ----

const createOffscreen = createOffscreen2d
const loadImage = loadCanvasImage

// ---- 算法（与 h5 版逐行一致） ----

// 众数采样：源图划分成 S x S 个格子，每格取众数色（4bit 量化投票）
// 细节保护：若胜者偏亮且格内存在"占比 >=28% 且亮度不足胜者一半"的深色候选，
// 改用该深色（保住眼睛/描边等小面积深色特征）
function modeSample(src: { width: number; height: number; data: Uint8ClampedArray }, S: number): Uint8ClampedArray {
  const { width: sw, height: sh, data: sd } = src
  const out = new Uint8ClampedArray(S * S * 4)
  for (let py = 0; py < S; py++) {
    const y0 = Math.floor((py * sh) / S)
    const y1 = Math.max(y0 + 1, Math.floor(((py + 1) * sh) / S))
    for (let px = 0; px < S; px++) {
      const x0 = Math.floor((px * sw) / S)
      const x1 = Math.max(x0 + 1, Math.floor(((px + 1) * sw) / S))
      const counts = new Map<number, number>()
      let total = 0
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * sw + x) * 4
          if (sd[i + 3] < MIN_ALPHA) continue
          const key = quantKey(sd[i], sd[i + 1], sd[i + 2])
          counts.set(key, (counts.get(key) ?? 0) + 1)
          total++
        }
      }
      const o = (py * S + px) * 4
      if (total === 0) continue // 全透明格保持透明
      let best = -1
      let bestN = -1
      counts.forEach((n, key) => {
        if (n > bestN) {
          bestN = n
          best = key
        }
      })
      if (bestN / total < 0.55) {
        const [wr, wg, wb] = keyRGB(best)
        const wl = luminance(wr, wg, wb)
        if (wl > 140) {
          let dark = -1
          let darkN = 0
          counts.forEach((n, key) => {
            if (n < total * 0.28 || n >= bestN) return
            const [r, g, b] = keyRGB(key)
            if (luminance(r, g, b) < Math.min(wl * 0.5, 110) && n > darkN) {
              dark = key
              darkN = n
            }
          })
          if (dark >= 0) best = dark
        }
      }
      const [r, g, b] = keyRGB(best)
      out[o] = r
      out[o + 1] = g
      out[o + 2] = b
      out[o + 3] = 255
    }
  }
  return out
}

// 调色板量化：popularity 取频次最高的量化色，前 colors-RESERVE_RARE 名按频次取，
// 剩余名额强制给"与现有调色板差异大且饱和度高"的稀有色；无抖动，逐像素取最近色
function quantizeToPalette(pixels: Uint8ClampedArray, S: number, colors: number) {
  const freq = new Map<number, number>()
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] === 0) continue
    const key = quantKey(pixels[i], pixels[i + 1], pixels[i + 2])
    freq.set(key, (freq.get(key) ?? 0) + 1)
  }
  const ranked = [...freq.entries()].sort((a, b) => b[1] - a[1])
  const keys: number[] = ranked.slice(0, Math.max(colors - RESERVE_RARE, 0)).map(([k]) => k)
  for (const [key] of ranked.slice(keys.length)) {
    if (keys.length >= colors) break
    const [r, g, b] = keyRGB(key)
    const sat = Math.max(r, g, b) - Math.min(r, g, b)
    if (sat < 48) continue
    const minD = Math.min(
      ...keys.map((k2) => {
        const [r2, g2, b2] = keyRGB(k2)
        return (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2
      })
    )
    if (minD > 90 ** 2) keys.push(key)
  }
  // 名额没用完则用频次顺序补齐
  for (const [key] of ranked) {
    if (keys.length >= colors) break
    if (!keys.includes(key)) keys.push(key)
  }
  const palette = keys.map(keyRGB)
  if (palette.length === 0) return
  for (let p = 0; p < S * S; p++) {
    const i = p * 4
    if (pixels[i + 3] === 0) continue
    let best = 0
    let bestD = Infinity
    for (let k = 0; k < palette.length; k++) {
      const dr = pixels[i] - palette[k][0]
      const dg = pixels[i + 1] - palette[k][1]
      const db = pixels[i + 2] - palette[k][2]
      const d = dr * dr + dg * dg + db * db
      if (d < bestD) {
        bestD = d
        best = k
      }
    }
    pixels[i] = palette[best][0]
    pixels[i + 1] = palette[best][1]
    pixels[i + 2] = palette[best][2]
  }
}

// 3x3 众数滤波（温和版）：只清理"孤立单点杂色"——中心色在 3x3 内只出现 1 次
// 且某邻居色出现 >=4 次才替换；透明侵蚀收紧到 7/9 票，保住 1~2px 的细节
function majorityFilter(pixels: Uint8ClampedArray, S: number) {
  const src = new Uint8ClampedArray(pixels)
  const colorAt = (i: number) => quantKey(src[i], src[i + 1], src[i + 2])
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const o = (py * S + px) * 4
      const centerT = src[o + 3] === 0
      const counts = new Map<number, number>()
      let tCount = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const ny = py + dy
          const nx = px + dx
          if (ny < 0 || ny >= S || nx < 0 || nx >= S) continue
          const i = (ny * S + nx) * 4
          if (src[i + 3] === 0) {
            tCount++
            continue
          }
          const key = colorAt(i)
          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
      }
      if (centerT) {
        // 透明中心只在几乎被不透明包围时补色（填小孔），否则保持透明
        if (tCount <= 3) {
          let best = -1
          let bestN = -1
          counts.forEach((n, key) => {
            if (n > bestN) {
              bestN = n
              best = key
            }
          })
          if (best >= 0) {
            const [r, g, b] = keyRGB(best)
            pixels[o] = r
            pixels[o + 1] = g
            pixels[o + 2] = b
            pixels[o + 3] = 255
          }
        }
        continue
      }
      if (tCount >= 7) {
        pixels[o + 3] = 0 // 几乎全是透明 -> 透明
        continue
      }
      const centerKey = colorAt(o)
      if ((counts.get(centerKey) ?? 0) > 1) continue // 中心色有同伴，保留（护细节）
      let best = -1
      let bestN = -1
      counts.forEach((n, key) => {
        if (n > bestN) {
          bestN = n
          best = key
        }
      })
      if (bestN >= 4 && best !== centerKey) {
        const [r, g, b] = keyRGB(best)
        pixels[o] = r
        pixels[o + 1] = g
        pixels[o + 2] = b
      }
    }
  }
}

const pixelCache = new Map<string, Promise<any | null>>()

/**
 * 获取头像的像素画离屏 canvas（采样 + 调色板 + 滤波均为缓存内一次性计算）。
 * 图片跨域/加载失败返回 null，由调用方降级（随机像素小人）。
 * src 支持：网络 URL、dataURL、小程序本地临时路径。
 */
export function getPixelSprite(url: string, opts: PixelateOptions = {}): Promise<any | null> {
  const S = opts.pixelSize ?? DEFAULT_PIXEL_SIZE
  const colors = opts.paletteColors ?? DEFAULT_PALETTE_COLORS
  const key = `${url}|${S}|${colors}`
  let p = pixelCache.get(key)
  if (!p) {
    p = (async () => {
      // 预降采样画布（同时充当 weapp 端 createImage 的宿主）
      const pre = createOffscreen(PREVIEW_MAX, PREVIEW_MAX)
      const img = await loadImage(url, pre)
      if (!img || !img.width || !img.height) return null
      // 预降采样：手机照片动辄 3000px+，先压到 ≤256px 再取像素
      const scale = Math.min(1, PREVIEW_MAX / Math.max(img.width, img.height))
      const w = Math.max(1, Math.round(img.width * scale))
      const h = Math.max(1, Math.round(img.height * scale))
      pre.width = w
      pre.height = h
      const preCtx = pre.getContext('2d')
      preCtx.drawImage(img, 0, 0, w, h)
      // 照片无透明通道，取中心方形裁剪使头像铺满像素画
      const side = Math.min(w, h)
      const sx = Math.floor((w - side) / 2)
      const sy = Math.floor((h - side) / 2)
      const src = preCtx.getImageData(sx, sy, side, side)
      const pixels = modeSample(src, S)
      quantizeToPalette(pixels, S, colors)
      majorityFilter(pixels, S)
      const out = createOffscreen(S, S)
      const outCtx = out.getContext('2d')
      // ctx.createImageData 双端都支持（weapp 无全局 ImageData 构造器）
      const imgData = outCtx.createImageData(S, S)
      imgData.data.set(pixels)
      outCtx.putImageData(imgData, 0, 0)
      return out
    })()
    pixelCache.set(key, p)
  }
  return p
}

/** 把像素画放大绘制到目标矩形（关闭平滑保持像素风） */
export function drawPixelSprite(ctx: any, sprite: any, dx: number, dy: number, dw: number, dh: number) {
  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(sprite, dx, dy, dw, dh)
  ctx.restore()
}
