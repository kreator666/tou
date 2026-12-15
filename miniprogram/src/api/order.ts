// 订单 / 配置接口
import { request } from './request'
import { Address, Order, PageResult, PublicConfig } from './types'

/** 公开配置：单价 / 运费 / 制作时效（ADR-005 配置化；驼峰 Map，金额字符串、单位元） */
export function getPublicConfig(): Promise<PublicConfig> {
  return request({ url: '/config/public' })
}

/**
 * 下单（服务端计价，前端金额仅展示）。
 * sku 为材质标记（GET /products/skus 下发的 sku_id，本地常量 SKU_OPTIONS 兜底），
 * 服务端按该 SKU 单价计算 amount = unit_price * qty + freight。
 */
export function createOrder(data: {
  design_id: number | string
  sku: string
  qty: number
  shipping_address: Address
}): Promise<Order> {
  return request({ url: '/orders', method: 'POST', data })
}

/** 订单列表（分页 {list,total,page,size}） */
export function getOrders(page = 1, size = 20): Promise<PageResult<Order>> {
  return request({ url: '/orders', data: { page, size } })
}

/** 订单详情 */
export function getOrder(orderId: string | number): Promise<Order> {
  return request({ url: `/orders/${orderId}` })
}

/**
 * 模拟支付（仅 mock/联调环境）。
 * TODO(正式环境)：替换为微信支付——后端下单返回 prepay 参数，
 * 前端调 Taro.requestPayment 拉起微信支付，支付结果以 /api/pay/wechat/notify 回调为准。
 */
export function mockPayOrder(orderId: string | number): Promise<Order> {
  return request({ url: `/orders/${orderId}/mock-pay`, method: 'POST' })
}
