import { CSSProperties, useEffect, useRef, useState } from 'react'
import type { SurfaceConfig } from '../types'
import { createV7Renderer, getV7Theme, V7Renderer } from '../dynamic/v7'
import { withAlpha } from '../dynamic/v7/math'

let cachedGrainTile: HTMLCanvasElement | null = null

/** 预生成 128×128 噪点纹理（固定种子，与小程序端一致） */
function getGrainTile(): HTMLCanvasElement {
  if (cachedGrainTile) return cachedGrainTile
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const ctx = c.getContext('2d')
  if (ctx) {
    let seed = 0x9e3779b9
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const img = ctx.createImageData(128, 128)
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(rand() * 256)
      img.data[i] = v
      img.data[i + 1] = v
      img.data[i + 2] = v
      img.data[i + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
  }
  cachedGrainTile = c
  return c
}

export function buildV7SurfaceStyle(surface?: SurfaceConfig | null): CSSProperties {
  const style = surface?.style ?? 'frosted'
  const strength = Math.min(100, Math.max(0, surface?.strength ?? 25)) / 100
  const tint = surface?.color?.trim() || '#FFFFFF'
  if (style === 'motion') {
    return {
      background: `linear-gradient(145deg, rgba(255,255,255,${0.03 + strength * 0.09}), transparent 16%, transparent 94%, rgba(255,255,255,${strength * 0.05}))`,
      boxShadow: `inset 0 1px 0 rgba(255,255,255,${0.08 + strength * 0.28}), inset 0 0 0 1px rgba(255,255,255,${0.04 + strength * 0.1})`,
    }
  }
  return {
    backgroundColor: withAlpha(tint, 0.04 + strength * 0.26),
    backdropFilter: `blur(${(strength * 18).toFixed(1)}px) saturate(${(1 - strength * 0.22).toFixed(2)})`,
    WebkitBackdropFilter: `blur(${(strength * 18).toFixed(1)}px) saturate(${(1 - strength * 0.22).toFixed(2)})`,
    boxShadow: `inset 0 1px 0 rgba(255,255,255,${0.12 + strength * 0.32}), inset 0 0 0 1px rgba(255,255,255,${0.06 + strength * 0.18})`,
  }
}

export function V7CardSurface({ surfaceConfig }: { surfaceConfig?: SurfaceConfig | null }) {
  const style = surfaceConfig?.style ?? 'frosted'
  return (
    <div
      className={`v7-surface-layer v7-surface-layer--${style}`}
      style={buildV7SurfaceStyle(surfaceConfig)}
      aria-hidden="true"
    />
  )
}

interface V7CardBackgroundProps {
  themeKey?: string
  surfaceConfig?: SurfaceConfig | null
  staticFrame?: boolean
  className?: string
}

export default function V7CardBackground({
  themeKey = 'flow',
  surfaceConfig,
  staticFrame = false,
  className = '',
}: V7CardBackgroundProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const rendererRef = useRef<V7Renderer | null>(null)
  const clockRef = useRef(1.8)
  const visibleRef = useRef(true)
  const rafRef = useRef(0)
  const runningRef = useRef(false)
  const ioSeenRef = useRef(false)
  const [failed, setFailed] = useState(false)
  const preset = getV7Theme(themeKey)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    host.querySelectorAll('canvas').forEach((c) => c.remove())
    const canvas = document.createElement('canvas')
    canvas.className = 'v7-card-bg__canvas'
    host.appendChild(canvas)

    const stop = () => {
      runningRef.current = false
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }

    const canAnimate = () =>
      !staticFrame &&
      visibleRef.current &&
      !document.hidden &&
      !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)

    const start = () => {
      const renderer = rendererRef.current
      if (!renderer || runningRef.current || !canAnimate()) return
      runningRef.current = true
      let last = performance.now()
      let acc = 0
      const FRAME = 1 / 30
      const loop = (now: number) => {
        if (!runningRef.current) return
        const dt = Math.min(Math.max((now - last) / 1000, 0), 0.25)
        last = now
        acc += dt
        if (acc >= FRAME) {
          renderer.tick(acc)
          clockRef.current += acc * preset.speed
          acc = 0
        }
        rafRef.current = requestAnimationFrame(loop)
      }
      rafRef.current = requestAnimationFrame(loop)
    }

    const resize = () => {
      const rect = host.getBoundingClientRect()
      const w = rect.width || 320
      const h = rect.height || 400
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.round(w * dpr))
      canvas.height = Math.max(1, Math.round(h * dpr))
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        setFailed(true)
        return
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (!rendererRef.current) {
        rendererRef.current = createV7Renderer(ctx, {
          width: w,
          height: h,
          dpr,
          themeKey,
          staticFrame,
          createGrainTile: getGrainTile,
        })
      } else {
        rendererRef.current.resize(w, h, dpr)
      }
      rendererRef.current.renderAt(staticFrame ? 1.8 : clockRef.current)
      start()
    }

    resize()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    ro?.observe(host)

    const io =
      !staticFrame && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            const vis = entries[0]?.isIntersecting ?? true
            if (vis) {
              ioSeenRef.current = true
              visibleRef.current = true
              start()
            } else if (ioSeenRef.current) {
              visibleRef.current = false
              stop()
            }
          })
        : null
    if (io) io.observe(host)

    const onVisibility = () => {
      if (document.hidden) stop()
      else start()
    }
    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const onMotionChange = () => {
      stop()
      rendererRef.current?.renderAt(1.8)
      start()
    }
    document.addEventListener('visibilitychange', onVisibility)
    motionQuery?.addEventListener?.('change', onMotionChange)

    return () => {
      stop()
      ro?.disconnect()
      io?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      motionQuery?.removeEventListener?.('change', onMotionChange)
      rendererRef.current?.dispose()
      rendererRef.current = null
      canvas.remove()
    }
  }, [])

  useEffect(() => {
    rendererRef.current?.setTheme(themeKey)
    rendererRef.current?.renderAt(staticFrame ? 1.8 : clockRef.current)
  }, [themeKey, staticFrame])

  return (
    <div
      ref={hostRef}
      className={`v7-card-bg ${className}`}
      style={{ background: preset.fallback }}
      aria-hidden="true"
    >
      {failed && <div className="v7-card-bg__fallback" style={{ background: preset.fallback }} />}
      <V7CardSurface surfaceConfig={surfaceConfig} />
    </div>
  )
}
