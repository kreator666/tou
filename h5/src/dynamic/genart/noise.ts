// Gustavson 风格 Simplex 2D 噪声（public domain 实现改写）
// ⚠️ 与 h5 端（h5/src/dynamic/genart/noise.ts）保持逐行一致。
// seed 可注入：用 mulberry32 洗牌 256 置换表，同 seed 产出同一噪声场。
import { fnv1a, mulberry32 } from '../../anim/pixelPerson'

// 12 个梯度方向（Gustavson 经典 grad3 的 2D 投影）
const GRAD2: number[][] = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [-1, 1], [1, -1], [-1, -1],
]

const F2 = 0.5 * (Math.sqrt(3) - 1)
const G2 = (3 - Math.sqrt(3)) / 6

export type Noise2D = (x: number, y: number) => number

/** 创建带 seed 的 Simplex 2D 噪声函数（返回 [-1, 1]） */
export function createNoise2D(seed: string): Noise2D {
  const rand = mulberry32(fnv1a(seed))
  // Fisher-Yates 洗牌置换表
  const p = new Uint8Array(256)
  for (let i = 0; i < 256; i++) p[i] = i
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const t = p[i]
    p[i] = p[j]
    p[j] = t
  }
  const perm = new Uint8Array(512)
  const permMod12 = new Uint8Array(512)
  for (let i = 0; i < 512; i++) {
    perm[i] = p[i & 255]
    permMod12[i] = perm[i] % 12
  }

  return function noise2D(xin: number, yin: number): number {
    // 斜切坐标系
    const s = (xin + yin) * F2
    const i = Math.floor(xin + s)
    const j = Math.floor(yin + s)
    const t = (i + j) * G2
    const x0 = xin - (i - t)
    const y0 = yin - (j - t)

    // 确定单纯形（三角形）顶点顺序
    let i1 = 0
    let j1 = 0
    if (x0 > y0) {
      i1 = 1
    } else {
      j1 = 1
    }

    const x1 = x0 - i1 + G2
    const y1 = y0 - j1 + G2
    const x2 = x0 - 1 + 2 * G2
    const y2 = y0 - 1 + 2 * G2

    const ii = i & 255
    const jj = j & 255

    let n0 = 0
    let n1 = 0
    let n2 = 0

    let t0 = 0.5 - x0 * x0 - y0 * y0
    if (t0 >= 0) {
      const gi0 = permMod12[ii + perm[jj]]
      t0 *= t0
      n0 = t0 * t0 * (GRAD2[gi0][0] * x0 + GRAD2[gi0][1] * y0)
    }
    let t1 = 0.5 - x1 * x1 - y1 * y1
    if (t1 >= 0) {
      const gi1 = permMod12[ii + i1 + perm[jj + j1]]
      t1 *= t1
      n1 = t1 * t1 * (GRAD2[gi1][0] * x1 + GRAD2[gi1][1] * y1)
    }
    let t2 = 0.5 - x2 * x2 - y2 * y2
    if (t2 >= 0) {
      const gi2 = permMod12[ii + 1 + perm[jj + 1]]
      t2 *= t2
      n2 = t2 * t2 * (GRAD2[gi2][0] * x2 + GRAD2[gi2][1] * y2)
    }

    // 缩放到 [-1, 1]
    return 70 * (n0 + n1 + n2)
  }
}
