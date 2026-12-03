// 模板舞台（ADR-010）：生成式艺术动态背景 + 特征卡通小人 + 名字头衔 的合成体
// 双层画布（自下而上）：
//   1. 背景层 canvas：genart 动画（createArt 按 seed=displayName 生成，同一人永远同一背景）。
//      流墨等拖尾类算法靠"每帧叠半透明底色"累积拖尾，不做全清；
//   2. 前景层 canvas：特征卡通小人（呼吸浮动）+ 名字头衔，每帧 clearRect 全清后重画——
//      文字/小人若画在背景层，会被拖尾算法的半透明叠底慢慢消隐（移动时严重残影）。
//   3. 名字头衔按 textPos/nameColor/titleColor，暗底加轻微 text-shadow；
//      customTextPos（编辑页拖动存 dynamic_config.text_pos）存在时覆盖默认版式，
//      锚点=名字行中心、水平居中对齐。
//   4. 装饰叠加层（由调用方用 DecorationLayer 叠加，不在本组件内）
// 性能：30fps 限帧、dpr≤2、dt 限幅；h5 端 IntersectionObserver 滚出视口暂停，
//       页面隐藏（useDidHide）双端暂停；staticFrame（编辑页缩略图）只绘制一帧不跑循环。
// 重绘驱动：initVer 计数器——重建画布（name/头像/模板变化）时 setReady(false→true)
//       会被 React 批处理抵消成"无变化"，staticFrame 的重绘 effect 不重跑导致白框，
//       故以 initVer 递增作为"画布已重建"的确定性信号。
import { View, Canvas, Text } from '@tarojs/components'
import { useDidHide, useDidShow } from '@tarojs/taro'
import { useEffect, useMemo, useRef, useState } from 'react'
import { getTemplate, DynamicTemplate } from '@/dynamic/templates'
import { createArt, GenArt } from '@/dynamic/genart/engine'
import { extractPortraitFeatures } from '@/anim/portraitFeatures'
import { genPersonFromFeatures, genRandomPerson, drawPixelPerson, PixelGrid } from '@/anim/pixelPerson'
import { resolveMediaUrl } from '@/config'
import { initCanvas2d, IS_H5 } from '@/utils/canvas'
import './index.scss'

export interface TemplateStageProps {
  templateId?: string | null
  /** 头像 URL（特征提取用）；空则随机像素小人 */
  avatar?: string
  /** 名字（兼作 genart 与随机小人的 seed） */
  name: string
  title?: string
  /** 名字头衔自定义位置（dynamic_config.text_pos）：锚点=名字行中心；null/缺省=模板默认版式 */
  customTextPos?: { x: number; y: number } | null
  /** 像素小人自定义位置（dynamic_config.person_pos）：锚点=小人中心；null/缺省=模板默认摆位 */
  customPersonPos?: { x: number; y: number } | null
  /** 是否显示像素小人（dynamic_config.show_person）：false=隐藏，缺省显示 */
  showPerson?: boolean
  /** 静态首帧模式（编辑页缩略图）：step 30 帧后绘制一次，不跑动画循环 */
  staticFrame?: boolean
}

export default function TemplateStage({
  templateId,
  avatar,
  name,
  title,
  customTextPos,
  customPersonPos,
  showPerson,
  staticFrame = false,
}: TemplateStageProps) {
  const tpl = getTemplate(templateId)
  const canvasId = useMemo(() => `tpl-art-${Math.random().toString(36).slice(2, 10)}`, [])
  const fgCanvasId = useMemo(() => `tpl-fg-${Math.random().toString(36).slice(2, 10)}`, [])
  const wrapRef = useRef<any>(null)
  const ctxRef = useRef<any>(null)
  const fgCtxRef = useRef<any>(null)
  const canvasNodeRef = useRef<any>(null)
  const dprRef = useRef(1)
  const sizeRef = useRef({ w: 0, h: 0 })
  const artRef = useRef<GenArt | null>(null)
  const gridRef = useRef<PixelGrid | null>(null)
  const clockRef = useRef(0)
  const loopRef = useRef<{ active: boolean; cancel: (() => void) | null }>({ active: false, cancel: null })
  const ioRef = useRef<any>(null)
  const [ready, setReady] = useState(false)
  const [gridVer, setGridVer] = useState(0)
  const [initVer, setInitVer] = useState(0)
  // 自定义文字位最新值：动画循环闭包捕获的是旧渲染的 drawFrame，须经 ref 取最新
  const customTextPosRef = useRef(customTextPos)
  customTextPosRef.current = customTextPos
  // 小人位置/显隐同理（编辑页拖动、开关时循环闭包取最新）
  const customPersonPosRef = useRef(customPersonPos)
  customPersonPosRef.current = customPersonPos
  const showPersonRef = useRef(showPerson)
  showPersonRef.current = showPerson

  // ---- 动画循环（h5 setInterval / weapp canvas RAF，30fps 限帧 + dt 限幅） ----
  const stopLoop = () => {
    loopRef.current.active = false
    loopRef.current.cancel?.()
    loopRef.current.cancel = null
  }

  const startLoop = () => {
    if (loopRef.current.active || staticFrame) return
    loopRef.current.active = true
    let last = Date.now()
    let acc = 0
    const FRAME = 1 / 30

    const step = (tms?: number) => {
      if (!loopRef.current.active) return
      const nowMs = typeof tms === 'number' && tms > 0 ? tms : Date.now()
      const dt = Math.min(Math.max((nowMs - last) / 1000, 0), 0.25) // dt 限幅
      last = nowMs
      acc += dt
      if (acc >= FRAME) {
        clockRef.current += acc
        artRef.current?.step(acc)
        drawFrame(clockRef.current)
        acc = 0
      }
    }

    if (IS_H5) {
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
    const id = setInterval(() => step(Date.now()), 33)
    loopRef.current.cancel = () => clearInterval(id)
  }

  /** 绘制一帧：背景层 art（拖尾累积）→ 前景层全清后画小人（呼吸偏移）+ 名字头衔 */
  const drawFrame = (t: number) => {
    const ctx = ctxRef.current
    const fg = fgCtxRef.current
    const art = artRef.current
    if (!ctx || !fg || !art) return
    const { w: W, h: H } = sizeRef.current
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0)
    art.draw(ctx)

    // ---- 前景层：每帧全清，文字/小人不被背景拖尾叠底消隐 ----
    fg.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0)
    fg.clearRect(0, 0, W, H)

    // 中层：特征卡通小人（高 = 舞台高 × 0.5，呼吸浮动；showPerson=false 隐藏）
    const grid = gridRef.current
    if (grid && showPersonRef.current !== false) {
      const S = H * 0.5
      const cp = customPersonPosRef.current
      const cx = cp
        ? W * cp.x // 用户拖动的自定义位置（dynamic_config.person_pos）：锚点=小人中心
        : tpl.personPos === 'left'
          ? W * 0.25
          : tpl.personPos === 'right'
            ? W * 0.75
            : W * 0.5
      // center（极光：文字在底部）小人上移避免与文字重叠
      const cy = cp ? H * cp.y : tpl.personPos === 'center' ? H * 0.48 : H * 0.58
      const offY = Math.sin(t * 2) * S * 0.03
      // 脚下阴影
      fg.fillStyle = tpl.dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)'
      fg.beginPath()
      fg.ellipse(cx, cy + S / 2 + S * 0.04, S * 0.3, Math.max(S * 0.03, 2), 0, 0, Math.PI * 2)
      fg.fill()
      drawPixelPerson(fg, grid, cx - S / 2, cy - S / 2 + offY, S, S)
    }

    // 上层：名字 + 头衔
    const nameFont = Math.min(26, Math.max(12, Math.round(H * 0.115)))
    const titleFont = Math.min(13, Math.max(9, Math.round(H * 0.06)))
    fg.save()
    if (tpl.dark) {
      // 暗底轻微 text-shadow 保证可读性
      fg.shadowColor = 'rgba(0,0,0,0.45)'
      fg.shadowBlur = 4
    }
    fg.textBaseline = 'middle'
    let nx = W * 0.06
    let ny = H * 0.47
    let align: 'left' | 'center' | 'right' = 'left'
    if (tpl.textPos === 'right') {
      nx = W * 0.94
      align = 'right'
    } else if (tpl.textPos === 'bottom') {
      nx = W * 0.5
      ny = H * 0.82
      align = 'center'
    }
    const custom = customTextPosRef.current
    if (custom) {
      // 用户拖动的自定义位置（dynamic_config.text_pos）：锚点=名字行中心，水平居中
      nx = W * custom.x
      ny = H * custom.y
      align = 'center'
    }
    fg.textAlign = align
    fg.font = `700 ${nameFont}px sans-serif`
    fg.fillStyle = tpl.nameColor
    fg.fillText(name, nx, ny)
    if (title) {
      fg.font = `${titleFont}px sans-serif`
      fg.fillStyle = tpl.titleColor
      fg.fillText(title, nx, ny + nameFont * 1.05)
    }
    fg.restore()
  }

  /** 画布就绪：建 art、放小人（先随机后特征升级）、启动循环或绘制静态帧 */
  const onCanvasReady = (ctx: any, fgCtx: any, canvas: any, dpr: number, cssW: number, cssH: number) => {
    ctxRef.current = ctx
    fgCtxRef.current = fgCtx
    canvasNodeRef.current = canvas
    dprRef.current = dpr
    sizeRef.current = { w: cssW, h: cssH }
    artRef.current = createArt(tpl.art, name || 'TOU', tpl.palette, cssW, cssH)
    gridRef.current = genRandomPerson(name || 'TOU')
    setReady(true)
    setInitVer((v) => v + 1) // 画布重建的确定性信号（ready 批处理抵消时靠它驱动重绘）

    if (avatar) {
      extractPortraitFeatures(resolveMediaUrl(avatar)).then((features) => {
        if (!features) return
        gridRef.current = genPersonFromFeatures(features)
        setGridVer((v) => v + 1) // 静态模式触发重绘
      })
    }
  }

  // 初始化画布（模板/头像/名字变化时重建）
  useEffect(() => {
    let alive = true
    setReady(false)
    artRef.current = null
    gridRef.current = null

    if (IS_H5) {
      // H5：向 wrapper View 内 append 原生 canvas，绕过 Stencil 水合等待
      const wrap: HTMLElement | null =
        wrapRef.current instanceof HTMLElement
          ? wrapRef.current
          : wrapRef.current?.el ?? wrapRef.current?.$el ?? null
      if (!wrap) return
      wrap.querySelectorAll('canvas').forEach((c) => c.remove())
      // 背景层 + 前景层（DOM 序即层叠序，前景在上）
      const canvas = document.createElement('canvas')
      canvas.className = 'template-stage__canvas'
      const fgCanvas = document.createElement('canvas')
      fgCanvas.className = 'template-stage__canvas template-stage__canvas--fg'
      wrap.appendChild(canvas)
      wrap.appendChild(fgCanvas)
      const rect = wrap.getBoundingClientRect()
      // 尺寸兜底：容器尚未布局完成（或为 0）时取父元素，再退默认值
      const parentRect = wrap.parentElement?.getBoundingClientRect()
      const cssW = rect.width || parentRect?.width || 320
      const cssH = rect.height || parentRect?.height || 200
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = cssW * dpr
      canvas.height = cssH * dpr
      fgCanvas.width = cssW * dpr
      fgCanvas.height = cssH * dpr
      const ctx = canvas.getContext('2d')
      const fgCtx = fgCanvas.getContext('2d')
      if (!ctx || !fgCtx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      fgCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
      onCanvasReady(ctx, fgCtx, canvas, dpr, cssW, cssH)

      // IntersectionObserver：滚出视口暂停循环。
      // 守卫：只有 IO 曾经确认可见（ioSeenVisible=true）后才允许用 false 暂停——
      // 旧 webview 对 0 面积/定位异常元素永远回调 false，若无此守卫会在冷启动
      // 误杀循环且再无恢复（didShow 不受 IO 影响所以切 tab 能恢复，造成"冷启动
      // 静态一帧"的假象）。
      if (!staticFrame && typeof IntersectionObserver !== 'undefined') {
        let ioSeenVisible = false
        ioRef.current = new IntersectionObserver((entries) => {
          const visible = entries[0]?.isIntersecting ?? true
          if (visible) {
            ioSeenVisible = true
            startLoop()
          } else if (ioSeenVisible) {
            // 曾经可见过，滚出视口才暂停（省流）
            stopLoop()
          }
        })
        ioRef.current.observe(wrap)
      }
      return () => {
        alive = false
        stopLoop()
        ioRef.current?.disconnect()
        ioRef.current = null
      }
    }

    // weapp：Taro Canvas + selector query（平台抽象层，内含重试）；先背景层后前景层
    initCanvas2d(canvasId, (bg) => {
      if (!alive) return
      initCanvas2d(fgCanvasId, (fg) => {
        if (!alive) return
        onCanvasReady(bg.ctx, fg.ctx, bg.canvas, bg.dpr, bg.width, bg.height)
      })
    })
    return () => {
      alive = false
      stopLoop()
    }
  }, [canvasId, fgCanvasId, templateId, avatar, name, staticFrame])

  // 就绪后：静态首帧（step 30 帧模拟 1s 后绘制一次）或启动动画。
  // initVer：画布每次重建递增，保证 staticFrame 在 name/头像变化重建后必定重绘
  useEffect(() => {
    if (!ready) return
    if (staticFrame) {
      for (let i = 0; i < 30; i++) artRef.current?.step(1 / 30)
      clockRef.current = 1
      drawFrame(1)
    } else {
      startLoop()
    }
    return stopLoop
  }, [ready, staticFrame, gridVer, initVer, tpl.id])

  // 页面隐藏双端暂停，回来恢复
  useDidHide(() => stopLoop())
  useDidShow(() => {
    if (ready && !staticFrame) startLoop()
  })

  return (
    <View className='template-stage' ref={wrapRef}>
      {/* weapp 端使用 Taro Canvas（背景层+前景层）；h5 端由 effect 向 wrapper 内 append 原生 canvas */}
      {!IS_H5 && <Canvas type='2d' id={canvasId} className='template-stage__canvas' />}
      {!IS_H5 && <Canvas type='2d' id={fgCanvasId} className='template-stage__canvas template-stage__canvas--fg' />}
    </View>
  )
}
