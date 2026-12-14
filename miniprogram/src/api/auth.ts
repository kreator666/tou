// 认证接口
import { request } from './request'
import { User } from './types'

/** 手机号或邮箱 + 密码注册（8-64 位，注册即登录），返回 JWT 与用户信息 */
export function register(
  account: string,
  password: string
): Promise<{ token: string; user: User }> {
  return request({ url: '/auth/register', method: 'POST', data: { account, password } })
}

/** 手机号或邮箱 + 密码登录，返回 JWT 与用户信息 */
export function loginByPassword(
  account: string,
  password: string
): Promise<{ token: string; user: User }> {
  return request({ url: '/auth/login-password', method: 'POST', data: { account, password } })
}

/** 微信一键登录：Taro.login 返回的 code 换 JWT 与用户信息 */
export function loginByWechat(code: string): Promise<{ token: string; user: User }> {
  return request({ url: '/auth/wechat', method: 'POST', data: { code } })
}
