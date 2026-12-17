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

/** 官方错误码表（wx.requestVirtualPayment 文档）中不可重试/需修正配置的错误 */
const SIGN_FAIL_MESSAGES: Record<number, string> = {
  [-15001]: '支付参数错误（-15001），请重试',
  [-15002]: '支付单号重复（-15002），请重新下单',
  [-15004]: '币种配置错误（-15004），请联系开发排查',
  [-15005]: '用户态签名校验失败（-15005），请重新下单',
  [-15006]: '支付签名校验失败（-15006），请稍后重试',
  [-15007]: '登录态已过期（-15007），请重新进入小程序后再试',
  [-15008]: '二级商户进件未完成（-15008），请联系微信商户平台',
  [-15009]: '代币未发布（-15009），请检查米大师后台',
  [-15010]: '道具未发布（-15010），请在米大师后台发布道具',
  [-15011]: '环境配置错误（-15011）：现网下单 env 只能为 0',
  [-15012]: '订单已关单（-15012），请重新下单',
  [-15013]: '道具价格与后台配置不一致（-15013），请核对道具定价',
  [-15014]: '道具发布生效中（-15014），约 10 分钟后可支付，请稍后再试',
  [-15016]: '支付参数格式错误（-15016），请联系开发排查',
  [-15017]: '商家收款受限（-15017），请登录微信商户平台查看原因',
  [-15018]: '道具审核未通过（-15018），请在米大师后台检查',
  [-15019]: '商户受限（-15019），请登录微信商户平台查看原因',
}

/** 官方错误码表中可稍后重试的瞬时错误 */
const RETRYABLE_MESSAGES: Record<number, string> = {
  [-15003]: '支付系统繁忙（-15003），请稍后重试',
  [-15020]: '操作过快（-15020），请稍后再试',
  [-15021]: '小程序被限频（-15021），请稍后再试',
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
  const signMsg = errCode !== undefined ? SIGN_FAIL_MESSAGES[errCode] : undefined
  if (signMsg) {
    return new VirtualPayError('sign', signMsg, errCode, err)
  }
  const retryMsg = errCode !== undefined ? RETRYABLE_MESSAGES[errCode] : undefined
  if (retryMsg) {
    return new VirtualPayError('network', retryMsg, errCode, err)
  }
  if (/network|timeout|timed out/i.test(errMsg)) {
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
