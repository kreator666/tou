// 我的 tab：用户信息 + 我的订单/信息资产/卡片入口 + 四主题与外观切换 + 设置
import { View, Text } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getMyInfo } from '@/api/user'
import { User } from '@/api/types'
import MemberBadge from '@/components/MemberBadge'
import PtIcon, { IconName } from '@/components/PtIcon'
import ThemeRoot from '@/components/ThemeRoot'
import { syncTabBarSelected } from '@/custom-tab-bar/tabs'
import { AppearanceMode, useTheme } from '@/themes'
import { themes } from '@/themes/tokens'
import { requireAuth } from '@/utils/auth'
import './index.scss'

const APPEARANCE_OPTIONS: { value: AppearanceMode; label: string }[] = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
]

export default function MinePage() {
  const [user, setUser] = useState<User | null>(null)
  const { themeId, appearance, theme, setTheme, setAppearance } = useTheme()

  useDidShow(async () => {
    syncTabBarSelected(3)
    if (!requireAuth()) return
    setUser(await getMyInfo())
  })

  const switchTheme = async (id: string) => {
    await setTheme(id)
    Taro.showToast({ title: '主题已切换', icon: 'success' })
  }

  const switchAppearance = async (mode: AppearanceMode) => {
    await setAppearance(mode)
  }

  const entries: { label: string; desc?: string; url: string; icon: IconName }[] = [
    { label: '我的订单', desc: '查看制卡进度与物流', url: '/pages/orders/index', icon: 'workshop-print' },
    { label: '我的信息资产', desc: '维护姓名、职位与联系方式', url: '/pages/profile-edit/index', icon: 'field-role' },
    { label: '我的卡片', url: '/pages/cards/index', icon: 'card-portfolio' },
    { label: '绑定卡片（可选）', url: '/pages/card-activate/index', icon: 'contact-collect' },
    { label: '设置', url: '/pages/settings/index', icon: 'more' },
  ]

  return (
    <ThemeRoot tabIndex={3}>
      <View className='mine-page pt-tab-page'>
        <View className='mine-page__user pt-glass'>
          <View className='mine-page__avatar'>
            <Text className='mine-page__avatar-text'>{user?.nickname?.slice(0, 1) || '碰'}</Text>
          </View>
          <View className='mine-page__user-meta'>
            <Text className='mine-page__nickname'>{user?.nickname || '碰头用户'}</Text>
            <Text className='text-secondary mine-page__phone'>{user?.phone || ''}</Text>
          </View>
          <View className='mine-page__member-tag' onClick={() => Taro.navigateTo({ url: '/pages/membership/index' })}>
            <PtIcon name='workshop-membership' size={28} color={theme.vars['--gold']} />
            <Text>{user?.is_member ? (user.member_type === 'forever' ? '终生会员' : '碰头会员') : '开通会员'}</Text>
          </View>
        </View>

        <View className='mine-page__member-card' onClick={() => Taro.navigateTo({ url: '/pages/membership/index' })}>
          <MemberBadge
            variant={theme.id === 'member-night' || theme.id === 'glass-night' ? 'black-gold' : 'platinum'}
            size={84}
          />
          <View className='mine-page__member-info'>
            <Text className='mine-page__member-title'>
              {user?.is_member ? '碰头会员 · 已开通' : '开通碰头会员 · B2 融合折冠'}
            </Text>
            <Text className='mine-page__member-desc'>代表作展示、视频展示与会员专属模板</Text>
          </View>
          <Text className='mine-page__member-link'>{user?.is_member ? '查看权益' : '去开通 ›'}</Text>
        </View>

        <View className='mine-page__entries pt-glass'>
          {entries.map((e) => (
            <View
              key={e.url + e.label}
              className='row--between mine-page__entry'
              onClick={() => Taro.navigateTo({ url: e.url })}
            >
              <View className='row mine-page__entry-left'>
                <PtIcon name={e.icon} size={38} color={theme.vars['--supporting']} />
                <View>
                  <Text className='mine-page__entry-label'>{e.label}</Text>
                  {e.desc && <Text className='mine-page__entry-desc'>{e.desc}</Text>}
                </View>
              </View>
              <PtIcon name='next' size={28} color={theme.vars['--secondary']} />
            </View>
          ))}
        </View>

        <View className='mine-page__panel pt-glass'>
          <Text className='text-title'>外观模式</Text>
          <View className='mine-page__appearance'>
            {APPEARANCE_OPTIONS.map((opt) => (
              <View
                key={opt.value}
                className={`mine-page__appearance-item ${appearance === opt.value ? 'mine-page__appearance-item--active' : ''}`}
                onClick={() => switchAppearance(opt.value)}
              >
                {opt.label}
              </View>
            ))}
          </View>

          <Text className='text-title mine-page__theme-title'>界面主题</Text>
          <View className='mine-page__themes'>
            {themes.map((t) => {
              const active = themeId === t.id
              return (
                <View
                  key={t.id}
                  className={`mine-page__theme ${active ? 'mine-page__theme--active' : ''}`}
                  style={{ background: t.vars['--background'], borderColor: active ? t.vars['--active'] : t.vars['--border'] }}
                  onClick={() => switchTheme(t.id)}
                >
                  <View
                    className='mine-page__theme-preview'
                    style={{ background: t.vars['--surface'], borderColor: t.vars['--border'] }}
                  >
                    <View className='mine-page__theme-dot' style={{ background: t.vars['--cta'] }} />
                    <View className='mine-page__theme-dot' style={{ background: t.vars['--ambient'] }} />
                  </View>
                  <View className='mine-page__theme-info'>
                    <Text className='mine-page__theme-name' style={{ color: t.vars['--text'] }}>
                      {t.name}
                    </Text>
                    {t.member && <Text className='mine-page__theme-member'>会员</Text>}
                    {active && <PtIcon name='confirm' size={26} color={t.vars['--active']} />}
                  </View>
                </View>
              )
            })}
          </View>
        </View>
      </View>
    </ThemeRoot>
  )
}
