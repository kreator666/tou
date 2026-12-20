// V7 名片舞台：Canvas 2D 动态背景 + V7 表面层（motion / frosted）
// 父容器负责 4:5 或 85:54 宽高比、圆角与 overflow:hidden；本组件撑满父容器。
// 性能：30fps 限帧、DPR≤2、IntersectionObserver 离屏暂停、页面隐藏暂停、staticFrame 单帧绘制。
import { Canvas, View } from '@tarojs/components'
import Taro, { useDidHide, useDidShow } from '@tarojs/taro'
import { CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { createV7Renderer, getV7Theme, V7Renderer } from '@/dynamic/v7'
import { initCanvas2d, IS_H5 } from '@/utils/canvas'
import { withAlpha } from '@/dynamic/v7/math'
import './index.scss'

export interface V7SurfaceConfig {
  style: 'motion' | 'frosted'
  /** 表面强度 0-100 */
  strength: number
  color?: string
}

export interface V7CardStageProps {
  themeKey?: string
  surfaceConfig?: V7SurfaceConfig | null
  staticFrame?: boolean
  /** 纯 WebView 静态渲染：不创建 canvas，改用主题 fallback 渐变。用于 scroll-view 内的缩略图（原生 canvas 不跟随滚动会漂移） */
  plain?: boolean
  className?: string
}

/** 生成预计算的 128×128 噪点纹理（固定种子，双端视觉一致） */
export function createV7GrainTile(): any {
  let seed = 0x9e3779b9
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const paint = (ctx: any) => {
    const img = ctx.createImageData(128, 128)
    const data = img.data
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(rand() * 256)
      data[i] = v
      data[i + 1] = v
      data[i + 2] = v
      data[i + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
  }
  if (IS_H5) {
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 128
    const ctx = c.getContext('2d')
    if (ctx) paint(ctx)
    return c
  }
  const c = Taro.createOffscreenCanvas({ type: '2d', width: 128, height: 128 })
  const ctx = c.getContext('2d')
  if (ctx) paint(ctx)
  return c
}

export function buildV7SurfaceStyle(surface?: V7SurfaceConfig | null): CSSProperties {
  const style = surface?.style ?? 'frosted'
  const strength = Math.min(100, Math.max(0, surface?.strength ?? 25)) / 100
  const tint = surface?.color?.trim() || '#FFFFFF'
  if (style === 'motion') {
    return {
      background: `linear-gradient(145deg, rgba(255,255,255,${0.03 + strength * 0.09}), transparent 16%, transparent 94%, rgba(255,255,255,${strength * 0.05}))`,
      boxShadow: `inset 0 1px 0 rgba(255,255,255,${0.08 + strength * 0.28}), inset 0 0 0 1px rgba(255,255,255,${0.04 + strength * 0.1})`,
    }
  }
  // 小程序端 <canvas type="2d"> 祖先/兄弟层使用 backdrop-filter 会导致同层渲染失效（原生层盖住文字），
  // 因此 weapp 仅用半透明蒙层 + 1px 内反光模拟磨砂，仅 H5 启用 backdrop-filter。
  const base: CSSProperties = {
    backgroundColor: withAlpha(tint, IS_H5 ? 0.04 + strength * 0.26 : 0.08 + strength * 0.3),
    boxShadow: `inset 0 1px 0 rgba(255,255,255,${0.12 + strength * 0.32}), inset 0 0 0 1px rgba(255,255,255,${0.06 + strength * 0.18})`,
  }
  if (IS_H5) {
    const blur = `blur(${(strength * 18).toFixed(1)}px) saturate(${(1 - strength * 0.22).toFixed(2)})`
    ;(base as Record<string, string>).backdropFilter = blur
    ;(base as Record<string, string>).WebkitBackdropFilter = blur
  }
  return base
}

export default function V7CardStage({
  themeKey = 'flow',
  surfaceConfig,
  staticFrame = false,
  plain = false,
  className = '',
}: V7CardStageProps) {
  const canvasId = useMemo(() => `v7-stage-${Math.random().toString(36).slice(2, 10)}`, [])
  const wrapRef = useRef<any>(null)
  const canvasNodeRef = useRef<any>(null)
  const rendererRef = useRef<V7Renderer | null>(null)
  const clockRef = useRef(1.8)
  const loopRef = useRef<{ active: boolean; cancel: (() => void) | null }>({ active: false, cancel: null })
  const visibleRef = useRef(true)
  const pageShownRef = useRef(true)
  const ioSeenVisibleRef = useRef(false)
  const [ready, setReady] = useState(false)
  const [initVer, setInitVer] = useState(0)
  const [canvasFailed, setCanvasFailed] = useState(false)

  const preset = getV7Theme(themeKey)

  const stopLoop = () => {
    loopRef.current.active = false
    loopRef.current.cancel?.()
    loopRef.current.cancel = null
  }

  const canAnimate = () =>
    !staticFrame &&
    !loopRef.current.active &&
    visibleRef.current &&
    pageShownRef.current &&
    (IS_H5
      ? typeof window !== 'undefined' &&
        !document.hidden &&
        !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      : true)

  const startLoop = () => {
    const renderer = rendererRef.current
    const node = canvasNodeRef.current
    if (!renderer || !canAnimate()) return
    loopRef.current.active = true
    let last = Date.now()
    let acc = 0
    const FRAME = 1 / 30

    const step = (tms?: number) => {
      if (!loopRef.current.active) return
      const nowMs = typeof tms === 'number' && tms > 0 ? tms : Date.now()
      const dt = Math.min(Math.max((nowMs - last) / 1000, 0), 0.25)
      last = nowMs
      acc += dt
      if (acc >= FRAME) {
        renderer.tick(acc)
        clockRef.current += acc * preset.speed
        acc = 0
      }
    }

    if (IS_H5) {
      let raf = 0
      const tick = (t?: number) => {
        if (!loopRef.current.active) return
        step(t)
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
      loopRef.current.cancel = () => cancelAnimationFrame(raf)
      return
    }
    if (node && typeof node.requestAnimationFrame === 'function') {
      const rafTick = (t?: number) => {
        if (!loopRef.current.active) return
        step(t)
        node.requestAnimationFrame(rafTick)
      }
      node.requestAnimationFrame(rafTick)
      loopRef.current.cancel = () => {}
      return
    }
    const id = setInterval(() => step(Date.now()), 33)
    loopRef.current.cancel = () => clearInterval(id)
  }

  useEffect(() => {
    let alive = true
    let ro: ResizeObserver | null = null

    if (plain) return

    const setupH5 = () => {
      const wrap: HTMLElement | null =
        wrapRef.current instanceof HTMLElement
          ? wrapRef.current
          : wrapRef.current?.el ?? wrapRef.current?.$el ?? null
      if (!wrap) return
      wrap.querySelectorAll('canvas').forEach((c) => c.remove())
      const canvas = document.createElement('canvas')
      canvas.className = 'v7-card-stage__canvas'
      wrap.appendChild(canvas)

      const resize = () => {
        const rect = wrap.getBoundingClientRect()
        const parentRect = wrap.parentElement?.getBoundingClientRect()
        const w = rect.width || parentRect?.width || 320
        const h = rect.height || parentRect?.height || 400
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        canvas.width = Math.max(1, Math.round(w * dpr))
        canvas.height = Math.max(1, Math.round(h * dpr))
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        if (!rendererRef.current) {
          rendererRef.current = createV7Renderer(ctx, {
            width: w,
            height: h,
            dpr,
            themeKey,
            createGrainTile: createV7GrainTile,
          })
          canvasNodeRef.current = canvas
          setReady(true)
          setInitVer((v) => v + 1)
        } else {
          rendererRef.current.resize(w, h, dpr)
        }
        if (staticFrame) rendererRef.current.renderAt(1.8)
        else rendererRef.current.renderAt(clockRef.current)
      }
      resize()
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(resize)
        ro.observe(wrap)
      }
      if (!staticFrame && typeof IntersectionObserver !== 'undefined') {
        const io = new IntersectionObserver((entries) => {
          const vis = entries[0]?.isIntersecting ?? true
          if (vis) {
            ioSeenVisibleRef.current = true
            visibleRef.current = true
            startLoop()
          } else if (ioSeenVisibleRef.current) {
            visibleRef.current = false
            stopLoop()
          }
        })
        io.observe(wrap)
        ioRef.current = io
      }
    }

    const ioRef: { current: IntersectionObserver | null } = { current: null }
    if (IS_H5) {
      setupH5()
      return () => {
        alive = false
        stopLoop()
        ro?.disconnect()
        ioRef.current?.disconnect()
        rendererRef.current?.dispose()
        rendererRef.current = null
      }
    }

    initCanvas2d(canvasId, ({ ctx, canvas, dpr, width, height }) => {
      if (!alive) return
      rendererRef.current?.dispose()
      rendererRef.current = createV7Renderer(ctx, {
        width,
        height,
        dpr,
        themeKey,
        createGrainTile: createV7GrainTile,
      })
      canvasNodeRef.current = canvas
      setReady(true)
      setInitVer((v) => v + 1)
      rendererRef.current.renderAt(1.8)
    })
    return () => {
      alive = false
      stopLoop()
      rendererRef.current?.dispose()
      rendererRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasId, plain])

  useEffect(() => {
    if (!ready) return
    rendererRef.current?.setTheme(themeKey)
    rendererRef.current?.renderAt(staticFrame ? 1.8 : clockRef.current)
  }, [ready, initVer, themeKey, staticFrame])

  useEffect(() => {
    if (!ready) return
    if (staticFrame) {
      stopLoop()
      rendererRef.current?.renderAt(1.8)
    } else {
      startLoop()
    }
    return stopLoop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, initVer, staticFrame, preset.speed])

  useEffect(() => {
    if (!IS_H5) return
    const onVis = () => {
      pageShownRef.current = !document.hidden
      if (document.hidden) stopLoop()
      else startLoop()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [ready, staticFrame])

  useDidHide(() => {
    pageShownRef.current = false
    stopLoop()
  })
  useDidShow(() => {
    pageShownRef.current = true
    if (ready && !staticFrame) startLoop()
  })

  return (
    <View className={`v7-card-stage ${className}`} ref={wrapRef}>
      {!IS_H5 && !plain && (
        <Canvas
          type='2d'
          id={canvasId}
          className='v7-card-stage__canvas'
          onError={() => setCanvasFailed(true)}
        />
      )}
      {(plain || canvasFailed) && (
        <View className='v7-card-stage__fallback' style={{ background: preset.fallback }} />
      )}
      <View
        className={`v7-card-stage__surface v7-card-stage__surface--${surfaceConfig?.style ?? 'frosted'}`}
        style={buildV7SurfaceStyle(surfaceConfig)}
      />
    </View>
  )
}
