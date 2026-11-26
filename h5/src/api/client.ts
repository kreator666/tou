import type { CardData } from '../types'

// mock 开关:VITE_USE_MOCK=true 时用本地 mock 数据,后端未启动也能开发预览
const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'

interface Envelope<T> {
  code: number
  message: string
  data: T
}

/** 拉取名片公开数据:GET /api/p/{token}(开发环境经 vite proxy 到 localhost:8080) */
export async function fetchCardData(token: string): Promise<CardData> {
  if (USE_MOCK) {
    const { getMockCardData } = await import('./mock')
    return getMockCardData(token)
  }
  const res = await fetch(`/api/p/${encodeURIComponent(token)}`)
  if (!res.ok) throw new Error(`请求失败(${res.status})`)
  const body = (await res.json()) as Envelope<CardData>
  if (body.code !== 0) throw new Error(body.message || '加载失败')
  return body.data
}

/** 埋点上报:POST /api/p/{token}/events {action};sendBeacon 优先,页面跳转/关闭时也能送达 */
export function reportEvent(token: string, action: string): void {
  if (USE_MOCK) {
    // mock 模式下打到控制台,便于开发时核对埋点时机
    console.info(`[mock 埋点] token=${token} action=${action}`)
    return
  }
  const url = `/api/p/${encodeURIComponent(token)}/events`
  const payload = JSON.stringify({ action })
  if (navigator.sendBeacon) {
    const blob = new Blob([payload], { type: 'application/json' })
    if (navigator.sendBeacon(url, blob)) return
  }
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true,
  }).catch(() => {
    // 埋点失败静默,不影响名片浏览
  })
}
