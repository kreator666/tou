// 网络层封装：Taro.request + JWT 自动携带 + 响应信封解包 + mock 开关
import Taro from '@tarojs/taro'
import { API_BASE, MOCK_ENABLED } from '@/config'
import { ApiEnvelope } from './types'

const TOKEN_KEY = 'tou_token'

export function getToken(): string {
  try {
    return Taro.getStorageSync(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setToken(token: string) {
  Taro.setStorageSync(TOKEN_KEY, token)
}

export function clearToken() {
  Taro.removeStorageSync(TOKEN_KEY)
}

interface RequestOptions {
  url: string
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  data?: any
  /** 静默模式：出错不 toast（如主题同步） */
  silent?: boolean
}

/** 业务错误（信封 code !== 0） */
export class BizError extends Error {
  code: number
  constructor(code: number, message: string) {
    super(message)
    this.code = code
  }
}

/**
 * 统一请求入口。
 * - mock 开启时直接走 src/mock 路由，不发起真实请求
 * - 自动携带 Authorization: Bearer <jwt>
 * - 信封 {code,message,data}：code===0 返回 data，否则抛 BizError 并 toast
 */
export async function request<T = any>(options: RequestOptions): Promise<T> {
  const { url, method = 'GET', data, silent } = options
  const token = getToken()

  let envelope: ApiEnvelope<T>
  if (MOCK_ENABLED) {
    // 动态引入 mock，避免真接口构建时把整套 mock 数据打进主包
    const { mockRequest } = await import('@/mock')
    envelope = await mockRequest<T>({ url, method, data, token })
  } else {
    try {
      const res = await Taro.request<ApiEnvelope<T>>({
        url: `${API_BASE}${url}`,
        method,
        data,
        header: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        timeout: 10000,
      })
      envelope = res.data
    } catch (e) {
      if (!silent) {
        Taro.showToast({ title: '网络异常，请稍后重试', icon: 'none' })
      }
      throw e
    }
  }

  if (envelope.code === 0) {
    return envelope.data
  }
  // 401 未登录：清 token 并跳转登录页
  if (envelope.code === 401) {
    clearToken()
    Taro.reLaunch({ url: '/pages/login/index' })
  }
  if (!silent) {
    Taro.showToast({ title: envelope.message || '请求失败', icon: 'none' })
  }
  throw new BizError(envelope.code, envelope.message)
}
