// 会员虚拟支付接口（需 JWT）
import { request } from './request'
import type { VirtualPayPrepareResult, VirtualPayQueryResult } from './types'

/** 虚拟支付下单：code 为点击购买时实时调用 Taro.login() 获取的登录凭证 */
export function prepareVirtualPay(skuId: string, code: string): Promise<VirtualPayPrepareResult> {
  return request<VirtualPayPrepareResult>({
    url: '/pay/virtual/prepare',
    method: 'POST',
    data: { sku_id: skuId, code },
    silent: true,
  })
}

/** 查询虚拟支付订单到账状态（用于支付成功确认与补单查询） */
export function queryVirtualPay(outTradeNo: string): Promise<VirtualPayQueryResult> {
  return request<VirtualPayQueryResult>({
    url: '/pay/virtual/query',
    method: 'POST',
    data: { out_trade_no: outTradeNo },
    silent: true,
  })
}
