import { View, Text, Button } from '@tarojs/components'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { useMemo, useState } from 'react'
import { activateProfile, deleteProfile, getProfiles } from '@/api/profile'
import { getIdentityAssets } from '@/api/user'
import { IdentityAssets, Profile } from '@/api/types'
import PtIcon from '@/components/PtIcon'
import ThemeRoot from '@/components/ThemeRoot'
import V7CardFace from '@/components/V7CardFace'
import { useTheme } from '@/themes'
import {
  CARD_FIELD_LABELS,
  ensureLayoutItems,
  LAYOUT_PRESETS,
  profileToFields,
  V7_THEME_OPTIONS,
} from '@/utils/cardLayout'
import { requireAuth } from '@/utils/auth'
import './index.scss'

const DETAIL_FIELD_ORDER = [
  'name',
  'role',
  'org',
  'bio',
  'phone',
  'wechat',
  'email',
  'douyin',
  'red',
  'website',
]

export default function CardDetailPage() {
  const router = useRouter()
  const profileId = router.params?.id
  const { theme } = useTheme()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [assets, setAssets] = useState<IdentityAssets | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)

  useDidShow(async () => {
    if (!requireAuth()) return
    try {
      const [list, a] = await Promise.all([getProfiles(), getIdentityAssets()])
      setAssets(a)
      const found = list.find((p) => String(p.profile_id) === String(profileId)) || null
      setProfile(found)
      if (!found) Taro.showToast({ title: '名片不存在或已删除', icon: 'none' })
    } finally {
      setLoaded(true)
    }
  })

  const orientation = profile?.orientation || 'portrait'
  const items = useMemo(
    () => (profile ? ensureLayoutItems(profile.layout_preset, profile.layout_items, orientation) : []),
    [profile, orientation]
  )
  const fields = useMemo(() => profileToFields(profile, assets), [profile, assets])
  const presetLabel = LAYOUT_PRESETS.find((p) => p.key === profile?.layout_preset)?.label || '大字主导式'
  const themeName = V7_THEME_OPTIONS.find((t) => t.key === profile?.theme_key)?.name || '流体渐变'

  const handleActivate = async () => {
    if (!profile || busy) return
    setBusy(true)
    try {
      await activateProfile(profile.profile_id)
      Taro.showToast({ title: '已设为当前名片', icon: 'success' })
      setTimeout(() => Taro.switchTab({ url: '/pages/profile/index' }), 450)
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = () => {
    if (!profile || busy) return
    Taro.showModal({
      title: '删除名片',
      content: `删除后不可恢复，确定删除「${profile.display_name || '未命名名片'}」吗？`,
      confirmText: '确认删除',
      confirmColor: '#DC2626',
      success: async (res) => {
        if (!res.confirm) return
        setBusy(true)
        try {
          await deleteProfile(profile.profile_id)
          Taro.showToast({ title: '已删除', icon: 'success' })
          setTimeout(() => {
            Taro.navigateBack({
              fail: () => Taro.switchTab({ url: '/pages/holder/index' }),
            })
          }, 400)
        } finally {
          setBusy(false)
        }
      },
    })
  }

  return (
    <ThemeRoot>
      <View className='card-detail'>
        {loaded && !profile && (
          <View className='card card-detail__empty'>
            <Text className='text-secondary'>未找到该名片</Text>
            <Button className='btn btn--primary' onClick={() => Taro.switchTab({ url: '/pages/holder/index' })}>
              返回名片夹
            </Button>
          </View>
        )}

        {profile && (
          <>
            <View className='card-detail__status-row'>
              <View className='card-detail__tags'>
                {profile.is_active && <Text className='card-detail__tag card-detail__tag--active'>当前使用</Text>}
                <Text className='card-detail__tag'>{orientation === 'portrait' ? '竖版 4:5' : '横版 85:54'}</Text>
                <Text className='card-detail__tag'>{profile.layout_mode === 'grid' ? '网格排版' : '自由排版'}</Text>
              </View>
              <Text className='card-detail__theme'>{themeName}</Text>
            </View>

            <View className='card-detail__stage'>
              <V7CardFace
                items={items}
                fields={fields}
                mode={profile.layout_mode || 'free'}
                orientation={orientation}
                themeKey={profile.theme_key || 'flow'}
                surfaceConfig={profile.surface_config}
                avatarUrl={profile.avatar}
                avatarConfig={profile.avatar_config}
                showPrefixes={profile.show_prefixes}
              />
            </View>

            <View className='card-detail__actions'>
              <Button
                className='card-detail__action'
                onClick={() => Taro.navigateTo({ url: `/pages/card-editor/index?id=${profile.profile_id}` })}
              >
                <PtIcon name='edit' size={32} color={theme.vars['--cta']} />
                <Text>编辑</Text>
              </Button>
              <Button
                className='card-detail__action'
                onClick={() => Taro.navigateTo({ url: `/pages/profile-share/index?id=${profile.profile_id}` })}
              >
                <PtIcon name='card-share' size={32} color={theme.vars['--cta']} />
                <Text>分享</Text>
              </Button>
              <Button
                className='card-detail__action card-detail__action--primary'
                disabled={busy || profile.is_active}
                onClick={handleActivate}
              >
                <PtIcon name='confirm' size={32} color='#FFFFFF' />
                <Text>{profile.is_active ? '已是当前名片' : '设为当前名片'}</Text>
              </Button>
            </View>

            <View className='card-detail__panel pt-glass'>
              <Text className='card-detail__panel-title'>名片字段</Text>
              <View className='card-detail__meta-row'>
                <Text className='card-detail__meta-label'>排版母版</Text>
                <Text className='card-detail__meta-value'>{presetLabel}</Text>
              </View>
              {DETAIL_FIELD_ORDER.map((key) => (
                <View className='card-detail__meta-row' key={key}>
                  <Text className='card-detail__meta-label'>{CARD_FIELD_LABELS[key]}</Text>
                  <Text className={`card-detail__meta-value ${!fields[key] ? 'card-detail__meta-value--empty' : ''}`}>
                    {fields[key] || '未填写'}
                  </Text>
                </View>
              ))}
            </View>

            <Button className='card-detail__delete' disabled={busy} onClick={handleDelete}>
              删除名片
            </Button>
          </>
        )}
      </View>
    </ThemeRoot>
  )
}
