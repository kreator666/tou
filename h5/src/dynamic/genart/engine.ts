// 生成式艺术引擎（ADR-010）：4 个纯 Canvas 2D 生成算法，统一接口
// ⚠️ 与 h5 端（h5/src/dynamic/genart/engine.ts）保持逐行一致。
// 参考：Tyler Hobbs Fidenza 流场（粒子沿 Simplex 向量场运动）、noisejs。
// seed = 用户 displayName：同一个人永远生成同一个背景，不同人不同。
// 性能约束：30fps 限帧（调用方控制）、dt 限幅、零依赖、无 WebGL/着色器。
import { fnv1a, mulberry32 } from '../../anim/pixelPerson'
import { createNoise2D } from './noise'

export interface GenArt {
  /** 推进动画（dt 秒，调用方已限幅 ≤0.25） */
  step(dt: number): void
  /** 绘制到 canvas 2d 上下文（CSS 像素坐标系） */
  draw(ctx: any): void
  /** 尺寸变化（trail 类算法会重置画布避免残影） */
  resize(w: number, h: number): void
}

/** 十六进制色 → rgba 字符串 */
function hexA(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

/** 创建生成艺术实例（art 为模板 art 字段：flow-ink / aurora-wave / star-web / lava-neon） */
export function createArt(art: string, seed: string, palette: string[], w: number, h: number): GenArt {
  if (art === 'aurora-wave') return createAuroraWave(seed, palette, w, h)
  if (art === 'star-web') return createStarWeb(seed, palette, w, h)
  if (art === 'lava-neon') return createLavaNeon(seed, palette, w, h)
  return createFlowInk(seed, palette, w, h)
}

/* ==================== flow-ink 流墨 ====================
 * ~280 粒子沿 Simplex 噪声角度场运动，每帧半透明底色覆盖产生拖尾。
 * 底色深蓝（palette[0]）。
 */
function createFlowInk(seed: string, palette: string[], w: number, h: number): GenArt {
  const N = 280
  const SCALE = 0.0022 // 噪声空间缩放（px → 噪声坐标）
  const SPEED = 34 // px/s
  const noise = createNoise2D(seed)
  const rand = mulberry32(fnv1a(seed + '|flow'))
  let t = 0
  let W = w
  let H = h
  let needBase = true // 首帧/resize 后先不透明铺底，避免残影

  const ps = Array.from({ length: N }, (_, i) => ({
    x: rand() * w,
    y: rand() * h,
    px: 0,
    py: 0,
    c: palette[1 + (i % (palette.length - 1))],
  }))
  ps.forEach((p) => {
    p.px = p.x
    p.py = p.y
  })

  return {
    step(dt: number) {
      t += dt
      for (const p of ps) {
        // angle = noise(x*s, y*s, t 缓变) * 4π（时间作噪声偏移维）
        const a = noise(p.x * SCALE + t * 0.05, p.y * SCALE - t * 0.035) * Math.PI * 4
        p.px = p.x
        p.py = p.y
        p.x += Math.cos(a) * SPEED * dt
        p.y += Math.sin(a) * SPEED * dt
        // 出界回绕：跳变不画线，避免横贯画面的长线
        if (p.x < 0 || p.x > W || p.y < 0 || p.y > H) {
          p.x = rand() * W
          p.y = rand() * H
          p.px = p.x
          p.py = p.y
        }
      }
    },
    draw(ctx: any) {
      // 半透明底色覆盖 → 拖尾；首帧/resize 后不透明铺底
      ctx.fillStyle = needBase ? palette[0] : hexA(palette[0], 0.055)
      ctx.fillRect(0, 0, W, H)
      needBase = false
      ctx.lineWidth = 1.2
      for (const p of ps) {
        ctx.strokeStyle = hexA(p.c, 0.5)
        ctx.beginPath()
        ctx.moveTo(p.px, p.py)
        ctx.lineTo(p.x, p.y)
        ctx.stroke()
      }
    },
    resize(nw: number, nh: number) {
      W = nw
      H = nh
      needBase = true // trail 类 resize 必须重置
    },
  }
}

/* ==================== aurora-wave 极光 ====================
 * 6 条水平光带：noise 调制的正弦叠加坡度曲线，半透明渐变填充，缓慢流动。
 * 底色冰白偏青（palette[0]）。
 */
function createAuroraWave(seed: string, palette: string[], w: number, h: number): GenArt {
  const BANDS = 6
  const noise = createNoise2D(seed)
  const rand = mulberry32(fnv1a(seed + '|aurora'))
  let t = 0
  let W = w
  let H = h

  const bands = Array.from({ length: BANDS }, (_, i) => ({
    base: 0.24 + i * 0.115, // 基线（高度比例）
    color: palette[1 + (i % (palette.length - 1))],
    phase: rand() * Math.PI * 2,
    speed: 0.35 + i * 0.07,
    amp: 0.045 + rand() * 0.03, // 振幅（高度比例）
  }))

  return {
    step(dt: number) {
      t += dt
    },
    draw(ctx: any) {
      ctx.fillStyle = palette[0]
      ctx.fillRect(0, 0, W, H)
      const stepX = Math.max(10, W / 48)
      for (const b of bands) {
        // noise 缓慢调制振幅与相位，形成"坡度"变化
        const mod = noise(t * 0.06 + b.phase, b.phase * 3) // [-1,1]
        ctx.beginPath()
        ctx.moveTo(0, H)
        for (let x = 0; x <= W + stepX; x += stepX) {
          const y =
            H * b.base +
            Math.sin(x * 0.008 + b.phase + t * b.speed) * H * b.amp * (1 + mod * 0.4) +
            Math.sin(x * 0.017 - t * b.speed * 1.6 + b.phase * 2) * H * b.amp * 0.45
          ctx.lineTo(x, y)
        }
        ctx.lineTo(W, H)
        ctx.closePath()
        const g = ctx.createLinearGradient(0, H * (b.base - b.amp * 2), 0, H)
        g.addColorStop(0, hexA(b.color, 0.32))
        g.addColorStop(1, hexA(b.color, 0))
        ctx.fillStyle = g
        ctx.fill()
      }
    },
    resize(nw: number, nh: number) {
      W = nw
      H = nh
    },
  }
}

/* ==================== star-web 星网 ====================
 * ~70 粒子漂浮（边界回绕），距离 < 阈值连线（透明度随距离衰减），
 * 粒子大小微脉动。底色深夜蓝（palette[0]）。
 */
function createStarWeb(seed: string, palette: string[], w: number, h: number): GenArt {
  const N = 70
  const rand = mulberry32(fnv1a(seed + '|star'))
  let t = 0
  let W = w
  let H = h

  const ps = Array.from({ length: N }, (_, i) => ({
    x: rand() * w,
    y: rand() * h,
    vx: (rand() - 0.5) * 14, // px/s，慢速漂浮
    vy: (rand() - 0.5) * 14,
    r: 1.2 + rand() * 1.6,
    ph: rand() * Math.PI * 2,
    c: palette[1 + (i % (palette.length - 1))],
  }))

  return {
    step(dt: number) {
      t += dt
      for (const p of ps) {
        p.x += p.vx * dt
        p.y += p.vy * dt
        // 边界回绕
        if (p.x < -4) p.x = W + 4
        if (p.x > W + 4) p.x = -4
        if (p.y < -4) p.y = H + 4
        if (p.y > H + 4) p.y = -4
      }
    },
    draw(ctx: any) {
      ctx.fillStyle = palette[0]
      ctx.fillRect(0, 0, W, H)
      const TH = Math.min(120, Math.max(70, W * 0.16)) // 连线阈值
      ctx.lineWidth = 1
      for (let i = 0; i < ps.length; i++) {
        for (let j = i + 1; j < ps.length; j++) {
          const dx = ps[i].x - ps[j].x
          const dy = ps[i].y - ps[j].y
          const d = Math.sqrt(dx * dx + dy * dy)
          if (d < TH) {
            ctx.strokeStyle = hexA(palette[1], (1 - d / TH) * 0.4)
            ctx.beginPath()
            ctx.moveTo(ps[i].x, ps[i].y)
            ctx.lineTo(ps[j].x, ps[j].y)
            ctx.stroke()
          }
        }
      }
      for (const p of ps) {
        // 大小微脉动
        const r = p.r * (1 + 0.25 * Math.sin(t * 2 + p.ph))
        ctx.fillStyle = hexA(p.c, 0.9)
        ctx.beginPath()
        ctx.arc(p.x, p.y, Math.max(0.6, r), 0, Math.PI * 2)
        ctx.fill()
      }
    },
    resize(nw: number, nh: number) {
      W = nw
      H = nh
    },
  }
}

/* ==================== lava-neon 霓虹熔岩 ====================
 * 7 个 metaball 圆沿 Lissajous 轨道运动，radial 渐变 + 'lighter' 叠加发光
 * （工程近似，不做逐像素阈值，保证 30fps）。底色深灰黑（palette[0]）。
 */
function createLavaNeon(seed: string, palette: string[], w: number, h: number): GenArt {
  const N = 7
  const rand = mulberry32(fnv1a(seed + '|lava'))
  let t = 0
  let W = w
  let H = h

  const balls = Array.from({ length: N }, (_, i) => ({
    ax: 0.22 + rand() * 0.2, // x 振幅（宽度比例）
    ay: 0.18 + rand() * 0.18, // y 振幅（高度比例）
    fa: 0.25 + rand() * 0.4, // Lissajous 频率
    fb: 0.25 + rand() * 0.4,
    px: rand() * Math.PI * 2,
    py: rand() * Math.PI * 2,
    r: 0.13 + rand() * 0.09, // 半径（高度比例）
    c: palette[1 + (i % (palette.length - 1))],
  }))

  return {
    step(dt: number) {
      t += dt
    },
    draw(ctx: any) {
      ctx.fillStyle = palette[0]
      ctx.fillRect(0, 0, W, H)
      ctx.globalCompositeOperation = 'lighter'
      for (const b of balls) {
        const x = W / 2 + W * b.ax * Math.sin(b.fa * t + b.px)
        const y = H / 2 + H * b.ay * Math.cos(b.fb * t + b.py)
        const r = H * b.r
        const g = ctx.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, hexA(b.c, 0.55))
        g.addColorStop(0.55, hexA(b.c, 0.22))
        g.addColorStop(1, hexA(b.c, 0))
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalCompositeOperation = 'source-over'
    },
    resize(nw: number, nh: number) {
      W = nw
      H = nh
    },
  }
}
