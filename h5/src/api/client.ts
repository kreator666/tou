import type { CardData, WeappSchemeData } from '../types'

// mock 开关:VITE_USE_MOCK=true 时用本地 mock 数据,后端未启动也能开发预览
const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'

interface Envelope<T> {
  code: number
  message?: string
  data: T
}

export class ApiError extends Error {
  code: number
  httpStatus: number

  constructor(code: number, message: string, httpStatus = 0) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.httpStatus = httpStatus
  }
}

async function request<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ApiError(-1, '网络连接失败，请稍后重试')
  }

  const body = (await res.json().catch(() => null)) as Envelope<T> | null
  if (body && typeof body === 'object' && typeof body.code === 'number') {
    if (body.code !== 0) {
      throw new ApiError(body.code, body.message || `请求失败(${res.status})`, res.status)
    }
    return body.data
  }
  throw new ApiError(res.status, `请求失败(${res.status})`, res.status)
}

/** 拉取名片公开数据:GET /api/p/{token}(开发环境经 vite proxy 到 localhost:8080) */
export async function fetchCardData(token: string): Promise<CardData> {
  if (USE_MOCK) {
    const { getMockCardData } = await import('./mock')
    return getMockCardData(token)
  }
  return request<CardData>(`/p/${encodeURIComponent(token)}`)
}

/** 获取拉起微信小程序收卡页参数:POST /api/p/{token}/scheme(匿名,无需 JWT) */
export async function fetchWeappScheme(token: string): Promise<WeappSchemeData> {
  if (USE_MOCK) {
    const { mockFetchWeappScheme } = await import('./mock')
    return mockFetchWeappScheme(token)
  }
  return request<WeappSchemeData>(`/p/${encodeURIComponent(token)}/scheme`, { method: 'POST' })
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
