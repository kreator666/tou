// 微信虚拟支付（米大师道具直购）封装：仅微信小程序环境可用
import Taro from '@tarojs/taro'
import type { VirtualPayPrepareResult } from '@/api/types'
import { IS_WECHAT_MINIPROGRAM } from './wechatAuth'

interface VirtualPaymentFailError {
  errCode?: number
  errMsg?: string
  [key: string]: unknown
}

declare const wx:
  | {
      canIUse?: (schema: string) => boolean
      requestVirtualPayment?: (options: {
        signData: string
        paySig: string
        signature: string
        mode: 'short_series_goods'
        success?: (res: unknown) => void
        fail?: (err: VirtualPaymentFailError) => void
      }) => void
    }
  | undefined

export type VirtualPayErrorKind = 'unsupported' | 'cancel' | 'sign' | 'network' | 'unknown'

/** 虚拟支付错误：kind 供页面区分取消、环境不支持与需要补单查询的异常 */
export class VirtualPayError extends Error {
  kind: VirtualPayErrorKind
  errCode?: number
  raw?: unknown

  constructor(kind: VirtualPayErrorKind, message: string, errCode?: number, raw?: unknown) {
    super(message)
    this.name = 'VirtualPayError'
    this.kind = kind
    this.errCode = errCode
    this.raw = raw
  }
}

/** 是否支持调起微信虚拟支付 */
export function canUseVirtualPayment(): boolean {
  if (
    !IS_WECHAT_MINIPROGRAM ||
    typeof wx === 'undefined' ||
    typeof wx.requestVirtualPayment !== 'function'
  ) {
    return false
  }
  try {
    if (typeof wx.canIUse === 'function') return wx.canIUse('requestVirtualPayment')
    if (typeof Taro.canIUse === 'function') return Taro.canIUse('requestVirtualPayment')
  } catch {
    return false
  }
  return true
}

/** 将微信原生 fail 回调归一化为可读错误 */
export function normalizeVirtualPayError(err: unknown): VirtualPayError {
  if (err instanceof VirtualPayError) return err
  const fail = (err || {}) as VirtualPaymentFailError
  const errCode = typeof fail.errCode === 'number' ? fail.errCode : undefined
  const errMsg = String(fail.errMsg || (err instanceof Error ? err.message : '') || '')

  if (errCode === -2 || /cancel/i.test(errMsg)) {
    return new VirtualPayError('cancel', '已取消支付', errCode, err)
  }
  if (errCode === -15007) {
    return new VirtualPayError('sign', '登录态已过期，请重新登录后再试', errCode, err)
  }
  if (errCode === -15005 || errCode === -15006) {
    return new VirtualPayError('sign', '支付签名验证失败，请重新下单', errCode, err)
  }
  if (errCode === -15002 || errCode === -15010 || errCode === -15013) {
    return new VirtualPayError('sign', '支付参数校验失败，请稍后重试', errCode, err)
  }
  if (errCode === -15011) {
    return new VirtualPayError('unsupported', '当前微信版本或设备不支持虚拟支付', errCode, err)
  }
  if (errCode === -15001 || /network|timeout|timed out/i.test(errMsg)) {
    return new VirtualPayError('network', '支付网络异常，可重试或点击查询到账', errCode, err)
  }
  return new VirtualPayError(
    'unknown',
    errCode !== undefined ? `支付未完成（错误码 ${errCode}），可点击查询到账` : '支付未完成，可重试或点击查询到账',
    errCode,
    err
  )
}

/**
 * 调起 wx.requestVirtualPayment（原生 API 不支持 Promise 风格，这里包装 success/fail）。
 * sign_data 原样透传，禁止 JSON.parse 后重新序列化。
 */
export function requestVirtualPayment(
  prepare: Pick<VirtualPayPrepareResult, 'sign_data' | 'pay_sig' | 'signature' | 'mode'>
): Promise<void> {
  if (!IS_WECHAT_MINIPROGRAM) {
    return Promise.reject(new VirtualPayError('unsupported', '请在微信小程序中开通会员'))
  }
  if (!canUseVirtualPayment() || typeof wx === 'undefined' || !wx.requestVirtualPayment) {
    return Promise.reject(
      new VirtualPayError('unsupported', '当前微信版本不支持虚拟支付，请升级微信后重试')
    )
  }
  return new Promise<void>((resolve, reject) => {
    try {
      wx.requestVirtualPayment!({
        signData: prepare.sign_data,
        paySig: prepare.pay_sig,
        signature: prepare.signature,
        mode: prepare.mode || 'short_series_goods',
        success: () => resolve(),
        fail: (err) => reject(normalizeVirtualPayError(err)),
      })
    } catch (e) {
      reject(normalizeVirtualPayError(e))
    }
  })
}
