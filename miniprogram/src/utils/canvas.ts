// Canvas 2d 平台抽象层
// 小程序端：Taro.createSelectorQuery().fields({node:true}) 拿 canvas 节点
// H5 端：Taro Canvas 渲染为 <taro-canvas-core> 包裹原生 <canvas>，直接 DOM 查询
// 差异点统一收口在本文件，页面不感知平台
import Taro from '@tarojs/taro'

/** 是否 H5 平台（编译期常量，weapp 打包时会被静态替换并摇掉 h5 分支） */
export const IS_H5 = process.env.TARO_ENV === 'h5'

/** 创建离屏 canvas（weapp: Taro.createOffscreenCanvas / h5: document.createElement） */
export function createOffscreen2d(width: number, height: number): any {
  if (IS_H5) {
    const c = document.createElement('canvas')
    c.width = width
    c.height = height
    return c
  }
  return Taro.createOffscreenCanvas({ type: '2d', width, height })
}

/**
 * 加载图片为 canvas 可用图源。
 * weapp：离屏 canvas 的 createImage（src 支持网络 URL 与本地临时路径，
 *        生产环境网络图需配 downloadFile 合法域名）；
 * h5：new Image + crossOrigin（后端已 CORS 全放开）。
 * 失败 resolve null，由调用方降级。
 */
export function loadCanvasImage(src: string, offscreenHost: any): Promise<any | null> {
  return new Promise((resolve) => {
    if (IS_H5) {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = src
      return
    }
    const img = offscreenHost.createImage()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export interface Canvas2dInfo {
  ctx: any
  /** canvas 节点（weapp 为 canvas node，h5 为 HTMLCanvasElement），可用于 requestAnimationFrame/createImage */
  canvas: any
  /** 实际生效的 dpr（上限 2） */
  dpr: number
  /** CSS 像素宽/高（已按 dpr 设置好画布分辨率与变换） */
  width: number
  height: number
}

/** dpr 上限 2（性能策略，照搬 tinyworld/h5 版） */
function cappedDpr(raw: number): number {
  return Math.min(raw || 1, 2)
}

/** H5 端按 id 找原生 canvas 元素（容器 id 下钻查找，兼容组件包裹层） */
function findH5Canvas(id: string): HTMLCanvasElement | null {
  const host = document.getElementById(id)
  if (!host) return null
  if (host.tagName === 'CANVAS') return host as HTMLCanvasElement
  return host.querySelector('canvas')
}

/**
 * 初始化 canvas 2d 上下文（自动处理 dpr 缩放，重复调用不叠加变换）。
 * 回调返回 CSS 像素尺寸与已就绪的 2d 上下文。
 * H5 端 Taro Canvas 是 Stencil web component，首次使用要懒加载组件 chunk 再水合，
 * inner <canvas> 可能数秒后才出现，这里做长窗口重试轮询（~10s）直到拿到可用画布。
 */
export function initCanvas2d(id: string, cb: (info: Canvas2dInfo) => void) {
  if (process.env.TARO_ENV === 'h5') {
    let attempts = 0
    const tryInit = () => {
      const canvas = findH5Canvas(id)
      const rect = canvas?.getBoundingClientRect()
      if (!canvas || !rect || rect.width === 0) {
        if (++attempts < 100) setTimeout(tryInit, 100)
        return
      }
      const dpr = cappedDpr(window.devicePixelRatio || 1)
      canvas.width = rect.width * dpr
      canvas.height = rect.height * dpr
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      // setTransform 幂等，重复初始化不会叠加缩放
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      cb({ ctx, canvas, dpr, width: rect.width, height: rect.height })
    }
    // Stencil 组件就绪信号（可用时），与轮询双保险
    const host = document.getElementById(id) as any
    if (host && typeof host.componentOnReady === 'function') {
      host.componentOnReady().then(() => setTimeout(tryInit, 0))
    }
    setTimeout(tryInit, 50)
    return
  }
  let attempts = 0
  const tryInit = () => {
    Taro.createSelectorQuery()
      .select(`#${id}`)
      .fields({ node: true, size: true })
      .exec((res) => {
        const node = res?.[0]?.node
        if (!node) {
          if (++attempts < 20) setTimeout(tryInit, 50)
          return
        }
        const { width, height } = res[0]
        const dpr = cappedDpr(Taro.getSystemInfoSync().pixelRatio || 2)
        node.width = width * dpr
        node.height = height * dpr
        const ctx = node.getContext('2d')
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        cb({ ctx, canvas: node, dpr, width, height })
      })
  }
  tryInit()
}

/**
 * 取触摸/鼠标事件相对 canvas 左上角的坐标。
 * - 小程序：touch.x / touch.y 即相对 canvas 的坐标
 * - H5：clientX/Y 减元素 bounding rect（触摸与鼠标统一）
 */
export function getCanvasPoint(e: any, canvasId: string): { x: number; y: number } {
  const t = e.touches?.[0] || e.changedTouches?.[0] || e
  if (process.env.TARO_ENV === 'h5') {
    const canvas = findH5Canvas(canvasId)
    const rect = canvas?.getBoundingClientRect()
    return {
      x: (t.clientX ?? 0) - (rect?.left ?? 0),
      y: (t.clientY ?? 0) - (rect?.top ?? 0),
    }
  }
  return { x: t.x ?? 0, y: t.y ?? 0 }
}
