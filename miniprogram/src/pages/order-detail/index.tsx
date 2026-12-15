// 订单详情：履约进度 + 物流单号 + 设计快照缩略 + 金额明细 + 待支付时模拟支付
import { View, Text, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getOrder, mockPayOrder } from '@/api/order'
import { Order } from '@/api/types'
import ArtworkThumb from '@/components/ArtworkThumb'
import StatusTag from '@/components/StatusTag'
import ThemeRoot from '@/components/ThemeRoot'
import { skuName } from '@/config/skus'
import { useProductSkus } from '@/hooks/useProductSkus'
import { requireAuth } from '@/utils/auth'
import {
  FULFILL_STEPS,
  formatTime,
  formatYuan,
  orderStatusClass,
  orderStatusText,
} from '@/utils/format'
import './index.scss'

export default function OrderDetailPage() {
  const { allSkus, reload: reloadSkus, isDelisted } = useProductSkus()
  const [order, setOrder] = useState<Order | null>(null)

  const load = async () => {
    const params = Taro.getCurrentInstance().router?.params || {}
    if (!params.orderId) return
    const [o] = await Promise.all([getOrder(params.orderId), reloadSkus()])
    setOrder(o)
  }

  useDidShow(() => {
    if (!requireAuth()) return
    load()
  })

  /** 模拟支付（正式环境接微信支付，见 api/order.ts 注释） */
  const handleMockPay = async () => {
    if (!order) return
    await mockPayOrder(order.order_id)
    Taro.showToast({ title: '支付成功（模拟）', icon: 'success' })
    load()
  }

  if (!order) {
    return (
      <ThemeRoot>
        <View className='order-detail' />
      </ThemeRoot>
    )
  }

  const addr = order.shipping_address
  // 履约进度：server 无状态历史接口，按 fulfillment_status 推导当前步骤
  const currentStep =
    order.payment_status === '待支付' ? 0 : Math.max(1, FULFILL_STEPS.indexOf(order.fulfillment_status))
  const isCancelled = order.fulfillment_status === '已取消' || order.fulfillment_status === '售后中'

  return (
    <ThemeRoot>
      <View className='order-detail'>
        {/* 状态 */}
        <View className='card row--between'>
          <Text className='text-title'>订单状态</Text>
          <StatusTag text={orderStatusText(order)} cls={orderStatusClass(order)} />
        </View>

        {/* 履约进度 */}
        <View className='card'>
          <Text className='text-title'>进度</Text>
          <View className='order-detail__timeline'>
            {FULFILL_STEPS.map((step, i) => (
              <View key={step} className='order-detail__timeline-item'>
                <View
                  className={`order-detail__dot ${
                    !isCancelled && i === currentStep ? 'order-detail__dot--current' : ''
                  }`}
                />
                <View className='order-detail__timeline-body'>
                  <Text>{step}</Text>
                  {i === 0 && <Text className='text-secondary'>{formatTime(order.created_at)}</Text>}
                  {!isCancelled && i === currentStep && i > 0 && (
                    <Text className='text-secondary'>{formatTime(order.updated_at)}</Text>
                  )}
                </View>
              </View>
            ))}
          </View>
          {isCancelled && (
            <Text className='text-secondary'>
              订单{order.fulfillment_status}
              {order.reject_reason ? `：${order.reject_reason}` : ''}
            </Text>
          )}
          {order.logistics_no && (
            <View className='row--between order-detail__logistics'>
              <Text className='text-secondary'>物流单号</Text>
              <Text>{order.logistics_no}</Text>
            </View>
          )}
        </View>

        {/* 设计快照缩略（支付后快照冻结，架构 4.5） */}
        <View className='card'>
          <Text className='text-title'>设计快照</Text>
          <View className='order-detail__snapshot'>
            <ArtworkThumb artwork={order.design_snapshot?.artwork} className='order-detail__snapshot-thumb' />
            <View>
              <View className='row'>
                <Text className='order-detail__sku-name'>{skuName(order.sku, allSkus)}</Text>
                {isDelisted(order.sku) && <Text className='order-detail__sku-tag'>已下架</Text>}
              </View>
              {isDelisted(order.sku) && (
                <Text className='order-detail__delisted-tip'>
                  该材质已下架，如需再次购买请重新选择上架材质
                </Text>
              )}
              <Text className='text-secondary order-detail__snapshot-meta'>
                模板：#{order.design_snapshot?.template_id} · 数量 x{order.qty}
              </Text>
              <Text className='text-secondary order-detail__snapshot-meta'>
                设计稿：{order.design_snapshot?.design_id || '自定义'}
              </Text>
            </View>
          </View>
        </View>

        {/* 金额与地址 */}
        <View className='card'>
          <View className='row--between order-detail__row'>
            <Text className='text-secondary'>商品金额</Text>
            <Text>¥{formatYuan(order.amount)}</Text>
          </View>
          <View className='row--between order-detail__row'>
            <Text className='text-secondary'>运费</Text>
            <Text>¥{formatYuan(order.freight)}</Text>
          </View>
          <View className='row--between order-detail__row order-detail__total'>
            <Text>合计</Text>
            <Text className='order-detail__total-num'>¥{formatYuan(order.total)}</Text>
          </View>
          <View className='order-detail__addr'>
            <Text className='text-secondary'>
              {addr.receiver} {addr.phone}
            </Text>
            <Text className='text-secondary order-detail__addr-detail'>
              {addr.region} {addr.detail}
            </Text>
          </View>
        </View>

        {order.payment_status === '待支付' && (
          <View className='order-detail__footer'>
            <Button className='btn btn--accent' onClick={handleMockPay}>
              模拟支付 ¥{formatYuan(order.total)}
            </Button>
          </View>
        )}
      </View>
    </ThemeRoot>
  )
}
