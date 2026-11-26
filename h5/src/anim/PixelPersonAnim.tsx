import { useEffect, useRef } from 'react'
import { genRandomPerson, genPersonFromFeatures, drawPixelPerson } from './pixelPerson'
import type { PersonFeatures } from './pixelPerson'

// 卡通像素小人组件(ADR-007)
// - 传入 features(头像照片提取的发色/肤色/衣色/发型)→ 生成"像本人"的像素小人
// - 不传 features → 按 seed 生成随机像素小人(无头像兜底,算法与 miniprogram 端一致)
// animate=true:RAF 程序化动画(呼吸浮动、点击弹跳 + 撒花),
//   性能策略与 AvatarAnim 一致:30fps 限帧、DPR≤2、IntersectionObserver
//   滚出视口暂停、dt 限幅、imageSmoothingEnabled=false
// animate=false:静态渲染一次(省流模式降级 / 头部 72px 小头像)

const HOP_TIME = 0.5 // 点击弹跳时长(秒)

// 撒花粒子的配色(霓虹糖果色,与 AvatarAnim 一致)
const CONFETTI_COLORS = ['#f472b6', '#facc15', '#4ade80', '#60a5fa', '#a78bfa', '#fb923c']

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  color: string
}

interface PixelPersonAnimProps {
  seed: string // 种子(用 displayName,同人同形象);传入 features 时仅作兜底
  features?: PersonFeatures | null // 头像照片提取的特征;不传/为 null 走随机路径
  size?: number // 显示边长 css px
  animate?: boolean // false = 静态渲染(省流/小头像)
  tile?: boolean // true = 圆角方形底色块(头部小头像用)
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

export default function PixelPersonAnim({ seed, features, size = 150, animate = true, tile = false }: PixelPersonAnimProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const particlesRef = useRef<Particle[]>([])
  const clockRef = useRef(0)
  const hopRef = useRef(0)
  const spawnRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2) // DPR≤2
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    ctx.imageSmoothingEnabled = false
    // 有特征 → "像本人"的像素小人;无特征 → 随机像素小人
    const grid = features ? genPersonFromFeatures(features) : genRandomPerson(seed)

    const drawFrame = (offY: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, size, size)
      // 脚下阴影
      ctx.fillStyle = 'rgba(0,0,0,0.18)'
      ctx.beginPath()
      ctx.ellipse(size / 2, size - 4, size * 0.28, Math.max(size * 0.03, 2), 0, 0, Math.PI * 2)
      ctx.fill()
      // 小人占画布约 78%,底部对齐阴影
      const D = size * 0.78
      drawPixelPerson(ctx, grid, (size - D) / 2, size - 6 - D + offY, D, D)
      // 撒花粒子(画在最上层)
      for (const p of particlesRef.current) {
        ctx.globalAlpha = Math.min(1, p.life / 0.3)
        ctx.fillStyle = p.color
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3)
      }
      ctx.globalAlpha = 1
    }

    // 静态模式:只画一帧,不开 RAF
    if (!animate) {
      drawFrame(0)
      return
    }

    let raf = 0
    let last = performance.now()

    // 在头顶撒一把彩色粒子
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

    // 切后台 RAF 自动停止;回前台重置时钟避免 dt 跳变(0.25s 限幅双保险)
    const onVisibility = () => {
      last = performance.now()
    }
    document.addEventListener('visibilitychange', onVisibility)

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
          let offY = 0
          if (hopRef.current > 0) offY -= Math.sin((1 - hopRef.current / HOP_TIME) * Math.PI) * size * 0.1 // 点击弹跳
          offY += Math.sin(clockRef.current * 2) * size * 0.015 // 待机呼吸
          drawFrame(offY)
          acc = 0
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [animate, size, seed, features])

  return (
    <canvas
      ref={canvasRef}
      className={tile ? 'pixel-person pixel-person-tile' : 'pixel-person'}
      style={{
        width: size,
        height: size,
        borderRadius: tile ? Math.round(size * 0.24) : undefined,
      }}
      onPointerDown={
        animate
          ? () => {
              hopRef.current = HOP_TIME
              spawnRef.current?.()
            }
          : undefined
      }
    />
  )
}
