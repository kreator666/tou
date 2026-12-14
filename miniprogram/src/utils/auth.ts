// 登录态守卫：tab 页/需要登录的页面在 useDidShow 时调用
import Taro from '@tarojs/taro'
import { getToken } from '@/api/request'

let redirecting = false

/** 未登录则跳转登录页（幂等防重），返回是否已登录 */
export function requireAuth(): boolean {
  if (getToken()) {
    redirecting = false
    return true
  }
  if (redirecting) return false
  const current = Taro.getCurrentInstance().router?.path?.replace(/^\//, '')
  if (current === 'pages/login/index') return false
  redirecting = true
  Taro.reLaunch({
    url: '/pages/login/index',
    complete: () => {
      setTimeout(() => {
        redirecting = false
      }, 300)
    },
  })
  return false
}
