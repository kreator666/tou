import axios, { AxiosError, AxiosResponse } from 'axios'
import { message } from 'antd'
import { useAuthStore } from '@/store/auth'
import { setupMock } from '@/mock'

declare module 'axios' {
  interface AxiosRequestConfig {
    /** 为 true 时不由全局拦截器弹出错误提示，交由调用方自行处理 */
    skipErrorMessage?: boolean
  }
}

/** axios 实例：baseURL /api，由 vite proxy 转发到后端 8080 */
const request = axios.create({
  baseURL: '/api',
  timeout: 15000,
})

// 内置 mock：未显式设置 VITE_USE_MOCK=false 时默认开启，
// 后端未启动也能完整演示所有页面（拦截在 adapter 层，不发出真实请求）
if (import.meta.env.VITE_USE_MOCK !== 'false') {
  setupMock(request)
}

// 请求拦截器：携带 Authorization: Bearer <token>
request.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// 响应拦截器：统一拆信封 {code, message, data}；401 跳登录
request.interceptors.response.use(
  (response: AxiosResponse) => {
    const body = response.data
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code === 0) {
        return body.data
      }
      if (!response.config.skipErrorMessage) {
        message.error(body.message || '请求失败')
      }
      return Promise.reject(new Error(body.message || '请求失败'))
    }
    return body
  },
  (error: AxiosError<{ message?: string }>) => {
    if (error.response?.status === 401) {
      // 登录失效：清空登录态并跳转登录页
      useAuthStore.getState().logout()
      if (!location.pathname.startsWith('/login')) {
        message.warning('登录已失效，请重新登录')
        location.href = '/login'
      }
      return Promise.reject(error)
    }
    if (!error.config?.skipErrorMessage) {
      const msg = error.response?.data?.message || error.message || '网络异常'
      message.error(msg)
    }
    return Promise.reject(error)
  },
)

export default request
