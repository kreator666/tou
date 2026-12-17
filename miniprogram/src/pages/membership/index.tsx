import { Button, ScrollView, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useCallback, useEffect, useRef, useState } from 'react'
import { prepareVirtualPay, queryVirtualPay } from '@/api/pay'
import { getSkus } from '@/api/product'
import { BizError, getToken } from '@/api/request'
import type { ProductSku, User, VirtualPayQueryResult } from '@/api/types'
import { getMyInfo } from '@/api/user'
import MemberBadge from '@/components/MemberBadge'
import PtIcon from '@/components/PtIcon'
import ThemeRoot from '@/components/ThemeRoot'
import { useTheme } from '@/themes'
import { requireAuth } from '@/utils/auth'
import { formatTime, formatYuan } from '@/utils/format'
import { IS_WECHAT_MINIPROGRAM } from '@/utils/wechatAuth'
import {
  canUseVirtualPayment,
  requestVirtualPayment,
  VirtualPayError,
} from '@/utils/virtualPay'
import './index.scss'

const BENEFITS = [
  { title: '代表作展示', desc: '在名片背面展示作品与案例。' },
  { title: '视频展示', desc: '用视频介绍自己或团队。' },
  { title: '会员专属模板', desc: '为不同身份和使用场合切换名片风格。' },
]

const MEMBER_ORDER_KEY = 'tou_member_order_no'

type PayStage = 'idle' | 'preparing' | 'paying' | 'confirming' | 'querying'

function readStoredOrderNo(): string {
  try {
    return Taro.getStorageSync(MEMBER_ORDER_KEY) || ''
  } catch {
    return ''
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 支付成功后确认到账：首次查询未支付时，每隔 1s 重试，最多重试 retries 次 */
async function queryPaidWithRetry(
  outTradeNo: string,
  retries = 2
): Promise<VirtualPayQueryResult | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(1000)
    try {
      const res = await queryVirtualPay(outTradeNo)
      if (res.paid) return res
    } catch {
      // 网络抖动或订单同步延迟时继续重试，仍由手动补单兜底
    }
  }
  return null
}

export default function MembershipPage() {
  const [isDark, setIsDark] = useState(false)
  const [playKey, setPlayKey] = useState(0)
  const [openSheet, setOpenSheet] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [skus, setSkus] = useState<ProductSku[]>([])
  const [skusLoading, setSkusLoading] = useState(false)
  const [skusError, setSkusError] = useState(false)
  const [selectedSkuId, setSelectedSkuId] = useState('')
  const [payStage, setPayStage] = useState<PayStage>('idle')
  const [pendingOrderNo, setPendingOrderNo] = useState('')
  const [lastOrderNo, setLastOrderNo] = useState(readStoredOrderNo)
  const { theme, themeId, setTheme } = useTheme()
  const mountedRef = useRef(true)
  const payingRef = useRef(false)

  const isForeverMember = user?.member_type === 'forever' && !!user?.is_member
  const selectedSku = skus.find((s) => s.sku_id === selectedSkuId) || skus[0] || null
  const paying = payStage !== 'idle'
  const payButtonText =
    payStage === 'preparing'
      ? '正在下单…'
      : payStage === 'paying'
        ? '正在支付…'
        : payStage === 'confirming'
          ? '确认到账中…'
          : payStage === 'querying'
            ? '正在查询到账…'
            : selectedSku
              ? `立即开通 ¥${formatYuan(selectedSku.unit_price)}`
              : '立即开通'

  const refreshUser = useCallback(async () => {
    if (!getToken()) {
      if (mountedRef.current) setUser(null)
      return
    }
    try {
      const me = await getMyInfo()
      if (mountedRef.current) setUser(me)
    } catch {
      // toast 已在 request 层处理
    }
  }, [])

  const loadSkus = useCallback(async () => {
    setSkusLoading(true)
    setSkusError(false)
    try {
      const list = await getSkus('membership')
      const enabled = (Array.isArray(list) ? list : [])
        .filter((s) => s.status === 'ENABLED')
        .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
      if (!mountedRef.current) return
      setSkus(enabled)
      setSelectedSkuId((prev) =>
        enabled.some((s) => s.sku_id === prev) ? prev : enabled[0]?.sku_id || ''
      )
    } catch {
      if (mountedRef.current) setSkusError(true)
    } finally {
      if (mountedRef.current) setSkusLoading(false)
    }
  }, [])

  useDidShow(() => {
    refreshUser()
  })

  useEffect(() => {
    mountedRef.current = true
    loadSkus()
    return () => {
      mountedRef.current = false
    }
  }, [loadSkus])

  const previewTheme = async (target: 'member-day' | 'member-night') => {
    await setTheme(target)
    Taro.showToast({
      title: `已切换${target === 'member-day' ? '白金' : '黑金'}会员主题`,
      icon: 'none',
    })
  }

  const openPurchaseSheet = () => {
    setOpenSheet(true)
    if (skus.length === 0 && !skusLoading) loadSkus()
  }

  const closeSheet = () => {
    if (!paying) setOpenSheet(false)
  }

  const handlePaid = async (outTradeNo: string) => {
    try {
      Taro.setStorageSync(MEMBER_ORDER_KEY, outTradeNo)
    } catch {
      // 存储失败不影响本次开通状态刷新
    }
    if (!mountedRef.current) return
    setLastOrderNo(outTradeNo)
    setPendingOrderNo('')
    setIsDark(false)
    setPlayKey((k) => k + 1)
    Taro.showToast({ title: '开通成功！', icon: 'success' })
    await Promise.all([setTheme('member-day'), refreshUser()])
  }

  const handleBuy = async () => {
    if (payingRef.current || isForeverMember) return
    if (!requireAuth()) return
    if (!IS_WECHAT_MINIPROGRAM) {
      Taro.showToast({ title: '请在微信小程序中开通会员', icon: 'none' })
      return
    }
    if (!canUseVirtualPayment()) {
      Taro.showToast({ title: '当前微信版本不支持虚拟支付，请升级微信后重试', icon: 'none' })
      return
    }
    if (!selectedSku) {
      Taro.showToast({ title: '会员商品加载中，请稍后重试', icon: 'none' })
      return
    }

    payingRef.current = true
    setPendingOrderNo('')
    setPayStage('preparing')
    try {
      const loginRes = await Taro.login()
      if (!loginRes.code) {
        throw new Error('微信登录失败，请重试')
      }
      const prepare = await prepareVirtualPay(selectedSku.sku_id, loginRes.code)
      if (!mountedRef.current) return
      setPendingOrderNo(prepare.out_trade_no)

      setPayStage('paying')
      await requestVirtualPayment(prepare)
      if (!mountedRef.current) return

      setPayStage('confirming')
      const result = await queryPaidWithRetry(prepare.out_trade_no, 2)
      if (!mountedRef.current) return
      if (result?.paid) {
        await handlePaid(result.out_trade_no)
      } else {
        Taro.showToast({ title: '暂未确认到账，请点击查询到账', icon: 'none' })
      }
    } catch (e) {
      if (!mountedRef.current) return
      if (e instanceof VirtualPayError) {
        console.error(
          '[virtualPay] 支付失败',
          `kind=${e.kind} errCode=${e.errCode ?? 'n/a'}`,
          e.message,
          e.raw
        )
        Taro.showToast({ title: e.message, icon: 'none', duration: 3000 })
        if (e.kind !== 'network' && e.kind !== 'unknown') {
          setPendingOrderNo('')
        }
      } else {
        setPendingOrderNo('')
        const message =
          e instanceof BizError
            ? e.message
            : e instanceof Error && e.message
              ? e.message
              : '下单失败，请稍后重试'
        Taro.showToast({ title: message, icon: 'none' })
      }
    } finally {
      payingRef.current = false
      if (mountedRef.current) setPayStage('idle')
    }
  }

  const handleManualQuery = async () => {
    if (!pendingOrderNo || payingRef.current) return
    payingRef.current = true
    setPayStage('querying')
    try {
      const res = await queryVirtualPay(pendingOrderNo)
      if (!mountedRef.current) return
      if (res.paid) {
        await handlePaid(res.out_trade_no)
      } else {
        Taro.showToast({ title: '暂未查询到到账，请稍后再试', icon: 'none' })
      }
    } catch (e) {
      if (!mountedRef.current) return
      Taro.showToast({
        title: e instanceof BizError && e.message ? e.message : '查询失败，请检查网络后重试',
        icon: 'none',
      })
    } finally {
      payingRef.current = false
      if (mountedRef.current) setPayStage('idle')
    }
  }

  return (
    <ThemeRoot>
      <View className='membership'>
        <View className='membership__switch pt-glass'>
          <View
            className={`membership__switch-item ${!isDark ? 'membership__switch-item--active' : ''}`}
            onClick={() => { setIsDark(false); setPlayKey((k) => k + 1) }}
          >
            浅色款 · 白金
          </View>
          <View
            className={`membership__switch-item ${isDark ? 'membership__switch-item--active' : ''}`}
            onClick={() => { setIsDark(true); setPlayKey((k) => k + 1) }}
          >
            深色款 · 黑金
          </View>
        </View>

        <ScrollView scrollY className='membership__scroll'>
          <View className={`member-phone ${isDark ? 'member-phone--dark' : ''}`}>
            <View className='member-phone__header'>
              <Text className='member-phone__brand'>碰头会员</Text>
              <Text className='member-phone__edition'>{isDark ? '深色款' : '浅色款'}</Text>
            </View>

            <View className='member-hero'>
              <View className='member-hero__badge'>
                <MemberBadge
                  variant={isDark ? 'black-gold' : 'platinum'}
                  size={124}
                  playKey={playKey}
                />
              </View>
              {isForeverMember && (
                <View className='member-hero__status'>
                  <Text className='member-hero__status-title'>已是终生会员 · 终身有效</Text>
                  <Text className='member-hero__status-time'>
                    {user?.member_since
                      ? `开通时间：${formatTime(user.member_since)}`
                      : 'B2 融合折冠会员身份已点亮'}
                  </Text>
                </View>
              )}
              <Text className='member-hero__title'>把你的名片，{'\n'}做成自己的作品。</Text>
              <Text className='member-hero__subtitle'>
                用代表作、视频和会员模板，让新认识的人更快了解你。
              </Text>
            </View>

            <Text className='member-phone__section-title'>会员权益</Text>
            <View className='member-benefits'>
              {BENEFITS.map((b) => (
                <View key={b.title} className='member-benefits__item'>
                  <Text className='member-benefits__title'>{b.title}</Text>
                  <Text className='member-benefits__desc'>{b.desc}</Text>
                </View>
              ))}
            </View>

            {isForeverMember ? (
              <>
                <Button
                  className='member-cta'
                  onClick={() => previewTheme(isDark ? 'member-night' : 'member-day')}
                >
                  预览会员主题
                </Button>
                <View className='member-phone__options-link' onClick={openPurchaseSheet}>
                  <Text>查看开通选项</Text>
                </View>
                <Text className='member-phone__note'>已解锁全部会员权益，感谢你的支持</Text>
              </>
            ) : (
              <>
                <Button className='member-cta' onClick={openPurchaseSheet}>
                  查看开通选项
                </Button>
                <Text className='member-phone__note'>价格和权益以开通页显示为准</Text>
              </>
            )}
          </View>

          <View className='membership__actions pt-glass'>
            <View className='membership__action-row'>
              <View className='membership__action' onClick={() => setPlayKey((k) => k + 1)}>
                <PtIcon name='workshop-membership' size={32} color='var(--cta)' />
                <Text>重播折冠动效</Text>
              </View>
              <View
                className='membership__action'
                onClick={() => previewTheme(isDark ? 'member-night' : 'member-day')}
              >
                <PtIcon name='switch-horizontal' size={32} color='var(--cta)' />
                <Text>预览会员主题</Text>
              </View>
            </View>
            {theme.member && (
              <View className='membership__restore' onClick={() => setTheme('glass-day')}>
                <Text>当前正在预览会员主题（{theme.name}），点击还原为清透白昼</Text>
              </View>
            )}
            <Text className='membership__current-theme'>界面主题：{theme.name}（{themeId}）</Text>
          </View>

          <View className='membership__rules pt-glass'>
            <Text className='membership__rules-title'>会员视觉规范 · B2 融合折冠</Text>
            <Text className='membership__rules-text'>
              玻璃层级：半透明底层、外轮廓渐变、内缩 1px 的反光线。浅色徽章采用暖白金底、细颗粒与深香槟折冠；深色徽章采用暖黑底与金色折冠。
            </Text>
            <Text className='membership__rules-text'>
              共用主操作：深蓝底 #254876，白色 15px 粗体，最小高度 48px，圆角 12px，全宽展示。
            </Text>
            <Text className='membership__rules-text'>
              身份标记：普通用户使用原始品牌标志，会员在头像、入口或专属模板附近使用 B2 标志与清晰文字标记。
            </Text>
          </View>
        </ScrollView>
      </View>

      {openSheet && (
        <View className='membership__mask' onClick={closeSheet}>
          <View className='membership__sheet' onClick={(e) => e.stopPropagation()}>
            <ScrollView scrollY className='membership__sheet-scroll'>
              <View className='membership__sheet-badge'>
                <MemberBadge
                  variant={isDark ? 'black-gold' : 'platinum'}
                  size={96}
                  playKey={playKey}
                />
              </View>

              {isForeverMember ? (
                <>
                  <Text className='membership__sheet-title'>已是终生会员 · 终身有效</Text>
                  <Text className='membership__sheet-desc'>
                    B2 融合折冠会员身份已点亮，无需重复扣费开通。
                  </Text>
                  <View className='membership__member-meta'>
                    {!!user?.member_since && (
                      <View className='membership__member-meta-row'>
                        <Text className='membership__member-meta-label'>开通时间</Text>
                        <Text className='membership__member-meta-value'>
                          {formatTime(user.member_since)}
                        </Text>
                      </View>
                    )}
                    <View className='membership__member-meta-row'>
                      <Text className='membership__member-meta-label'>会员状态</Text>
                      <Text className='membership__member-meta-value'>终身有效</Text>
                    </View>
                    <View className='membership__member-meta-row'>
                      <Text className='membership__member-meta-label'>订单号</Text>
                      <Text className='membership__member-meta-value'>{lastOrderNo || '—'}</Text>
                    </View>
                  </View>
                  <View className='membership__sheet-btns'>
                    <Button
                      className='pt-btn-primary'
                      onClick={() => previewTheme(isDark ? 'member-night' : 'member-day')}
                    >
                      预览会员主题
                    </Button>
                    <Button className='membership__sheet-cancel' onClick={closeSheet}>
                      关闭
                    </Button>
                  </View>
                </>
              ) : (
                <>
                  <Text className='membership__sheet-title'>开通碰头会员</Text>
                  <Text className='membership__sheet-desc'>
                    解锁代表作展示、视频展示与会员专属模板。
                  </Text>

                  {!IS_WECHAT_MINIPROGRAM && (
                    <View className='membership__sheet-tip'>
                      <Text>请在微信小程序中开通会员，当前可预览白金／黑金会员主题。</Text>
                    </View>
                  )}

                  <View className='membership__sku-list'>
                    {skusLoading && <Text className='membership__sku-hint'>商品加载中…</Text>}
                    {!skusLoading && skusError && (
                      <View className='membership__sku-hint'>
                        <Text>会员商品加载失败</Text>
                        <Text className='membership__sku-retry' onClick={loadSkus}>
                          点击重试
                        </Text>
                      </View>
                    )}
                    {!skusLoading && !skusError && skus.length === 0 && (
                      <Text className='membership__sku-hint'>暂无可购买的会员商品</Text>
                    )}
                    {skus.map((sku) => {
                      const active = selectedSku?.sku_id === sku.sku_id
                      return (
                        <View
                          key={sku.sku_id}
                          className={`membership__sku ${active ? 'membership__sku--active' : ''}`}
                          onClick={() => setSelectedSkuId(sku.sku_id)}
                        >
                          <View className='membership__sku-info'>
                            <Text className='membership__sku-name'>{sku.name}</Text>
                            {!!(sku.spec || sku.description) && (
                              <Text className='membership__sku-spec'>
                                {sku.spec || sku.description}
                              </Text>
                            )}
                          </View>
                          <View className='membership__sku-price-wrap'>
                            <Text className='membership__sku-price'>
                              ¥{formatYuan(sku.unit_price)}
                            </Text>
                            <Text className='membership__sku-unit'>/永久</Text>
                          </View>
                        </View>
                      )
                    })}
                  </View>

                  <View className='membership__sheet-btns'>
                    <Button
                      className={`pt-btn-primary ${paying || !selectedSku ? 'membership__pay-btn--disabled' : ''}`}
                      disabled={paying || !selectedSku}
                      loading={paying}
                      onClick={handleBuy}
                    >
                      {payButtonText}
                    </Button>
                    {!!pendingOrderNo && (
                      <Button
                        className='btn btn--ghost membership__sheet-secondary-btn'
                        disabled={paying}
                        onClick={handleManualQuery}
                      >
                        我已完成支付，点击查询到账
                      </Button>
                    )}
                    <Button
                      className='btn btn--ghost membership__sheet-secondary-btn'
                      disabled={paying}
                      onClick={() => previewTheme('member-day')}
                    >
                      预览白金会员主题
                    </Button>
                    <Button
                      className='btn btn--ghost membership__sheet-secondary-btn'
                      disabled={paying}
                      onClick={() => previewTheme('member-night')}
                    >
                      预览黑金会员主题
                    </Button>
                    <Button
                      className='membership__sheet-cancel'
                      disabled={paying}
                      onClick={closeSheet}
                    >
                      关闭
                    </Button>
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      )}
    </ThemeRoot>
  )
}
