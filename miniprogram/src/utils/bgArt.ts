// 生成艺术卡面背景库：内置模板 + 确定性伪随机
// 全部基于卡片底色叠加半透明纹理绘制，深色/浅色底均可直接使用
// 入参为画布 CSS 像素尺寸，纹理密度随尺寸自适应

/** 确定性伪随机（mulberry32）：同一 seed 输出一致，保证设计稿可复现 */
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 品牌金（与名片文字强调色一致） */
const GOLD = '201, 169, 106'

export interface BgTemplate {
  id: string
  name: string
}

/** 内置背景模板（id 存入 artwork.bgArt，'none' 为纯色） */
export const BG_TEMPLATES: BgTemplate[] = [
  { id: 'none', name: '纯色' },
  { id: 'aurora', name: '流光' },
  { id: 'stripes', name: '斜纹' },
  { id: 'dots', name: '波点' },
  { id: 'facets', name: '切面' },
  { id: 'rings', name: '涟漪' },
  { id: 'waves', name: '波纹' },
  { id: 'grid', name: '光格' },
  { id: 'circuit', name: '电路' },
  { id: 'sakura', name: '樱花' },
  { id: 'pixel', name: '像素' },
  { id: 'halftone', name: '网点' },
  { id: 'starfield', name: '星际' },
]

/** 底色亮度判断：深底用白纹理、浅底用黑纹理 */
export function isLightColor(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return false
  const n = parseInt(m[1], 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return 0.299 * r + 0.587 * g + 0.114 * b > 140
}

/**
 * 绘制卡面背景：先铺底色，再按模板叠加生成纹理。
 * ctx 需已完成 dpr 变换，w/h 为 CSS 像素尺寸。
 */
export function drawBgArt(
  ctx: any,
  w: number,
  h: number,
  templateId: string,
  baseColor: string,
  seed = 42,
) {
  ctx.fillStyle = baseColor
  ctx.fillRect(0, 0, w, h)
  if (!templateId || templateId === 'none') return
  const rand = mulberry32((seed % 1000000) * 1000003 + 7)
  const ink = (a: number) =>
    isLightColor(baseColor) ? `rgba(0, 0, 0, ${a})` : `rgba(255, 255, 255, ${a})`
  const gold = (a: number) => `rgba(${GOLD}, ${a})`

  switch (templateId) {
    case 'aurora': {
      // 流光：3 条斜向柔光带，随机方向/宽度
      for (let i = 0; i < 3; i++) {
        const x0 = rand() * w
        const bw = w * (0.2 + rand() * 0.3)
        const g = ctx.createLinearGradient(x0, 0, x0 + bw, h)
        const peak = 0.1 + rand() * 0.1
        g.addColorStop(0, ink(0))
        g.addColorStop(0.5, i === 1 ? gold(peak) : ink(peak))
        g.addColorStop(1, ink(0))
        ctx.fillStyle = g
        ctx.fillRect(0, 0, w, h)
      }
      break
    }
    case 'stripes': {
      // 斜纹：绕中心旋转后等距铺条，隔三描金
      const angle = (-18 + rand() * 12) * (Math.PI / 180)
      const gap = w / 13
      const sw = gap * (0.32 + rand() * 0.2)
      ctx.save()
      ctx.translate(w / 2, h / 2)
      ctx.rotate(angle)
      const span = w + h
      for (let x = -span / 2, i = 0; x < span / 2; x += gap, i++) {
        ctx.fillStyle = i % 4 === 2 ? gold(0.1) : ink(0.06 + rand() * 0.05)
        ctx.fillRect(x, -span / 2, sw, span)
      }
      ctx.restore()
      break
    }
    case 'dots': {
      // 波点：间距网格 + 随机半径/抖动，少量金点
      const step = w / 15
      for (let y = step / 2; y < h; y += step) {
        for (let x = step / 2; x < w; x += step) {
          const r = step * (0.1 + rand() * 0.22)
          ctx.fillStyle = rand() < 0.12 ? gold(0.35) : ink(0.08 + rand() * 0.1)
          ctx.beginPath()
          ctx.arc(
            x + (rand() - 0.5) * step * 0.3,
            y + (rand() - 0.5) * step * 0.3,
            r,
            0,
            Math.PI * 2,
          )
          ctx.fill()
        }
      }
      break
    }
    case 'facets': {
      // 切面：竖向分带三角剖分，随机明暗低多边形
      const cols = 6
      const cw = w / cols
      for (let i = 0; i < cols; i++) {
        const x0 = i * cw
        const midY = h * (0.2 + rand() * 0.6)
        const tris = [
          [[x0, 0], [x0 + cw, 0], [x0 + cw / 2, midY]],
          [[x0, 0], [x0, h], [x0 + cw / 2, midY]],
          [[x0 + cw, 0], [x0 + cw, h], [x0 + cw / 2, midY]],
          [[x0, h], [x0 + cw, h], [x0 + cw / 2, midY]],
        ]
        for (const t of tris) {
          ctx.fillStyle = rand() < 0.15 ? gold(0.08 + rand() * 0.06) : ink(0.03 + rand() * 0.09)
          ctx.beginPath()
          ctx.moveTo(t[0][0], t[0][1])
          ctx.lineTo(t[1][0], t[1][1])
          ctx.lineTo(t[2][0], t[2][1])
          ctx.closePath()
          ctx.fill()
        }
      }
      break
    }
    case 'rings': {
      // 涟漪：随机角落同心圆环，隔三描金
      const corners = [
        [0, 0],
        [w, 0],
        [0, h],
        [w, h],
      ]
      const [cx, cy] = corners[Math.floor(rand() * 4)]
      const maxR = Math.sqrt(w * w + h * h) * (0.5 + rand() * 0.3)
      const n = 10
      for (let i = 1; i <= n; i++) {
        ctx.strokeStyle = i % 3 === 0 ? gold(0.28) : ink(0.1 + rand() * 0.06)
        ctx.lineWidth = 1 + rand() * 1.2
        ctx.beginPath()
        ctx.arc(cx, cy, (maxR * i) / n, 0, Math.PI * 2)
        ctx.stroke()
      }
      break
    }
    case 'waves': {
      // 波纹：横向正弦曲线束，隔三描金
      const n = 9
      for (let i = 0; i < n; i++) {
        const y0 = (h * (i + 0.5)) / n
        const amp = h * (0.03 + rand() * 0.06)
        const freq = 1 + rand() * 1.6
        const phase = rand() * Math.PI * 2
        ctx.strokeStyle = i % 3 === 1 ? gold(0.22) : ink(0.1 + rand() * 0.06)
        ctx.lineWidth = 1 + rand() * 0.8
        ctx.beginPath()
        for (let x = 0; x <= w; x += w / 60) {
          const y = y0 + Math.sin((x / w) * Math.PI * 2 * freq + phase) * amp
          if (x === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
      break
    }
    case 'grid': {
      // 光格：细网格 + 随机径向光斑
      const step = w / 11
      ctx.strokeStyle = ink(0.08)
      ctx.lineWidth = 1
      for (let x = step; x < w; x += step) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, h)
        ctx.stroke()
      }
      for (let y = step; y < h; y += step) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
        ctx.stroke()
      }
      for (let i = 0; i < 5; i++) {
        const gx = rand() * w
        const gy = rand() * h
        const gr = step * (1.2 + rand() * 1.6)
        const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr)
        g.addColorStop(0, i === 0 ? gold(0.25) : ink(0.16))
        g.addColorStop(1, ink(0))
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(gx, gy, gr, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'circuit': {
      // 电路：直角折线走线 + 端点焊盘，隔三描金
      const n = 8
      for (let i = 0; i < n; i++) {
        let x = rand() * w
        let y = rand() * h
        ctx.strokeStyle = i % 3 === 0 ? gold(0.3) : ink(0.14)
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(x, y)
        const segs = 2 + Math.floor(rand() * 3)
        for (let s = 0; s < segs; s++) {
          const len = w * (0.08 + rand() * 0.18)
          if (rand() < 0.5) x += rand() < 0.5 ? len : -len
          else y += rand() < 0.5 ? len : -len
          ctx.lineTo(x, y)
        }
        ctx.stroke()
        ctx.fillStyle = i % 3 === 0 ? gold(0.4) : ink(0.25)
        ctx.beginPath()
        ctx.arc(x, y, 2, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'sakura': {
      // 樱花：旋转花瓣（椭圆近似），大小深浅随机、全画面飘落分布
      const n = 26
      for (let i = 0; i < n; i++) {
        const x = rand() * w
        const y = rand() * h
        const s = w * (0.012 + rand() * 0.02)
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(rand() * Math.PI * 2)
        ctx.fillStyle =
          rand() < 0.3
            ? `rgba(255, 255, 255, ${0.25 + rand() * 0.2})`
            : `rgba(255, 214, 224, ${0.2 + rand() * 0.2})`
        ctx.beginPath()
        ctx.ellipse(0, 0, s, s * 0.55, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      break
    }
    case 'pixel': {
      // 像素：网格随机填块，偶发金色块，密度向一角聚集
      const cell = w / 18
      for (let y = 0; y < h; y += cell) {
        for (let x = 0; x < w; x += cell) {
          const p = rand()
          if (p < 0.72) continue
          ctx.fillStyle = p > 0.97 ? gold(0.4) : ink(0.05 + (p - 0.72) * 0.5)
          ctx.fillRect(x, y, cell - 1, cell - 1)
        }
      }
      break
    }
    case 'halftone': {
      // 网点：圆点半径沿对角线渐变的半调（波普）纹理
      const step = w / 14
      const fromLeft = rand() < 0.5
      const cx = fromLeft ? 0 : w
      const cy = fromLeft ? h : 0
      const diag = Math.hypot(w, h)
      for (let y = step / 2; y < h; y += step) {
        for (let x = step / 2; x < w; x += step) {
          const d = Math.hypot(x - cx, y - cy) / diag
          const r = step * 0.42 * (1 - d) * (0.7 + rand() * 0.3)
          if (r < 0.6) continue
          ctx.fillStyle = ink(0.16)
          ctx.beginPath()
          ctx.arc(x, y, r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      break
    }
    case 'starfield': {
      // 星际：双层星点 + 十字星光 + 一团远处光晕
      for (let i = 0; i < 60; i++) {
        const x = rand() * w
        const y = rand() * h
        const r = rand() < 0.85 ? 0.6 + rand() * 0.8 : 1.4 + rand() * 1.2
        ctx.fillStyle = rand() < 0.15 ? gold(0.5 + rand() * 0.3) : ink(0.3 + rand() * 0.5)
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
      for (let i = 0; i < 5; i++) {
        const x = rand() * w
        const y = rand() * h
        const s = 3 + rand() * 5
        ctx.strokeStyle = ink(0.5)
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x - s, y)
        ctx.lineTo(x + s, y)
        ctx.moveTo(x, y - s)
        ctx.lineTo(x, y + s)
        ctx.stroke()
      }
      const gx = rand() * w
      const gy = rand() * h
      const gr = w * 0.3
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr)
      g.addColorStop(0, ink(0.12))
      g.addColorStop(1, ink(0))
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      break
    }
    default:
      break
  }
}
