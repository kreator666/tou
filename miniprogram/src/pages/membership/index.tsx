import { Button, ScrollView, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useState } from 'react'
import MemberBadge from '@/components/MemberBadge'
import PtIcon from '@/components/PtIcon'
import ThemeRoot from '@/components/ThemeRoot'
import { useTheme } from '@/themes'

const BENEFITS = [
  { title: '代表作展示', desc: '在名片背面展示作品与案例。' },
  { title: '视频展示', desc: '用视频介绍自己或团队。' },
  { title: '会员专属模板', desc: '为不同身份和使用场合切换名片风格。' },
]

export default function MembershipPage() {
  const [isDark, setIsDark] = useState(false)
  const [playKey, setPlayKey] = useState(0)
  const [openSheet, setOpenSheet] = useState(false)
  const { theme, themeId, setTheme } = useTheme()

  const previewTheme = async (target: 'member-day' | 'member-night') => {
    await setTheme(target)
    Taro.showToast({ title: `已切换${target === 'member-day' ? '白金' : '黑金'}会员主题`, icon: 'none' })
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

            <Button className='member-cta' onClick={() => setOpenSheet(true)}>
              查看开通选项
            </Button>
            <Text className='member-phone__note'>价格和权益以开通页显示为准</Text>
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
        <View className='membership__mask' onClick={() => setOpenSheet(false)}>
          <View className='membership__sheet' onClick={(e) => e.stopPropagation()}>
            <View className='membership__sheet-badge'>
              <MemberBadge
                variant={isDark ? 'black-gold' : 'platinum'}
                size={108}
                playKey={playKey}
              />
            </View>
            <Text className='membership__sheet-title'>会员开通即将上线</Text>
            <Text className='membership__sheet-desc'>
              当前为 UI 预览版本，本期暂不接入真实订阅、支付与权益计费。你可以切换白金／黑金卡片样式，或预览 member-day / member-night 会员主题。
            </Text>
            <View className='membership__sheet-btns'>
              <Button className='pt-btn-primary' onClick={() => previewTheme('member-day')}>
                预览白金会员主题
              </Button>
              <Button
                className='btn btn--ghost membership__sheet-dark-btn'
                onClick={() => previewTheme('member-night')}
              >
                预览黑金会员主题
              </Button>
              <Button className='membership__sheet-cancel' onClick={() => setOpenSheet(false)}>
                返回会员预览
              </Button>
            </View>
          </View>
        </View>
      )}
    </ThemeRoot>
  )
}
