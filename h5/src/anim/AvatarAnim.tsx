import { useEffect, useRef, useState } from 'react'
import type { AnimConfig } from '../types'
import { getPixelAvatar, drawPixelSprite } from './pixelate'
import PixelPersonAnim from './PixelPersonAnim'

// 头像二维动画组件(ADR-007,渲染循环移植改写自 tinyworld PixelRoom.tsx)
// ⚠️ ADR-007 备选方案,当前未使用:动态展示区已改为
//    "特征提取卡通像素小人"(portraitFeatures + PixelPersonAnim),
//    头像照片正常直显,不再做整图像素化。文件保留备查。
// 像素画头像 + RAF 程序化动画:呼吸浮动、点击弹跳 + 撒花粒子
// 性能策略照搬 tinyworld:30fps 限帧、DPR≤2、IntersectionObserver 滚出视口暂停、
// dt 限幅、imageSmoothingEnabled=false、像素画离屏缓存

const HOP_TIME = 0.5 // 点击弹跳时长(秒)

// 撒花粒子的配色(霓虹糖果色)
const CONFETTI_COLORS = ['#f472b6', '#facc15', '#4ade80', '#60a5fa', '#a78bfa', '#fb923c']

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  color: string
}

interface AvatarAnimProps {
  avatarUrl: string
  animConfig?: AnimConfig | null // 可选调参输入,为空用默认参数
  name: string
  size?: number // 显示边长 css px,默认 160
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

export default function AvatarAnim({ avatarUrl, animConfig, name, size = 160 }: AvatarAnimProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const spriteRef = useRef<HTMLCanvasElement | null>(null)
  const particlesRef = useRef<Particle[]>([])
  const clockRef = useRef(0)
  const hopRef = useRef(0)
  const spawnRef = useRef<(() => void) | null>(null)
  const [failed, setFailed] = useState(false)

  const cfg = animConfig ?? {}
  const breathe = cfg.breathe !== false
  const confetti = cfg.confetti !== false

  // 像素化:头像 → 像素画离屏缓存;失败(跨域/加载错误)降级为随机像素小人
  useEffect(() => {
    let alive = true
    getPixelAvatar(avatarUrl, {
      pixelSize: cfg.pixelSize,
      paletteColors: cfg.paletteColors,
    }).then((canvas) => {
      if (!alive) return
      if (canvas) spriteRef.current = canvas
      else setFailed(true)
    })
    return () => {
      alive = false
    }
  }, [avatarUrl, cfg.pixelSize, cfg.paletteColors])

  // RAF 主循环:呼吸浮动 + 点击弹跳 + 撒花粒子
  useEffect(() => {
    if (failed) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2) // DPR≤2
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    let raf = 0
    let last = performance.now()

    // 在头像头顶撒一把彩色粒子
    const spawnConfetti = () => {
      for (let i = 0; i < 26; i++) {
        particlesRef.current.push({
          x: size / 2 + rand(-size * 0.2, size * 0.2),
          y: size * 0.18 + rand(-6, 6),
          vx: rand(-70, 70),
          vy: rand(-160, -50),
          life: rand(0.7, 1.3),
          color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        })
      }
    }
    spawnRef.current = spawnConfetti

    const update = (dt: number) => {
      clockRef.current += dt
      if (hopRef.current > 0) hopRef.current = Math.max(0, hopRef.current - dt)
      // 撒花粒子:重力 + 寿命
      const ps = particlesRef.current
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]
        p.life -= dt
        if (p.life <= 0) {
          ps.splice(i, 1)
          continue
        }
        p.vy += 340 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
      }
    }

    const draw = () => {
      const t = clockRef.current
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, size, size)
      let offY = 0
      if (hopRef.current > 0) offY -= Math.sin((1 - hopRef.current / HOP_TIME) * Math.PI) * size * 0.1 // 点击弹跳
      if (breathe) offY += Math.sin(t * 2) * size * 0.015 // 待机呼吸
      // 脚下阴影
      ctx.fillStyle = 'rgba(0,0,0,0.18)'
      ctx.beginPath()
      ctx.ellipse(size / 2, size - 4, size * 0.3, Math.max(size * 0.03, 2), 0, 0, Math.PI * 2)
      ctx.fill()
      const sprite = spriteRef.current
      if (sprite) drawPixelSprite(ctx, sprite, 0, offY, size, size)
      // 撒花粒子(画在最上层)
      for (const p of particlesRef.current) {
        ctx.globalAlpha = Math.min(1, p.life / 0.3)
        ctx.fillStyle = p.color
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3)
      }
      ctx.globalAlpha = 1
    }

    // 可见性跟踪:滚出视口即暂停绘制与状态更新。
    // ioSeenVisible 守卫:IO 误报 false 且从未确认可见过时,不允许暂停(与用户端同款修复)
    let visible = true
    let ioSeenVisible = false
    const io = new IntersectionObserver((entries) => {
      const v = entries[0]?.isIntersecting ?? true
      if (v) ioSeenVisible = true
      visible = v || !ioSeenVisible
    })
    io.observe(canvas)

    // 限 30fps 绘制(累积器实现,帧率无关),dt 限幅防切后台后跳变
    let acc = 0
    const FRAME = 1 / 30
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.25)
      last = now
      if (visible) {
        acc += dt
        if (acc >= FRAME) {
          update(acc)
          draw()
          acc = 0
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
    }
  }, [failed, size, breathe])

  // 像素化失败(头像跨域/加载错误)降级为静态随机像素小人
  if (failed) return <PixelPersonAnim seed={name} size={size} animate={false} tile />

  return (
    <canvas
      ref={canvasRef}
      className="avatar-anim"
      style={{ width: size, height: size }}
      onPointerDown={() => {
        hopRef.current = HOP_TIME
        if (confetti) spawnRef.current?.()
      }}
    />
  )
}
