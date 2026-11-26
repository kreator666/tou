// 我的 tab：用户信息 + 主题切换 + 功能入口（我的卡片/卡片激活/设置）
import { View, Text } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getMyInfo } from '@/api/user'
import { User } from '@/api/types'
import ThemeRoot from '@/components/ThemeRoot'
import { applyTheme, useTheme } from '@/themes'
import { themes } from '@/themes/tokens'
import { requireAuth } from '@/utils/auth'
import './index.scss'

export default function MinePage() {
  const [user, setUser] = useState<User | null>(null)
  const { themeId } = useTheme()

  useDidShow(async () => {
    if (!requireAuth()) return
    setUser(await getMyInfo())
  })

  /** 切换主题：本地注入 + 持久化 + 同步服务端 */
  const switchTheme = async (id: string) => {
    await applyTheme(id)
    Taro.showToast({ title: '主题已切换', icon: 'success' })
  }

  const entries = [
    { label: '我的卡片', url: '/pages/cards/index' },
    // ADR-008：出厂卡自动绑定名片，激活页降级为绑定早期空白卡的兼容入口
    { label: '绑定卡片（可选）', url: '/pages/card-activate/index' },
    { label: '设置', url: '/pages/settings/index' },
  ]

  return (
    <ThemeRoot>
      <View className='mine-page'>
        {/* 用户信息 */}
        <View className='card mine-page__user'>
          <View className='mine-page__avatar'>
            <Text className='mine-page__avatar-text'>{user?.nickname?.slice(0, 1) || '透'}</Text>
          </View>
          <View>
            <Text className='mine-page__nickname'>{user?.nickname || '透卡用户'}</Text>
            <Text className='text-secondary mine-page__phone'>{user?.phone || ''}</Text>
          </View>
        </View>

        {/* 主题切换（ADR/PRD 主题体系：business / minimal-tech） */}
        <View className='card'>
          <Text className='text-title'>名片主题</Text>
          <View className='mine-page__themes'>
            {themes.map((t) => (
              <View
                key={t.id}
                className={`mine-page__theme ${themeId === t.id ? 'mine-page__theme--active' : ''}`}
                onClick={() => switchTheme(t.id)}
              >
                <View className='mine-page__theme-colors'>
                  <View
                    className='mine-page__theme-dot'
                    style={{ background: t.vars['--color-primary'] }}
                  />
                  <View
                    className='mine-page__theme-dot'
                    style={{ background: t.vars['--color-accent'] }}
                  />
                </View>
                <Text className='mine-page__theme-name'>{t.name}</Text>
                {themeId === t.id && <Text className='mine-page__theme-check'>使用中</Text>}
              </View>
            ))}
          </View>
        </View>

        {/* 功能入口 */}
        <View className='card mine-page__entries'>
          {entries.map((e) => (
            <View
              key={e.url}
              className='row--between mine-page__entry'
              onClick={() => Taro.navigateTo({ url: e.url })}
            >
              <Text>{e.label}</Text>
              <Text className='mine-page__entry-arrow'>›</Text>
            </View>
          ))}
        </View>
      </View>
    </ThemeRoot>
  )
}
