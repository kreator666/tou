// 我的卡片：列表（token 尾号 / 状态 / 绑定名片）+ 挂失（二次确认）+ 激活入口
import { View, Text, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getMyCards, disableCard } from '@/api/card'
import { PhysicalCard } from '@/api/types'
import StatusTag from '@/components/StatusTag'
import ThemeRoot from '@/components/ThemeRoot'
import { requireAuth } from '@/utils/auth'
import { CARD_STATUS_CLASS, CARD_STATUS_TEXT } from '@/utils/format'
import './index.scss'

export default function CardsPage() {
  const [cards, setCards] = useState<PhysicalCard[]>([])

  const load = async () => setCards(await getMyCards())

  useDidShow(() => {
    if (!requireAuth()) return
    load()
  })

  /** 挂失：二次确认（挂失后 token 停用，落地页变受限页，架构 4.1） */
  const handleDisable = (card: PhysicalCard) => {
    Taro.showModal({
      title: '确认挂失',
      content: `挂失后卡片 ${card.card_no} 将立即失效，补卡需重新下单。确定挂失吗？`,
      confirmText: '确认挂失',
      confirmColor: '#DC2626',
      success: async (res) => {
        if (!res.confirm) return
        await disableCard(card.card_id)
        Taro.showToast({ title: '已挂失', icon: 'success' })
        load()
      },
    })
  }

  const goActivate = (card?: PhysicalCard) => {
    const query = card ? `?cardNo=${card.card_no}` : ''
    Taro.navigateTo({ url: `/pages/card-activate/index${query}` })
  }

  return (
    <ThemeRoot>
      <View className='cards-page'>
        {cards.length === 0 && (
          <View className='card cards-page__empty'>
            <Text className='text-title'>暂无实体卡</Text>
            <Text className='text-secondary'>定制碰头卡后即可拥有实体名片</Text>
            <Button className='btn btn--primary' onClick={() => Taro.switchTab({ url: '/pages/workshop/index' })}>
              去名片工坊
            </Button>
          </View>
        )}

        {cards.map((card) => (
          <View key={card.card_id} className='card cards-page__item'>
            <View className='row--between'>
              <Text className='cards-page__no'>{card.card_no}</Text>
              <StatusTag
                text={CARD_STATUS_TEXT[card.activation_status]}
                cls={CARD_STATUS_CLASS[card.activation_status]}
              />
            </View>
            <View className='cards-page__meta'>
              <Text className='text-secondary'>token 尾号：…{card.public_token.slice(-6)}</Text>
              <Text className='text-secondary'>批次：{card.batch_no}</Text>
              <Text className='text-secondary'>
                绑定名片：{card.bound_profile_name || '未绑定'}
              </Text>
            </View>
            <View className='cards-page__actions'>
              {card.activation_status === 'inactive' && (
                <Button className='btn btn--ghost cards-page__btn' onClick={() => goActivate(card)}>
                  绑定名片
                </Button>
              )}
              {card.activation_status === 'active' && (
                <Button className='btn btn--danger cards-page__btn' onClick={() => handleDisable(card)}>
                  挂失
                </Button>
              )}
            </View>
          </View>
        ))}

        <View className='cards-page__footer'>
          <Button className='btn btn--ghost' onClick={() => goActivate()}>
            绑定早期空白卡（可选）
          </Button>
        </View>
      </View>
    </ThemeRoot>
  )
}
