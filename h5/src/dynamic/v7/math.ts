// V7 Canvas 2D 引擎数学与颜色工具
// ⚠️ 与 h5 端（h5/src/dynamic/v7/math.ts）逐行同步维护，修改请同步双端。

export type Rgb = [number, number, number]

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1)
  return t * t * (3 - 2 * t)
}

export function fract(x: number): number {
  return x - Math.floor(x)
}

export function hash2(x: number, y: number): number {
  return fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453)
}

/** GLSL 版二维值噪声（双三次平滑插值） */
export function noise2(x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  let fx = x - ix
  let fy = y - iy
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  const a = hash2(ix, iy)
  const b = hash2(ix + 1, iy)
  const c = hash2(ix, iy + 1)
  const d = hash2(ix + 1, iy + 1)
  return mix(mix(a, b, fx), mix(c, d, fx), fy)
}

export function fbm(x: number, y: number): number {
  let value = 0
  let amplitude = 0.5
  for (let i = 0; i < 4; i++) {
    value += amplitude * noise2(x, y)
    const nx = x * 2.03 + 11.3
    const ny = y * 2.03 + 7.7
    x = nx
    y = ny
    amplitude *= 0.5
  }
  return value
}

export function hexToRgb(hex: string): Rgb {
  const h = hex.replace('#', '').trim()
  if (h.length === 3) {
    return [
      parseInt(h[0] + h[0], 16),
      parseInt(h[1] + h[1], 16),
      parseInt(h[2] + h[2], 16),
    ]
  }
  const n = parseInt(h, 16)
  if (Number.isNaN(n)) return [0, 0, 0]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
}

export function scaleRgb(a: Rgb, s: number): Rgb {
  return [clamp(a[0] * s, 0, 255), clamp(a[1] * s, 0, 255), clamp(a[2] * s, 0, 255)]
}

export function rgbCss(c: Rgb, alpha = 1): string {
  const r = Math.round(clamp(c[0], 0, 255))
  const g = Math.round(clamp(c[1], 0, 255))
  const b = Math.round(clamp(c[2], 0, 255))
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${clamp(alpha, 0, 1)})`
}

export function hexAlpha(hex: string, alpha: number): string {
  return rgbCss(hexToRgb(hex), alpha)
}

/** 解析颜色字符串为带 alpha 的 CSS 颜色（支持 #hex 与 rgb/rgba） */
export function withAlpha(color: string, alpha: number): string {
  const c = color.trim()
  if (c.startsWith('#')) return hexAlpha(c, alpha)
  const m = c.match(/^rgba?\(([^)]+)\)$/)
  if (m) {
    const parts = m[1].split(',').map((s) => parseFloat(s))
    return `rgba(${parts[0] || 0},${parts[1] || 0},${parts[2] || 0},${clamp(alpha, 0, 1)})`
  }
  return c
}
