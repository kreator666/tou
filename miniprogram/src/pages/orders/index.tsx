// 订单 tab：订单列表（状态标签 + 金额 + 时间），分页契约 {list,total,page,size}
import { View, Text, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getOrders } from '@/api/order'
import { Order } from '@/api/types'
import StatusTag from '@/components/StatusTag'
import ThemeRoot from '@/components/ThemeRoot'
import { skuName } from '@/config/skus'
import { requireAuth } from '@/utils/auth'
import { formatTime, formatYuan, orderStatusClass, orderStatusText } from '@/utils/format'
import './index.scss'

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loaded, setLoaded] = useState(false)

  useDidShow(async () => {
    if (!requireAuth()) return
    try {
      const page = await getOrders()
      setOrders(page.list)
    } finally {
      setLoaded(true)
    }
  })

  const goDetail = (o: Order) =>
    Taro.navigateTo({ url: `/pages/order-detail/index?orderId=${o.order_id}` })
  const goWorkshop = () => Taro.switchTab({ url: '/pages/workshop/index' })

  return (
    <ThemeRoot>
      <View className='orders-page'>
        {loaded && orders.length === 0 && (
          <View className='card orders-page__empty'>
            <Text className='text-title'>暂无订单</Text>
            <Text className='text-secondary'>去透卡工坊设计你的专属透卡吧</Text>
            <Button className='btn btn--primary' onClick={goWorkshop}>
              去逛逛
            </Button>
          </View>
        )}

        {orders.map((o) => (
          <View key={o.order_id} className='card order-item' onClick={() => goDetail(o)}>
            <View className='row--between'>
              <Text className='order-item__no'>订单号 {o.order_no}</Text>
              <StatusTag text={orderStatusText(o)} cls={orderStatusClass(o)} />
            </View>
            <View className='order-item__body'>
              <View
                className='order-item__thumb'
                style={{ background: o.design_snapshot?.artwork?.front?.bgColor || '#1B2A4A' }}
              >
                <Text className='order-item__thumb-text'>透</Text>
              </View>
              <View className='order-item__meta'>
                <Text className='order-item__sku'>{skuName(o.sku)}</Text>
                <Text className='text-secondary'>
                  设计稿 #{o.design_snapshot?.design_id || o.design_id} · x{o.qty}
                </Text>
                <Text className='text-secondary'>{formatTime(o.created_at)}</Text>
              </View>
              <Text className='order-item__amount'>¥{formatYuan(o.total)}</Text>
            </View>
          </View>
        ))}
      </View>
    </ThemeRoot>
  )
}
