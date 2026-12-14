// 确认订单页：选材质/数量 + 价格明细（ADR-005 价格运费从 /api/config/public 读）+ 地址表单 + 提交/模拟支付
// 材质选项为本地常量（后端暂无 SKU 接口，见 src/config/skus.ts TODO），计价以后端 cardUnitPrice 为准
import { View, Text, Button, Input } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { createOrder, getPublicConfig, mockPayOrder } from '@/api/order'
import { Address, Order, PublicConfig } from '@/api/types'
import ThemeRoot from '@/components/ThemeRoot'
import { SKU_OPTIONS } from '@/config/skus'
import { requireAuth } from '@/utils/auth'
import { clampNumber } from '@/utils/cardLayout'
import { formatYuan } from '@/utils/format'
import './index.scss'

export default function OrderConfirmPage() {
  const [config, setConfig] = useState<PublicConfig | null>(null)
  const [skuId, setSkuId] = useState('')
  const [qty, setQty] = useState(1)
  const [address, setAddress] = useState<Address>({ receiver: '', phone: '', region: '', detail: '' })
  const [designId, setDesignId] = useState('')
  const [templateId, setTemplateId] = useState('')
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useDidShow(async () => {
    if (!requireAuth()) return
    const params = Taro.getCurrentInstance().router?.params || {}
    setDesignId(params.designId || '')
    setTemplateId(params.templateId || '')
    const cfg = await getPublicConfig()
    setConfig(cfg)
    const initSku = SKU_OPTIONS.some((s) => s.sku_id === params.sku)
      ? params.sku!
      : SKU_OPTIONS[0]?.sku_id || ''
    setSkuId(initSku)
    setQty(clampNumber(Number(params.qty) || 1, 1, 9999))
  })

  // 服务端按 cardUnitPrice × qty + freight 计价（ADR-005），此处仅作展示
  const unitPrice = parseFloat(config?.cardUnitPrice || '0')
  const amount = unitPrice * qty
  const freight = parseFloat(config?.freight || '0')
  const total = amount + freight

  const setAddr = (key: keyof Address, value: string) =>
    setAddress((a) => ({ ...a, [key]: value }))

  const validate = (): boolean => {
    if (!designId) {
      Taro.showToast({ title: '缺少设计稿，请从设计器进入下单', icon: 'none' })
      return false
    }
    if (!address.receiver.trim() || !/^1\d{10}$/.test(address.phone) || !address.region.trim() || !address.detail.trim()) {
      Taro.showToast({ title: '请完整填写收货地址', icon: 'none' })
      return false
    }
    return true
  }

  /** 提交订单（服务端计价，前端金额仅展示） */
  const handleSubmit = async () => {
    if (!validate() || !config) return
    setSubmitting(true)
    try {
      const order = await createOrder({
        design_id: designId,
        sku: skuId,
        qty,
        shipping_address: address,
      })
      setCreatedOrder(order)
    } catch {
      // toast 已在 request 层处理
    } finally {
      setSubmitting(false)
    }
  }

  /**
   * 模拟支付（仅 mock/联调环境）
   * TODO(正式环境)：改为 Taro.requestPayment 拉起微信支付，
   * 支付结果以服务端 /api/pay/wechat/notify 回调为准
   */
  const handleMockPay = async () => {
    if (!createdOrder) return
    const order = await mockPayOrder(createdOrder.order_id)
    Taro.showToast({ title: '支付成功（模拟）', icon: 'success' })
    setTimeout(() => {
      Taro.redirectTo({ url: `/pages/order-detail/index?orderId=${order.order_id}` })
    }, 500)
  }

  return (
    <ThemeRoot>
      <View className='order-confirm'>
        {/* 材质选择 */}
        <View className='card'>
          <Text className='text-title'>选择材质</Text>
          {SKU_OPTIONS.map((s) => (
            <View
              key={s.sku_id}
              className={`order-confirm__sku ${skuId === s.sku_id ? 'order-confirm__sku--active' : ''}`}
              onClick={() => setSkuId(s.sku_id)}
            >
              <View>
                <Text className='order-confirm__sku-name'>{s.name}</Text>
                <Text className='text-secondary order-confirm__sku-desc'>{s.desc}</Text>
              </View>
              <Text className='order-confirm__sku-price'>¥{formatYuan(config?.cardUnitPrice)}</Text>
            </View>
          ))}
          <View className='row--between order-confirm__qty'>
            <Text>数量（1–9999）</Text>
            <View className='row'>
              <Button className='btn btn--ghost order-confirm__step' onClick={() => setQty(Math.max(1, qty - 1))}>
                -
              </Button>
              <Input
                className='order-confirm__qty-input'
                type='number'
                value={String(qty)}
                onInput={(e) => setQty(clampNumber(Number(e.detail.value) || 1, 1, 9999))}
              />
              <Button className='btn btn--ghost order-confirm__step' onClick={() => setQty(Math.min(9999, qty + 1))}>
                +
              </Button>
            </View>
          </View>
          {config && (
            <Text className='text-secondary order-confirm__days'>制作时效：支付后约 {config.productionDays} 个工作日</Text>
          )}
        </View>

        {/* 价格明细 */}
        <View className='card'>
          <Text className='text-title'>价格明细</Text>
          <View className='row--between order-confirm__price-row'>
            <Text className='text-secondary'>商品金额（¥{formatYuan(config?.cardUnitPrice)} × {qty}）</Text>
            <Text>¥{formatYuan(amount)}</Text>
          </View>
          <View className='row--between order-confirm__price-row'>
            <Text className='text-secondary'>运费</Text>
            <Text>¥{formatYuan(freight)}</Text>
          </View>
          <View className='row--between order-confirm__price-row order-confirm__total'>
            <Text>合计</Text>
            <Text className='order-confirm__total-num'>¥{formatYuan(total)}</Text>
          </View>
        </View>

        {/* 收货地址 */}
        <View className='card'>
          <Text className='text-title'>收货地址</Text>
          <View className='form-item'>
            <Text className='form-item__label'>收件人</Text>
            <Input className='form-item__input' placeholder='姓名' value={address.receiver} onInput={(e) => setAddr('receiver', e.detail.value)} />
          </View>
          <View className='form-item'>
            <Text className='form-item__label'>手机号</Text>
            <Input className='form-item__input' type='number' maxlength={11} placeholder='联系电话' value={address.phone} onInput={(e) => setAddr('phone', e.detail.value)} />
          </View>
          <View className='form-item'>
            <Text className='form-item__label'>所在地区</Text>
            <Input className='form-item__input' placeholder='省 / 市 / 区' value={address.region} onInput={(e) => setAddr('region', e.detail.value)} />
          </View>
          <View className='form-item'>
            <Text className='form-item__label'>详细地址</Text>
            <Input className='form-item__input' placeholder='街道、门牌号等' value={address.detail} onInput={(e) => setAddr('detail', e.detail.value)} />
          </View>
        </View>

        {/* 提交 / 模拟支付 */}
        {!createdOrder ? (
          <View className='order-confirm__footer'>
            <Button className={`btn btn--primary ${submitting ? 'btn--disabled' : ''}`} disabled={submitting} onClick={handleSubmit}>
              提交订单 ¥{formatYuan(total)}
            </Button>
          </View>
        ) : (
          <View className='card order-confirm__pay-box'>
            <Text className='text-title'>订单已创建（{createdOrder.order_no}）</Text>
            <Text className='text-secondary'>当前为模拟支付；正式环境将拉起微信支付</Text>
            <Button className='btn btn--accent' onClick={handleMockPay}>
              模拟支付 ¥{formatYuan(createdOrder.total)}
            </Button>
          </View>
        )}
      </View>
    </ThemeRoot>
  )
}
