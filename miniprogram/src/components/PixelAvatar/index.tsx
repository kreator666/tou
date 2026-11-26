// 卡通像素小人动画组件（ADR-007）
// - 有头像：异步提取人物特征（发色/肤色/衣色/发型，src/anim/portraitFeatures.ts）
//   → genPersonFromFeatures 生成"像本人"的卡通像素小人；提取失败回退随机小人
// - 无头像：随机像素小人兜底（genRandomPerson，seed=displayName）
// - 动画：呼吸浮动，30fps 限帧、dpr≤2、dt 限幅
// - 平台差异：
//   weapp 用 Taro Canvas + createSelectorQuery 拿节点（utils/canvas 抽象）；
//   h5 端 Taro Canvas 是 Stencil web component，懒水合耗时不可控（实测 >10s），
//   改为向 wrapper View 直接 append 原生 <canvas>；动画循环用 setInterval
//   （嵌入式 webview 遮挡时 RAF 会被整体暂停）。
// 注意：照片本身不在此组件展示（头像照片用 <Image> 正常显示，见名片页/编辑页）。
import { View, Canvas } from '@tarojs/components'
import { useDidHide, useDidShow } from '@tarojs/taro'
import { useEffect, useMemo, useRef, useState } from 'react'
import { extractPortraitFeatures } from '@/anim/portraitFeatures'
import { genPersonFromFeatures, genRandomPerson, drawPixelPerson, PixelGrid } from '@/anim/pixelPerson'
import { resolveMediaUrl } from '@/config'
import { initCanvas2d, IS_H5 } from '@/utils/canvas'
import './index.scss'

export interface PixelAvatarProps {
  /** 头像 URL（/uploads/** 相对路径或完整 URL）；有值时提取特征生成卡通小人 */
  avatarUrl?: string
  /** 随机像素小人 seed（一般用 displayName） */
  name: string
  /** 显示边长：56（小头像）/ 72（编辑页预览）/ 160（动态区），默认 160 */
  size?: 56 | 72 | 160
  /** 是否播放呼吸动画，默认 true；false 时静态渲染一帧 */
  animated?: boolean
  /** 动画配置（media.anim_config 预留，当前支持 breathe 开关） */
  animConfig?: { breathe?: boolean }
}

export default function PixelAvatar({
  avatarUrl,
  name,
  size = 160,
  animated = true,
  animConfig,
}: PixelAvatarProps) {
  // 同页可能挂多个实例（名片页头部 + 动态区），id 需唯一
  const canvasId = useMemo(
    () => `pixel-avatar-${Math.random().toString(36).slice(2, 10)}`,
    []
  )
  const wrapRef = useRef<any>(null)
  const ctxRef = useRef<any>(null)
  const canvasNodeRef = useRef<any>(null)
  const dprRef = useRef(1)
  /** 画布实际 CSS 边长（初始化时实测） */
  const cssSizeRef = useRef(0)
  const gridRef = useRef<PixelGrid | null>(null)
  const clockRef = useRef(0)
  const loopRef = useRef<{ active: boolean; cancel: (() => void) | null }>({
    active: false,
    cancel: null,
  })
  const [ready, setReady] = useState(false)
  /** 网格版本号：随机小人 → 特征卡通小人升级时 +1，驱动静态模式重绘 */
  const [gridVer, setGridVer] = useState(0)

  const breathe = animConfig?.breathe !== false

  // ---- 动画循环（30fps 限帧，dt 限幅防切后台跳变） ----
  const stopLoop = () => {
    loopRef.current.active = false
    loopRef.current.cancel?.()
    loopRef.current.cancel = null
  }

  const startLoop = () => {
    if (loopRef.current.active) return
    loopRef.current.active = true
    let last = Date.now()
    let acc = 0
    const FRAME = 1 / 30

    /** 单帧推进：dt 限幅 + 30fps 限帧 */
    const step = (t?: number) => {
      if (!loopRef.current.active) return
      const nowMs = typeof t === 'number' && t > 0 ? t : Date.now()
      const dt = Math.min(Math.max((nowMs - last) / 1000, 0), 0.25)
      last = nowMs
      acc += dt
      if (acc >= FRAME) {
        clockRef.current += acc
        drawFrame(clockRef.current)
        acc = 0
      }
    }

    if (IS_H5) {
      // H5 用 setInterval 而非 RAF：目标本来就是 30fps 限帧，
      // 且嵌入式 webview 遮挡时 RAF 会被整体暂停导致动画卡死
      const id = setInterval(() => step(Date.now()), 33)
      loopRef.current.cancel = () => clearInterval(id)
      return
    }
    const node = canvasNodeRef.current
    if (node && typeof node.requestAnimationFrame === 'function') {
      const rafTick = (t?: number) => {
        step(t)
        if (loopRef.current.active) node.requestAnimationFrame(rafTick)
      }
      node.requestAnimationFrame(rafTick)
      loopRef.current.cancel = () => {
        /* active 标志即终止 RAF 递归 */
      }
      return
    }
    // setInterval 兜底（约 30fps）
    const id = setInterval(() => step(Date.now()), 33)
    loopRef.current.cancel = () => clearInterval(id)
  }

  /** 绘制一帧：透明底 + 脚下阴影 + 呼吸浮动偏移的像素小人 */
  const drawFrame = (t: number) => {
    const ctx = ctxRef.current
    const grid = gridRef.current
    if (!ctx || !grid) return
    const S = cssSizeRef.current || size
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0)
    ctx.clearRect(0, 0, S, S)
    const offY = breathe ? Math.sin(t * 2) * S * 0.015 : 0
    // 脚下阴影
    ctx.fillStyle = 'rgba(0,0,0,0.15)'
    ctx.beginPath()
    ctx.ellipse(S / 2, S - 4, S * 0.3, Math.max(S * 0.03, 2), 0, 0, Math.PI * 2)
    ctx.fill()
    drawPixelPerson(ctx, grid, 0, offY, S, S)
  }

  /** 画布就绪后：先同步画随机小人，有头像则特征提取完成后升级替换 */
  const onCanvasReady = (ctx: any, canvas: any, dpr: number, cssSize: number) => {
    ctxRef.current = ctx
    canvasNodeRef.current = canvas
    dprRef.current = dpr
    cssSizeRef.current = cssSize
    gridRef.current = genRandomPerson(name || 'TOU')
    drawFrame(0) // 同步首帧，不等动画循环
    setReady(true)
    if (avatarUrl) {
      extractPortraitFeatures(resolveMediaUrl(avatarUrl)).then((features) => {
        // 提取失败（加载失败/跨域/数据异常）保留随机小人兜底
        if (!features) return
        gridRef.current = genPersonFromFeatures(features)
        setGridVer((v) => v + 1) // 静态模式下触发重绘
      })
    }
  }

  // 初始化画布（头像/名字变化时重建）
  useEffect(() => {
    let alive = true
    setReady(false)
    gridRef.current = null

    if (IS_H5) {
      // H5：向 wrapper View 内 append 原生 canvas，绕过 Stencil 水合等待
      const wrap: HTMLElement | null =
        wrapRef.current instanceof HTMLElement
          ? wrapRef.current
          : wrapRef.current?.el ?? wrapRef.current?.$el ?? null
      if (!wrap) return
      wrap.querySelectorAll('canvas').forEach((c) => c.remove())
      const canvas = document.createElement('canvas')
      canvas.className = 'pixel-avatar__canvas'
      wrap.appendChild(canvas)
      const rect = wrap.getBoundingClientRect()
      const cssSize = Math.min(rect.width, rect.height) || size
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = cssSize * dpr
      canvas.height = cssSize * dpr
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      onCanvasReady(ctx, canvas, dpr, cssSize)
      return () => {
        alive = false
        stopLoop()
      }
    }

    // weapp：Taro Canvas + selector query（平台抽象层，内含重试）
    initCanvas2d(canvasId, ({ ctx, canvas, dpr, width, height }) => {
      if (!alive) return
      onCanvasReady(ctx, canvas, dpr, Math.min(width, height))
    })
    return () => {
      alive = false
      stopLoop()
    }
  }, [canvasId, avatarUrl, name, size])

  // 网格就绪后：静态画一帧或启动动画（gridVer 变化时静态模式重绘升级后的网格）
  useEffect(() => {
    if (!ready) return
    if (animated) {
      startLoop()
    } else {
      drawFrame(0)
    }
    return stopLoop
  }, [ready, animated, breathe, gridVer])

  // 页面隐藏时暂停（小程序切后台/路由离开），回来恢复
  useDidHide(() => stopLoop())
  useDidShow(() => {
    if (ready && animated) startLoop()
  })

  return (
    <View className={`pixel-avatar pixel-avatar--${size}`} ref={wrapRef}>
      {/* weapp 端使用 Taro Canvas；h5 端由 effect 向 wrapper 内 append 原生 canvas */}
      {!IS_H5 && (
        <Canvas type='2d' id={canvasId} className='pixel-avatar__canvas' />
      )}
    </View>
  )
}
