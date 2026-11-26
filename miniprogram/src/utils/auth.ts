// 登录态守卫：tab 页/需要登录的页面在 useDidShow 时调用
import Taro from '@tarojs/taro'
import { getToken } from '@/api/request'

/** 未登录则跳转登录页，返回是否已登录 */
export function requireAuth(): boolean {
  if (getToken()) return true
  Taro.reLaunch({ url: '/pages/login/index' })
  return false
}
