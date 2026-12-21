// 确认订单页：动态材质/数量 + 价格明细（SKU 单价 × 数量 + 运费，实际以服务端结算为准）+ 地址表单 + 提交/支付（微信支付，TARO_APP_PAY_MOCK=true 时模拟支付）
import { View, Text, Button, Input } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useEffect, useRef, useState } from 'react'
import { createOrder, getPublicConfig, mockPayOrder, payWechat } from '@/api/order'
import { Address, Order, PublicConfig } from '@/api/types'
import ThemeRoot from '@/components/ThemeRoot'
import { PAY_MOCK_ENABLED } from '@/config'
import {
  parseSkuUnitPrice,
  resolveSkuUnitPrice,
  SKU_OPTIONS,
  skuDescription,
  skuName,
} from '@/config/skus'
import { useProductSkus } from '@/hooks/useProductSkus'
import { requireAuth } from '@/utils/auth'
import { clampNumber } from '@/utils/cardLayout'
import { formatYuan } from '@/utils/format'
import './index.scss'

export default function OrderConfirmPage() {
  const { skus, allSkus, fromRemote, fallbackUnitPrice, reload: reloadSkus, isEnabled, isDelisted } =
    useProductSkus()
  const [config, setConfig] = useState<PublicConfig | null>(null)
  const [skuId, setSkuId] = useState(SKU_OPTIONS[0]?.sku_id || '')
  const [qty, setQty] = useState(1)
  const [address, setAddress] = useState<Address>({ receiver: '', phone: '', region: '', detail: '' })
  const [designId, setDesignId] = useState('')
  const [templateId, setTemplateId] = useState('')
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [paying, setPaying] = useState(false)
  const hasParamSkuRef = useRef(false)
  const userPickedRef = useRef(false)

  useDidShow(async () => {
    if (!requireAuth()) return
    const params = Taro.getCurrentInstance().router?.params || {}
    setDesignId(params.designId || '')
    setTemplateId(params.templateId || '')
    hasParamSkuRef.current = !!params.sku
    userPickedRef.current = false
    if (params.sku) setSkuId(params.sku)
    setQty(clampNumber(Number(params.qty) || 1, 1, 9999))
    const [cfg] = await Promise.all([getPublicConfig().catch(() => null), reloadSkus()])
    setConfig(cfg)
  })

  // 未指定材质且默认材质未上架时，自动选中首个上架材质；指定材质或用户已选时保留原选择以提示下架
  useEffect(() => {
    if (
      !hasParamSkuRef.current &&
      !userPickedRef.current &&
      skus.length > 0 &&
      !skus.some((s) => s.sku_id === skuId)
    ) {
      setSkuId(skus[0].sku_id)
    }
  }, [skus, skuId])

  const delisted = isDelisted(skuId)
  const skuInvalid =
    !skuId || delisted || (!fromRemote && !skus.some((s) => s.sku_id === skuId))
  const selectedSku = allSkus.find((s) => s.sku_id === skuId)
  const fallbackPrice = config?.cardUnitPrice ?? fallbackUnitPrice
  const unitPrice = skuInvalid ? null : resolveSkuUnitPrice(selectedSku, fallbackPrice)
  const amount = unitPrice === null ? null : Math.round(unitPrice * qty * 100) / 100
  const freight = parseSkuUnitPrice(config?.freight) ?? 0
  const total = amount === null ? null : Math.round((amount + freight) * 100) / 100

  const setAddr = (key: keyof Address, value: string) =>
    setAddress((a) => ({ ...a, [key]: value }))

  const validate = (): boolean => {
    if (!designId) {
      Taro.showToast({ title: '缺少设计稿，请从设计器进入下单', icon: 'none' })
      return false
    }
    if (skuInvalid) {
      Taro.showToast({ title: '请重新选择上架材质', icon: 'none' })
      return false
    }
    if (!address.receiver.trim() || !/^1\d{10}$/.test(address.phone) || !address.region.trim() || !address.detail.trim()) {
      Taro.showToast({ title: '请完整填写收货地址', icon: 'none' })
      return false
    }
    return true
  }

  /** 提交订单（服务端按 SKU 单价计价，前端金额仅展示） */
  const handleSubmit = async () => {
    if (!validate() || submitting) return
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
   * 模拟支付（仅 TARO_APP_PAY_MOCK=true 的联调环境）
   */
  const handleMockPay = async () => {
    if (!createdOrder) return
    const order = await mockPayOrder(createdOrder.order_id)
    Taro.showToast({ title: '支付成功（模拟）', icon: 'success' })
    setTimeout(() => {
      Taro.redirectTo({ url: `/pages/order-detail/index?orderId=${order.order_id}` })
    }, 500)
  }

  /**
   * 真实微信支付：后端 v3 JSAPI 下单返回 prepay 参数 → wx.requestPayment 拉起收银台。
   * 支付结果以服务端 /api/pay/wechat/notify 回调为准；fail/cancel 均提示「支付未完成」。
   */
  const handleWechatPay = async () => {
    if (!createdOrder || paying) return
    setPaying(true)
    try {
      const params = await payWechat(createdOrder.order_id)
      await Taro.requestPayment({
        timeStamp: params.timeStamp,
        nonceStr: params.nonceStr,
        package: params.package,
        signType: params.signType,
        paySign: params.paySign,
      })
      Taro.showToast({ title: '支付成功', icon: 'success' })
      setTimeout(() => {
        Taro.redirectTo({ url: `/pages/order-detail/index?orderId=${createdOrder.order_id}` })
      }, 500)
    } catch {
      // request 层已 toast 下单类错误；支付取消/失败统一提示
      Taro.showToast({ title: '支付未完成', icon: 'none' })
    } finally {
      setPaying(false)
    }
  }

  return (
    <ThemeRoot>
      <View className='order-confirm'>
        {/* 材质选择 */}
        <View className='card'>
          <Text className='text-title'>选择材质</Text>
          {!!skuId && !isEnabled(skuId) && (
            <View className='order-confirm__sku order-confirm__sku--active order-confirm__sku--delisted'>
              <View className='order-confirm__sku-info'>
                <View className='row'>
                  <Text className='order-confirm__sku-name'>{skuName(skuId, allSkus)}</Text>
                  <Text className='order-confirm__sku-tag'>已下架</Text>
                </View>
                <Text className='text-secondary order-confirm__sku-desc'>
                  该材质已下架或暂不可选，请重新选择上架材质
                </Text>
              </View>
            </View>
          )}
          {skus.map((s) => (
            <View
              key={s.sku_id}
              className={`order-confirm__sku ${skuId === s.sku_id ? 'order-confirm__sku--active' : ''}`}
              onClick={() => {
                userPickedRef.current = true
                setSkuId(s.sku_id)
              }}
            >
              <View className='order-confirm__sku-info'>
                <Text className='order-confirm__sku-name'>{s.name}</Text>
                {!!skuDescription(s) && (
                  <Text className='text-secondary order-confirm__sku-desc'>{skuDescription(s)}</Text>
                )}
              </View>
              <Text className='order-confirm__sku-price'>
                ¥{formatYuan(resolveSkuUnitPrice(s, fallbackPrice))}/张
              </Text>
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
            <Text className='text-secondary'>
              商品金额（{unitPrice !== null ? `¥${formatYuan(unitPrice)} × ${qty}` : '请先选择上架材质'}）
            </Text>
            <Text>{amount !== null ? `¥${formatYuan(amount)}` : '—'}</Text>
          </View>
          <View className='row--between order-confirm__price-row'>
            <Text className='text-secondary'>运费</Text>
            <Text>¥{formatYuan(freight)}</Text>
          </View>
          <View className='row--between order-confirm__price-row order-confirm__total'>
            <Text>合计</Text>
            <Text className='order-confirm__total-num'>
              {total !== null ? `¥${formatYuan(total)}` : '—'}
            </Text>
          </View>
          <Text className='text-secondary order-confirm__settle-tip'>实际金额以服务端结算为准</Text>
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
            <Button
              className={`btn btn--primary ${submitting || skuInvalid ? 'btn--disabled' : ''}`}
              disabled={submitting || skuInvalid}
              onClick={handleSubmit}
            >
              {skuInvalid ? '请重新选择上架材质' : `提交订单 ¥${formatYuan(total)}`}
            </Button>
          </View>
        ) : (
          <View className='card order-confirm__pay-box'>
            <Text className='text-title'>订单已创建（{createdOrder.order_no}）</Text>
            {PAY_MOCK_ENABLED ? (
              <>
                <Text className='text-secondary'>当前为模拟支付；正式环境将拉起微信支付</Text>
                <Button className='btn btn--accent' onClick={handleMockPay}>
                  模拟支付 ¥{formatYuan(createdOrder.total)}
                </Button>
              </>
            ) : (
              <>
                <Text className='text-secondary'>点击下方按钮拉起微信支付</Text>
                <Button
                  className={`btn btn--accent ${paying ? 'btn--disabled' : ''}`}
                  disabled={paying}
                  onClick={handleWechatPay}
                >
                  微信支付 ¥{formatYuan(createdOrder.total)}
                </Button>
              </>
            )}
          </View>
        )}
      </View>
    </ThemeRoot>
  )
}
