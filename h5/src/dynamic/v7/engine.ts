// V7 十款动态背景 Canvas 2D 渲染引擎（纯 2D，无 WebGL / 无像素小人）
// ⚠️ 与 h5 端（h5/src/dynamic/v7/engine.ts）逐行同步维护，修改请同步双端。
// 视觉分层：三色基底 → 多层径向/线性渐变光斑 → 正弦/值噪声位移波形路径 → 底部压暗 → 128×128 噪点纹理叠加
// 坐标约定：u = x/W ∈ [0,1]，v = 1 - y/H ∈ [0,1]（与 V7 GLSL uv 一致，便于对照移植）
import { getV7Theme, V7_DIRECTIONS, V7ThemePreset } from './themes'
import { clamp, fbm, fract, hexToRgb, mix, mixRgb, noise2, rgbCss, Rgb, smoothstep } from './math'

export interface V7RendererOptions {
  width: number
  height: number
  dpr?: number
  themeKey?: string
  staticFrame?: boolean
  /** 宿主平台提供 128×128 噪点离屏画布（小程序 Taro.createOffscreenCanvas / H5 document.createElement） */
  createGrainTile?: () => any
}

export interface V7Renderer {
  resize(width: number, height: number, dpr?: number): void
  setTheme(themeKey?: string): void
  /** 推进动画时间并绘制一帧（dt 秒，调用方负责 30fps 限帧与 dt 限幅） */
  tick(dt: number): void
  /** 绘制指定时刻的单帧（静态缩略图 / 省流模式 / 冒烟测试） */
  renderAt(time: number): void
  dispose(): void
}

const TAU = Math.PI * 2

function quadThrough(ctx: any, pts: Array<[number, number]>): void {
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2
    const my = (pts[i][1] + pts[i + 1][1]) / 2
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my)
  }
  const last = pts[pts.length - 1]
  ctx.lineTo(last[0], last[1])
}

function radialBlob(
  ctx: any,
  x: number,
  y: number,
  r: number,
  stops: Array<[number, Rgb, number]>
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(r, 1))
  for (const [pos, col, alpha] of stops) g.addColorStop(pos, rgbCss(col, alpha))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1e5, 1e5)
}

export function createV7Renderer(ctx: any, options: V7RendererOptions): V7Renderer {
  let W = Math.max(1, options.width)
  let H = Math.max(1, options.height)
  let dpr = Math.min(options.dpr || 1, 2)
  let preset: V7ThemePreset = getV7Theme(options.themeKey)
  let c0: Rgb = [0, 0, 0]
  let c1: Rgb = [0, 0, 0]
  let c2: Rgb = [0, 0, 0]
  let time = 0
  let grainPattern: any = null
  let disposed = false

  function refreshColors(): void {
    c0 = hexToRgb(preset.colors[0])
    c1 = hexToRgb(preset.colors[1])
    c2 = hexToRgb(preset.colors[2])
  }
  refreshColors()

  function ensureGrain(): void {
    if (grainPattern) return
    try {
      const tile = options.createGrainTile?.()
      if (tile && typeof ctx.createPattern === 'function') {
        grainPattern = ctx.createPattern(tile, 'repeat')
      }
    } catch {
      grainPattern = null
    }
  }

  /* ---------- 0. 流体渐变 flow ---------- */
  function drawFlow(t: number): void {
    const phase = ((t % 12) / 12) * TAU
    const [dx, dy] = V7_DIRECTIONS[preset.direction]
    const ax = -dy
    const ay = dx
    const ox = Math.cos(phase)
    const oy = Math.sin(phase)
    const warpX = fbm(ox * 1.65, oy * 1.65) - 0.5
    const warpY = fbm(-ox * 1.42 + 3.1, -oy * 1.42 + 7.7) - 0.5
    const travel = (preset.travel ?? 0.42) * Math.sin(phase - 0.37)
    const sweep = (preset.sweep ?? 0.22) * Math.sin(phase - 0.5)

    const bg = ctx.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0, rgbCss(mixRgb(c0, c2, 0.18)))
    bg.addColorStop(0.55, rgbCss(c0))
    bg.addColorStop(1, rgbCss(mixRgb(c0, [0, 0, 0], 0.25)))
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    const bAlong = travel + 0.16
    const bAcross = 0.13 + 0.09 * Math.sin(phase)
    const bx = (0.5 + bAlong * dx + bAcross * ax + warpX * 0.24) * W
    const by = (0.5 + bAlong * dy + bAcross * ay + warpY * 0.24) * H
    const R = Math.max(W, H) * 0.78
    radialBlob(ctx, bx, by, R, [
      [0, c1, 0.95],
      [0.35, mixRgb(c1, c2, 0.3), 0.62],
      [0.72, mixRgb(c0, c1, 0.4), 0.22],
      [1, c0, 0],
    ])

    const lAlong = travel - 0.2
    const lAcross = -0.14 - 0.1 * Math.sin(phase)
    const lx = (0.5 + lAlong * dx + lAcross * ax - warpY * 0.22) * W
    const ly = (0.5 + lAlong * dy + lAcross * ay + warpX * 0.22) * H
    radialBlob(ctx, lx, ly, R * 0.88, [
      [0, mixRgb(c2, [255, 255, 255], 0.12), 0.82],
      [0.42, c2, 0.42],
      [1, c0, 0],
    ])

    const contrast = preset.flowContrast ?? 0
    const glint = (0.55 + 0.45 * Math.sin(phase - 0.4)) * 0.16 * (contrast + 0.3)
    const sg = ctx.createLinearGradient(W * 0.15, H * 0.85, W * 0.85, H * 0.15)
    sg.addColorStop(0, 'rgba(99,255,255,0)')
    sg.addColorStop(0.5 + sweep * 0.2, `rgba(99,255,255,${clamp(glint, 0, 0.3)})`)
    sg.addColorStop(1, 'rgba(99,255,255,0)')
    ctx.fillStyle = sg
    ctx.fillRect(0, 0, W, H)
  }

  /* ---------- 1. 光谱构成 spectrum ---------- */
  function drawSpectrum(t: number): void {
    const phase = (t % 8) / 8
    const approach = smoothstep(0.02, 0.43, phase)
    const sweep = smoothstep(0.4, 0.67, phase)
    const leave = smoothstep(0.71, 0.92, phase)
    const front = -1.38 + 0.48 * approach + 2.29 * sweep + 0.8 * leave
    const breadth = 0.63 + 2.15 * sweep
    const exit = 1 - leave
    if (exit <= 0.002) {
      ctx.fillStyle = rgbCss(c0)
      ctx.fillRect(0, 0, W, H)
      return
    }

    ctx.fillStyle = rgbCss(c0)
    ctx.fillRect(0, 0, W, H)

    const S = Math.max(W, H)
    const scale = S / 1.65
    const warm: Rgb = [255, 173, 56]
    const middle = mixRgb([250, 66, 99], c1, 0.38)
    const cool = mixRgb(c2, [26, 161, 240], 0.42)

    ctx.save()
    ctx.translate(W / 2, H / 2)
    ctx.rotate(-Math.atan2(0.46, 1))
    const headX = front * scale * 0.72
    const tailX = headX - breadth * scale * 0.72

    ctx.beginPath()
    const ySpan = S * 0.85
    ctx.moveTo(tailX - 4, -ySpan)
    for (let i = 0; i <= 32; i++) {
      const px = tailX + ((headX - tailX + 6) * i) / 32
      const axis = 0.037 * Math.sin((px / scale) * 4 + sweep * 2) * scale
      ctx.lineTo(px, axis - ySpan)
    }
    for (let i = 32; i >= 0; i--) {
      const px = tailX + ((headX - tailX + 6) * i) / 32
      const axis = 0.037 * Math.sin((px / scale) * 4 + sweep * 2) * scale
      ctx.lineTo(px, axis + ySpan)
    }
    ctx.closePath()
    ctx.clip()

    const tailFade = 1 - smoothstep(breadth * 0.6, Math.max(breadth * 0.6 + 0.01, breadth - 0.48 * leave), breadth)
    const alpha = 0.88 * exit * (0.55 + 0.45 * tailFade)
    const g = ctx.createLinearGradient(tailX, 0, headX, 0)
    g.addColorStop(0, rgbCss(cool, 0))
    g.addColorStop(0.22, rgbCss(cool, alpha * 0.9))
    g.addColorStop(0.52, rgbCss(middle, alpha))
    g.addColorStop(0.78, rgbCss(warm, alpha * 0.95))
    g.addColorStop(0.94, rgbCss(warm, alpha * 0.65))
    g.addColorStop(1, rgbCss(warm, 0))
    ctx.fillStyle = g
    ctx.fillRect(tailX - 8, -ySpan, headX - tailX + 16, ySpan * 2)

    const rim = ctx.createLinearGradient(headX - 10, 0, headX + 6, 0)
    rim.addColorStop(0, rgbCss(warm, 0))
    rim.addColorStop(0.5, rgbCss(warm, 0.3 * exit))
    rim.addColorStop(1, rgbCss(warm, 0))
    ctx.fillStyle = rim
    ctx.fillRect(headX - 12, -ySpan, 20, ySpan * 2)
    ctx.restore()

    radialBlob(ctx, W * 0.25, H * 0.5, S * 0.55, [
      [0, c1, 0.1 * exit],
      [1, c0, 0],
    ])
  }

  /* ---------- 2. 等离子 plasma ---------- */
  function drawPlasma(t: number): void {
    const cycle = Math.floor(t / 7)
    const phase = t % 7
    const parity = cycle % 2
    const incoming = parity ? c2 : c1
    const previous = parity ? c1 : c2
    const travel = smoothstep(0, 4.4, phase)
    const waveTime = (t * Math.PI) / 7

    const base = ctx.createLinearGradient(0, 0, W, H)
    const fade = 0.64 * (1 - smoothstep(0, 1.55, phase))
    base.addColorStop(0, rgbCss(mixRgb(c0, previous, fade * 0.5)))
    base.addColorStop(1, rgbCss(mixRgb(c0, previous, fade)))
    ctx.fillStyle = base
    ctx.fillRect(0, 0, W, H)

    const wave =
      (Math.sin(0.6 + waveTime) +
        Math.sin(0.96 - waveTime) +
        Math.sin(1.19 + waveTime) +
        Math.sin(1.5 - waveTime)) * 0.25
    const ridge = smoothstep(-0.5, 0.62, wave)
    const amp = ridge * 0.2 * smoothstep(0, 0.65, phase)

    radialBlob(ctx, W * (0.3 + 0.1 * Math.sin(waveTime)), H * (0.35 + 0.12 * Math.cos(waveTime)), Math.max(W, H) * 0.65, [
      [0, incoming, amp + 0.08],
      [1, c0, 0],
    ])
    radialBlob(ctx, W * (0.72 + 0.08 * Math.cos(waveTime)), H * (0.65 + 0.1 * Math.sin(waveTime)), Math.max(W, H) * 0.6, [
      [0, mixRgb(incoming, [255, 255, 255], 0.15), amp * 0.8],
      [1, c0, 0],
    ])

    const pulse = smoothstep(0, 0.65, phase) * (1 - smoothstep(4.32, 4.88, phase))
    if (pulse > 0.003) {
      ctx.save()
      const dx = parity ? -0.66 : 0.66
      const dy = 0.34
      const cx = W * 0.5 + (travel - 0.5) * W * 1.35 * (parity ? -1 : 1)
      const cy = H * 0.5
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 40; i++) {
        const s = -0.75 + (1.5 * i) / 40
        const bend = 0.08 * Math.sin(s * 4 + travel * Math.PI) * Math.sin(travel * Math.PI)
        pts.push([cx - dy * s * W + bend * W * 0.2, cy + dx * s * W + bend * H])
      }
      const layers: Array<[number, number]> = [
        [26, 0.08],
        [12, 0.16],
        [5, 0.36],
        [1.6, 0.85],
      ]
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      for (const [lw, a] of layers) {
        ctx.beginPath()
        quadThrough(ctx, pts)
        ctx.strokeStyle = rgbCss(incoming, a * pulse * 0.8)
        ctx.lineWidth = lw
        ctx.stroke()
      }
      ctx.restore()
    }

    const wash = smoothstep(4.4, 5.45, phase)
    if (wash > 0) {
      const wg = ctx.createLinearGradient(0, 0, W, H)
      wg.addColorStop(0, rgbCss(mixRgb(c0, incoming, 0.64), 0))
      wg.addColorStop(clamp(wash * 1.1 - 0.1, 0, 1), rgbCss(mixRgb(c0, incoming, 0.64), 0))
      wg.addColorStop(clamp(wash * 1.1 + 0.08, 0, 1), rgbCss(mixRgb(c0, incoming, 0.64), 0.95))
      wg.addColorStop(1, rgbCss(mixRgb(c0, incoming, 0.64), 0.95))
      ctx.fillStyle = wg
      ctx.fillRect(0, 0, W, H)
    }
  }

  /* ---------- 5. 远山 mountain ---------- */
  function drawMountain(t: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, rgbCss(mixRgb(c1, c0, 0.52)))
    sky.addColorStop(0.55, rgbCss(mixRgb(c1, [24, 50, 82], 0.35)))
    sky.addColorStop(1, rgbCss([16, 38, 62]))
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)

    radialBlob(ctx, W * 0.72, H * 0.43, H * 0.42, [
      [0, c2, 0.28],
      [0.45, c0, 0.12],
      [1, c1, 0],
    ])

    const inks: Array<[Rgb, Rgb]> = [
      [mixRgb(c1, c0, 0.42), mixRgb(c1, [20, 44, 74], 0.35)],
      [mixRgb(c1, c0, 0.2), mixRgb(c1, [18, 40, 68], 0.5)],
      [mixRgb(c1, [18, 42, 70], 0.35), mixRgb(c1, [10, 26, 46], 0.6)],
    ]
    for (let j = 0; j < 3; j++) {
      const pts: Array<[number, number]> = []
      const N = 44
      for (let s = 0; s <= N; s++) {
        const ux = s / N
        const xn =
          ux * (2.4 + j * 0.95) +
          j * 2.51 +
          Math.sin(t * (0.56 + j * 0.22) + j) * (0.12 + j * 0.06)
        const ridge =
          0.47 - j * 0.085 + 0.2 * noise2(xn, 2 + j) + 0.047 * noise2(xn * 3.4, 8 + j)
        pts.push([ux * W, H * (0.94 - ridge * 0.76)])
      }
      ctx.beginPath()
      ctx.moveTo(-2, H + 2)
      ctx.lineTo(pts[0][0], pts[0][1])
      quadThrough(ctx, pts)
      ctx.lineTo(W + 2, H + 2)
      ctx.closePath()
      const mg = ctx.createLinearGradient(0, H * 0.3, 0, H)
      mg.addColorStop(0, rgbCss(inks[j][0]))
      mg.addColorStop(1, rgbCss(inks[j][1]))
      ctx.fillStyle = mg
      ctx.fill()

      ctx.beginPath()
      quadThrough(ctx, pts)
      ctx.strokeStyle = rgbCss(c0, 0.18 - j * 0.04)
      ctx.lineWidth = 1.2
      ctx.stroke()

      if (j < 2) {
        const mist = ctx.createLinearGradient(0, H * (0.42 + j * 0.12), 0, H * (0.58 + j * 0.12))
        mist.addColorStop(0, rgbCss(c2, 0))
        mist.addColorStop(0.5, rgbCss(c2, 0.07))
        mist.addColorStop(1, rgbCss(c2, 0))
        ctx.fillStyle = mist
        ctx.fillRect(0, H * (0.38 + j * 0.12), W, H * 0.22)
      }
    }
  }

  /* ---------- 6. 日照弥散 sunset ---------- */
  function drawSunset(t: number): void {
    const phase = t % 18
    const dusk = smoothstep(7, 13, phase) * (1 - smoothstep(15, 18, phase))
    const reveal = smoothstep(1, 7, phase) * (1 - smoothstep(14, 18, phase))

    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, rgbCss(mixRgb([52, 84, 112], c1, dusk * 0.35)))
    sky.addColorStop(0.55, rgbCss(mixRgb([104, 132, 148], c1, dusk * 0.62)))
    sky.addColorStop(1, rgbCss(mixRgb([58, 62, 84], c1, dusk * 0.4)))
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)

    const sunX = W * 0.61
    const sunY = H * (0.42 + 0.12 * dusk)
    radialBlob(ctx, sunX, sunY, H * 0.36, [
      [0, c2, 0.12 + 0.34 * reveal],
      [0.35, c1, 0.12 + 0.16 * reveal],
      [1, c1, 0],
    ])
    if (reveal > 0.01) {
      const sunR = H * 0.052
      const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR * 1.6)
      sg.addColorStop(0, rgbCss([255, 248, 224], 0.95 * reveal))
      sg.addColorStop(0.55, rgbCss(c2, 0.9 * reveal))
      sg.addColorStop(1, rgbCss(c2, 0))
      ctx.fillStyle = sg
      ctx.beginPath()
      ctx.arc(sunX, sunY, sunR * 1.6, 0, TAU)
      ctx.fill()
    }

    const cloudTop: Array<[number, number]> = []
    const cloudBot: Array<[number, number]> = []
    const N = 40
    for (let s = 0; s <= N; s++) {
      const ux = s / N
      const shape =
        0.58 -
        0.37 * reveal -
        0.095 * noise2(ux * 4 + reveal, 2) -
        0.07 * noise2(ux * 5 + reveal, 3)
      const cy = (1 - shape) * H
      cloudTop.push([ux * W, cy - H * 0.09])
      cloudBot.push([ux * W, cy + H * 0.09])
    }
    ctx.beginPath()
    ctx.moveTo(-2, H + 2)
    quadThrough(ctx, cloudTop)
    for (let s = N; s >= 0; s--) ctx.lineTo(cloudBot[s][0], cloudBot[s][1])
    ctx.closePath()
    const cg = ctx.createLinearGradient(0, H * 0.3, 0, H)
    cg.addColorStop(0, rgbCss(mixRgb(mixRgb(c0, [0, 0, 0], 0.17), mixRgb(c1, c2, 0.24), dusk * 0.77)))
    cg.addColorStop(1, rgbCss(mixRgb([34, 42, 62], c1, dusk * 0.45)))
    ctx.fillStyle = cg
    ctx.fill()
  }

  /* ---------- 11. 潮汐下沉 sinkingTide ---------- */
  function drawSinkingTide(t: number): void {
    const bg = ctx.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0, rgbCss(mixRgb(c0, c1, 0.25)))
    bg.addColorStop(0.55, rgbCss(c0))
    bg.addColorStop(1, rgbCss(mixRgb(c0, [0, 0, 0], 0.2)))
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    radialBlob(ctx, W * 0.64, H * 0.34, Math.max(W, H) * 0.6, [
      [0, c2, 0.16],
      [1, c0, 0],
    ])

    for (let layer = 0; layer < 2; layer++) {
      const center = 0.5 + 0.11 * Math.sin(t * 0.46 + layer * 0.75)
      const phase = fract(t * (0.103 + layer * 0.014) + layer * 0.32)
      const descent = smoothstep(0.08, 0.9, phase)
      const life = smoothstep(0.01, 0.22, phase) * (1 - smoothstep(0.73, 1, phase))
      if (life <= 0.003) continue

      const pts: Array<[number, number]> = []
      const N = 44
      for (let s = 0; s <= N; s++) {
        const ux = s / N
        const fold = smoothstep(center - 0.18, center + 0.15, ux)
        const crest =
          1.02 -
          0.22 * layer -
          0.87 * descent +
          0.27 * (fold - 0.5) +
          0.045 * Math.sin(ux * 6 + layer * 1.5 + t * 0.48)
        pts.push([ux * W, (1 - crest) * H * 0.92 - H * 0.02])
      }
      ctx.beginPath()
      ctx.moveTo(-2, -2)
      ctx.lineTo(W + 2, -2)
      for (let s = N; s >= 0; s--) ctx.lineTo(pts[s][0], pts[s][1])
      ctx.closePath()
      const width = mix(0.082, 0.189, descent) + layer * 0.024
      const wg = ctx.createLinearGradient(0, Math.max(0, pts[Math.floor(N / 2)][1] - H * 0.2), 0, pts[Math.floor(N / 2)][1] + H * 0.05)
      wg.addColorStop(0, rgbCss(mixRgb(c1, c0, 0.2), 0))
      wg.addColorStop(0.6, rgbCss(mixRgb(c1, c2, 0.18), 0.65 * life))
      wg.addColorStop(1, rgbCss(mixRgb(c1, c2, 0.39), 0.8 * life))
      ctx.fillStyle = wg
      ctx.fill()

      ctx.beginPath()
      quadThrough(ctx, pts)
      ctx.strokeStyle = rgbCss(mixRgb(c2, [237, 222, 196], 0.35), life * (0.32 + 0.2 * smoothstep(0.44, 0.82, noise2(t * 0.38, layer * 3.7))))
      ctx.lineWidth = 1.4 + width * 4
      ctx.stroke()

      ctx.beginPath()
      quadThrough(ctx, pts)
      ctx.strokeStyle = rgbCss(c2, life * 0.16)
      ctx.lineWidth = 8
      ctx.stroke()
    }
  }

  /* ---------- 7. 潮汐晕染 tide ---------- */
  function drawTide(t: number): void {
    const bg = ctx.createLinearGradient(0, 0, W * 0.3, H)
    bg.addColorStop(0, rgbCss(mixRgb(c2, [77, 249, 235], 0.25)))
    bg.addColorStop(0.32, rgbCss([77, 249, 235]))
    bg.addColorStop(0.62, rgbCss(c1))
    bg.addColorStop(1, rgbCss(c0))
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    const shallows = mixRgb(c1, [77, 249, 235], 0.55)
    for (let j = 0; j < 2; j++) {
      const phase = fract(t * 0.096 + j * 0.18 + 0.025)
      const advance =
        (0.18 * smoothstep(0.04, 0.42, phase) + 0.82 * smoothstep(0.41, 0.63, phase)) *
        (1 - smoothstep(0.65, 1, phase))
      const pts: Array<[number, number]> = []
      const N = 44
      for (let s = 0; s <= N; s++) {
        const ux = s / N
        const x = ux - 0.5
        const shoulder = x * x * 0.19 + 0.12 * x
        const ridge =
          0.4 -
          0.11 * j +
          (0.77 - 0.04 * j) * advance +
          shoulder +
          0.025 * Math.sin(4.5 * x + t * 0.34 + j)
        pts.push([ux * W, (1 - ridge) * H])
      }
      ctx.beginPath()
      ctx.moveTo(-2, H + 2)
      quadThrough(ctx, pts)
      ctx.lineTo(W + 2, H + 2)
      ctx.closePath()
      const midY = pts[Math.floor(N / 2)][1]
      const water = ctx.createLinearGradient(0, midY, 0, H)
      water.addColorStop(0, rgbCss(mixRgb(c1, shallows, j * 0.53), 0.72))
      water.addColorStop(1, rgbCss(mixRgb(c0, shallows, 0.25), 0.88))
      ctx.fillStyle = water
      ctx.fill()

      const foam = smoothstep(0.26, 0.62, phase) * (1 - smoothstep(0.67, 0.9, phase))
      ctx.beginPath()
      quadThrough(ctx, pts)
      ctx.strokeStyle = rgbCss([255, 245, 245], 0.35 + foam * (0.35 + 0.15 * j))
      ctx.lineWidth = 2.2 - j * 0.5
      ctx.stroke()

      ctx.beginPath()
      quadThrough(ctx, pts)
      ctx.strokeStyle = rgbCss([255, 255, 255], 0.12 + foam * 0.12)
      ctx.lineWidth = 9
      ctx.stroke()
    }
  }

  /* ---------- 8. 蓝弧 blueArc ---------- */
  function drawBlueArc(t: number): void {
    const phase = (t % 9) / 9
    const travel = smoothstep(0, 0.44, phase)
    const hit = smoothstep(0.432, 0.485, phase)
    const fill = smoothstep(0.465, 0.77, phase)
    const clear = smoothstep(0.88, 1, phase)
    const head = mix(-0.12, 1.025, travel)

    const bg = ctx.createRadialGradient(W * 0.2, H * 0.9, 0, W * 0.5, H * 0.5, Math.max(W, H))
    bg.addColorStop(0, rgbCss(mixRgb(c0, c1, 0.25)))
    bg.addColorStop(1, rgbCss(c0))
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    const curvePts: Array<[number, number]> = []
    const N = 48
    for (let s = 0; s <= N; s++) {
      const ux = s / N
      const curve = 0.48 + 0.14 * ux + 0.24 * ux * ux + 0.037 * Math.sin(ux * Math.PI)
      curvePts.push([ux * W, (1 - curve) * H])
    }

    if (fill > 0.002 && clear < 0.998) {
      const sky = mixRgb(c2, [125, 218, 255], smoothstep(0.69, 0.87, phase))
      const blue = mixRgb(c1, sky, smoothstep(0.52, 0.83, phase))
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(-2, H + 2)
      for (let s = 0; s <= N; s++) {
        if (curvePts[s][0] <= head * W + 12) ctx.lineTo(curvePts[s][0], curvePts[s][1])
      }
      ctx.lineTo(Math.min(head * W + 12, W + 2), H + 2)
      ctx.closePath()
      ctx.clip()
      const fg = ctx.createLinearGradient(0, H, W * 0.85, H * 0.15)
      fg.addColorStop(0, rgbCss(blue, hit * (1 - clear)))
      fg.addColorStop(0.65, rgbCss(blue, hit * (1 - clear) * 0.85))
      fg.addColorStop(1, rgbCss(sky, hit * (1 - clear) * 0.7))
      ctx.fillStyle = fg
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
    }

    const warmT = clamp((head - 0.1) / 0.9, 0, 1)
    const warm = mixRgb([255, 107, 18], [255, 201, 74], warmT)
    if (hit < 1) {
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(curvePts[0][0], curvePts[0][1])
      for (let s = 1; s <= N; s++) {
        if (curvePts[s - 1][0] >= head * W) break
        ctx.lineTo(curvePts[s][0], curvePts[s][1])
      }
      ctx.lineCap = 'round'
      ctx.strokeStyle = rgbCss(warm, 0.18 * (1 - hit))
      ctx.lineWidth = 14
      ctx.stroke()
      ctx.strokeStyle = rgbCss(warm, 0.85 * (1 - hit))
      ctx.lineWidth = 2.4
      ctx.stroke()
      ctx.restore()
    }

    const arcAlpha = smoothstep(0.435, 0.57, phase) * (1 - clear)
    if (arcAlpha > 0.003) {
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(0, curvePts[0][1])
      quadThrough(ctx, curvePts)
      ctx.strokeStyle = rgbCss(c2, arcAlpha * 0.25)
      ctx.lineWidth = 12
      ctx.stroke()
      ctx.strokeStyle = rgbCss(c2, arcAlpha * 0.9)
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.restore()
    }
  }

  /* ---------- 9 / 10. 珊瑚流光 coralGlow / 绯青流 redCurrent ---------- */
  function drawChromatic(t: number, redVariant: number): void {
    const phase = (t % 12) * 0.25
    const stepIndex = Math.floor(phase)
    const blend = smoothstep(0, 1, fract(phase))
    const gather = Math.sin(blend * Math.PI)
    const weights: [number, number, number] =
      stepIndex < 0.5
        ? [1 - blend, blend, 0]
        : stepIndex < 1.5
          ? [0, 1 - blend, blend]
          : [blend, 0, 1 - blend]
    const wsum = (a: number, b: number, c: number) =>
      weights[0] * a + weights[1] * b + weights[2] * c

    const warmX = wsum(-0.05, 0.08, 0.02) * (1 - redVariant) + wsum(0.04, 0.1, 1.04) * redVariant
    const warmY = wsum(0.59, 0.63, 0.91) * (1 - redVariant) + wsum(0.74, 0.92, 0.62) * redVariant
    const coolX = wsum(0.82, 0.68, 0.7) * (1 - redVariant) + wsum(0.83, 0.62, 0.48) * redVariant
    const coolY = wsum(0.18, 0.51, 0.83) * (1 - redVariant) + wsum(0.14, 0.56, 0.36) * redVariant

    const meetX = mix(warmX, coolX, 0.53)
    const meetY = mix(warmY, coolY, 0.53)
    const wx = mix(warmX, meetX, gather * 0.31)
    const wy = mix(warmY, meetY, gather * 0.31)
    const cx = mix(coolX, meetX, gather * 0.43)
    const cy = mix(coolY, meetY, gather * 0.43)

    const bg = ctx.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0, rgbCss(mixRgb(c0, [0, 0, 0], 0.12)))
    bg.addColorStop(1, rgbCss(c0))
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    const warmAccent = mixRgb([255, 161, 107], [253, 110, 140], redVariant)
    const warmInk = mixRgb(c1, warmAccent, 0.42 * weights[1] + 0.25 * weights[2])
    const coolAccent = mixRgb([26, 168, 224], [168, 250, 240], redVariant)
    const coolInk = mixRgb(c2, coolAccent, 0.48 * weights[2])

    ctx.save()
    ctx.translate(W * 0.5, H * 0.5)
    ctx.rotate(0.04 * Math.sin(phase * 2.094))
    ctx.translate(-W * 0.5, -H * 0.5)

    radialBlob(ctx, wx * W, (1 - wy) * H, Math.max(W, H) * 0.82, [
      [0, warmInk, 0.9],
      [0.42, mixRgb(c0, warmInk, 0.7), 0.55],
      [1, c0, 0],
    ])
    radialBlob(ctx, cx * W, (1 - cy) * H, Math.max(W, H) * 0.85, [
      [0, coolInk, 0.79 + 0.12 * weights[2]],
      [0.45, mixRgb(c0, coolInk, 0.65), 0.5],
      [1, c0, 0],
    ])

    let newColor = mixRgb([171, 135, 201], [235, 95, 139], redVariant)
    newColor = mixRgb(newColor, [128, 196, 222], weights[2] * 0.76)
    const overlap = smoothstep(0.16, 0.66, gather * 0.55) * gather
    radialBlob(ctx, (wx * 0.5 + cx * 0.5) * W, (1 - (wy * 0.5 + cy * 0.5)) * H, Math.max(W, H) * 0.42, [
      [0, newColor, 0.58 * overlap],
      [1, newColor, 0],
    ])
    ctx.restore()
  }

  function applyBottomScrim(): void {
    const strength = preset.key === 'mountain' || preset.key === 'sunset' ? 0.28 : 0.37
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, 'rgba(4,12,24,0)')
    g.addColorStop(0.45, 'rgba(4,12,24,0)')
    g.addColorStop(1, `rgba(4,12,24,${strength})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }

  function applyGrain(): void {
    ensureGrain()
    if (!grainPattern) return
    ctx.save()
    const amount = preset.noise ?? 0.06
    try {
      ctx.globalCompositeOperation = 'overlay'
      ctx.globalAlpha = clamp(amount * 1.8, 0.04, 0.14)
    } catch {
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = clamp(amount * 0.4, 0.02, 0.05)
    }
    ctx.fillStyle = grainPattern
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }

  function renderAt(t: number): void {
    if (disposed || !ctx) return
    ctx.save()
    if (typeof ctx.setTransform === 'function') ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    switch (preset.key) {
      case 'flow':
        drawFlow(t)
        break
      case 'spectrum':
        drawSpectrum(t)
        break
      case 'plasma':
        drawPlasma(t)
        break
      case 'mountain':
        drawMountain(t)
        break
      case 'sunset':
        drawSunset(t)
        break
      case 'sinkingTide':
        drawSinkingTide(t)
        break
      case 'tide':
        drawTide(t)
        break
      case 'blueArc':
        drawBlueArc(t)
        break
      case 'redCurrent':
        drawChromatic(t, 1)
        break
      case 'coralGlow':
      default:
        drawChromatic(t, 0)
        break
    }
    applyBottomScrim()
    applyGrain()
    ctx.restore()
  }

  return {
    resize(width: number, height: number, nextDpr?: number) {
      W = Math.max(1, width)
      H = Math.max(1, height)
      if (nextDpr) dpr = Math.min(nextDpr, 2)
    },
    setTheme(themeKey?: string) {
      preset = getV7Theme(themeKey)
      refreshColors()
    },
    tick(dt: number) {
      if (disposed) return
      if (preset.motion) time += dt * preset.speed
      renderAt(time)
    },
    renderAt(t: number) {
      time = t
      renderAt(t)
    },
    dispose() {
      disposed = true
      grainPattern = null
    },
  }
}
