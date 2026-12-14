// 卡片激活页：输入卡背编号激活绑定；「碰一碰激活」为占位（小程序无 NFC 读卡能力，架构 4.1）
import { View, Text, Button, Input } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getCardByNo, activateCard } from '@/api/card'
import { PhysicalCard } from '@/api/types'
import ThemeRoot from '@/components/ThemeRoot'
import { requireAuth } from '@/utils/auth'
import './index.scss'

export default function CardActivatePage() {
  const [cardNo, setCardNo] = useState('')
  const [card, setCard] = useState<PhysicalCard | null>(null)
  const [activating, setActivating] = useState(false)

  // 从「我的卡片」带参进入时预填卡背编号
  useDidShow(() => {
    if (!requireAuth()) return
    const params = Taro.getCurrentInstance().router?.params || {}
    if (params.cardNo) setCardNo(params.cardNo)
  })

  /** 按卡背编号查询卡片 */
  const handleLookup = async () => {
    if (!cardNo.trim()) {
      Taro.showToast({ title: '请输入卡背编号', icon: 'none' })
      return
    }
    try {
      setCard(await getCardByNo(cardNo.trim()))
    } catch {
      setCard(null)
    }
  }

  /** 激活绑定到我的名片 */
  const handleActivate = async () => {
    if (!card) return
    setActivating(true)
    try {
      const updated = await activateCard(card.card_id)
      setCard(updated)
      Taro.showModal({
        title: '激活成功',
        content: '卡片已绑定你的名片，碰一碰即可访问',
        showCancel: false,
        success: () => Taro.navigateBack(),
      })
    } catch {
      // toast 已在 request 层处理
    } finally {
      setActivating(false)
    }
  }

  // TODO(碰一碰激活)：需 NFC 读取能力（微信暂不开放小程序 NFC 读卡），
  // 正式方案为碰卡打开落地页 H5/URL Link 引导回小程序确认绑定
  const handleNfcActivate = () => {
    if (process.env.TARO_ENV === 'h5') {
      Taro.showToast({ title: '碰一碰激活请在微信小程序中使用', icon: 'none' })
      return
    }
    Taro.showToast({ title: '碰一碰激活：请用手机碰卡片后按提示操作（占位）', icon: 'none' })
  }

  return (
    <ThemeRoot>
      <View className='activate-page'>
        {/* ADR-008：出厂透卡已自动绑定名片，本页仅用于绑定早期空白卡 */}
        <View className='card'>
          <Text className='text-secondary activate-page__notice'>
            出厂的碰头卡已自动绑定名片，无需手动激活；此入口用于绑定早期空白卡。
          </Text>
        </View>

        <View className='card'>
          <Text className='text-title'>输入卡背编号</Text>
          <View className='form-item activate-page__field'>
            <Input
              className='form-item__input'
              placeholder='如 TOU-2026-000123'
              value={cardNo}
              onInput={(e) => setCardNo(e.detail.value)}
            />
          </View>
          <Button className='btn btn--ghost' onClick={handleLookup}>
            查询卡片
          </Button>
        </View>

        {card && (
          <View className='card'>
            <Text className='text-title'>确认卡片</Text>
            <View className='row--between activate-page__row'>
              <Text className='text-secondary'>卡背编号</Text>
              <Text>{card.card_no}</Text>
            </View>
            <View className='row--between activate-page__row'>
              <Text className='text-secondary'>token 尾号</Text>
              <Text>…{card.public_token.slice(-6)}</Text>
            </View>
            <View className='row--between activate-page__row'>
              <Text className='text-secondary'>状态</Text>
              <Text>{card.activation_status === 'inactive' ? '未绑定' : '使用中'}</Text>
            </View>
            {card.activation_status === 'inactive' ? (
              <Button
                className={`btn btn--primary activate-page__submit ${activating ? 'btn--disabled' : ''}`}
                disabled={activating}
                onClick={handleActivate}
              >
                {activating ? '绑定中…' : '绑定我的名片'}
              </Button>
            ) : (
              <Text className='text-secondary activate-page__bound'>
                该卡已绑定：{card.bound_profile_name}
              </Text>
            )}
          </View>
        )}

        <View className='card activate-page__nfc'>
          <Text className='text-title'>碰一碰激活</Text>
          <Text className='text-secondary activate-page__nfc-tip'>
            用手机碰卡片 NFC 区域，按提示确认绑定（占位入口）
          </Text>
          <Button className='btn btn--accent' onClick={handleNfcActivate}>
            碰一碰激活
          </Button>
        </View>
      </View>
    </ThemeRoot>
  )
}
