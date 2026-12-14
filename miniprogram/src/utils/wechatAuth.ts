// 微信一键登录封装：仅真实微信小程序环境通过 Taro.login 换取 code
import Taro from '@tarojs/taro'
import { loginByWechat } from '@/api/auth'
import { setToken } from '@/api/request'

declare const wx: unknown

/** 是否处于真实微信小程序运行环境 */
export const IS_WECHAT_MINIPROGRAM =
  process.env.TARO_ENV === 'weapp' && typeof wx !== 'undefined'

/** 是否支持一键微信登录（仅微信小程序） */
export const CAN_WECHAT_LOGIN = IS_WECHAT_MINIPROGRAM

/**
 * 微信一键登录：获取 code → POST /auth/wechat → 写入 JWT。
 * 成功返回 true；失败返回 false（错误提示由 request 层或此处 toast 处理）。
 */
export async function wechatLogin(): Promise<boolean> {
  if (!IS_WECHAT_MINIPROGRAM) {
    Taro.showToast({ title: '微信一键登录请在微信小程序中使用', icon: 'none' })
    return false
  }
  try {
    const loginRes = await Taro.login()
    if (!loginRes.code) {
      Taro.showToast({ title: '微信登录失败，请重试', icon: 'none' })
      return false
    }
    const res = await loginByWechat(loginRes.code)
    setToken(res.token)
    return true
  } catch {
    // toast 已在 request 层处理
    return false
  }
}
