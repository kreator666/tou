// 认证接口
import { request } from './request'
import { User } from './types'

/** 发送短信验证码（mock 环境固定 123456） */
export function sendSmsCode(phone: string): Promise<{ sent: boolean }> {
  return request({ url: '/auth/sms-code', method: 'POST', data: { phone } })
}

/** 手机号 + 验证码登录，返回 JWT 与用户信息 */
export function loginBySms(
  phone: string,
  code: string
): Promise<{ token: string; user: User }> {
  return request({ url: '/auth/login', method: 'POST', data: { phone, code } })
}
