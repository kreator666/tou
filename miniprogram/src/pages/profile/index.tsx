import { View, Text, Button, Image } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useEffect, useMemo, useRef, useState } from 'react'
import { getMyProfile, updateProfile } from '@/api/profile'
import { getIdentityAssets, getMyInfo } from '@/api/user'
import { uploadImage } from '@/api/media'
import { IdentityAssets, Profile, User } from '@/api/types'
import PtIcon, { IconName } from '@/components/PtIcon'
import ThemeRoot from '@/components/ThemeRoot'
import V7CardFace from '@/components/V7CardFace'
import { resolveMediaUrl } from '@/config'
import { syncTabBarSelected } from '@/custom-tab-bar/tabs'
import { useTheme } from '@/themes'
import { ensureLayoutItems, profileToFields, V7_THEME_OPTIONS } from '@/utils/cardLayout'
import { requireAuth } from '@/utils/auth'
import './index.scss'

const TRIPLE_TAP_WINDOW = 680
const FLIP_FOLD_MS = 160
const FLIP_ANIMATION_MS = 360

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [assets, setAssets] = useState<IdentityAssets | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const [flipping, setFlipping] = useState(false)
  const [staticPreview, setStaticPreview] = useState(false)
  const [switchingOrientation, setSwitchingOrientation] = useState(false)
  const [uploadingBack, setUploadingBack] = useState(false)
  const flipLockRef = useRef(false)
  const tapTimesRef = useRef<number[]>([])
  const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flipFoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { theme, setTheme } = useTheme()

  useDidShow(async () => {
    syncTabBarSelected(0)
    if (!requireAuth()) return
    try {
      const [p, a, u] = await Promise.all([
        getMyProfile(),
        getIdentityAssets(),
        getMyInfo().catch(() => null),
      ])
      setProfile(p)
      setAssets(a)
      setUser(u)
    } finally {
      setLoaded(true)
    }
  })

  useEffect(
    () => () => {
      if (flipTimerRef.current) clearTimeout(flipTimerRef.current)
      if (flipFoldTimerRef.current) clearTimeout(flipFoldTimerRef.current)
    },
    []
  )

  const orientation = profile?.orientation || 'portrait'
  const items = useMemo(
    () => (profile ? ensureLayoutItems(profile.layout_preset, profile.layout_items, orientation) : []),
    [profile, orientation]
  )
  const fields = useMemo(() => profileToFields(profile, assets), [profile, assets])
  const themeName =
    V7_THEME_OPTIONS.find((t) => t.key === (profile?.theme_key || 'flow'))?.name || '流体渐变'

  const triggerFlip = (next?: boolean) => {
    if (flipLockRef.current) return
    flipLockRef.current = true
    // 小程序 <canvas type="2d"> 在 preserve-3d / backface-visibility 下会同层渲染失效，
    // 改用 2D scaleX 对折动画，在中点切换正反面显隐，保持 Canvas 实例不销毁。
    setFlipping(true)
    if (flipFoldTimerRef.current) clearTimeout(flipFoldTimerRef.current)
    if (flipTimerRef.current) clearTimeout(flipTimerRef.current)
    flipFoldTimerRef.current = setTimeout(() => {
      setFlipped((cur) => (next === undefined ? !cur : next))
      setFlipping(false)
    }, FLIP_FOLD_MS)
    flipTimerRef.current = setTimeout(() => {
      flipLockRef.current = false
    }, FLIP_ANIMATION_MS)
  }

  const handleCardTap = () => {
    const now = Date.now()
    const recent = [...tapTimesRef.current.filter((t) => now - t <= TRIPLE_TAP_WINDOW), now]
    tapTimesRef.current = recent.slice(-3)
    if (tapTimesRef.current.length === 3 && now - tapTimesRef.current[0] <= TRIPLE_TAP_WINDOW) {
      tapTimesRef.current = []
      triggerFlip()
    }
  }

  const handleCreateFirst = () => {
    Taro.navigateTo({ url: '/pages/profile-edit/index?create=1' })
  }

  const handleToggleOrientation = async () => {
    if (!profile || switchingOrientation) return
    const next = orientation === 'portrait' ? 'landscape' : 'portrait'
    setSwitchingOrientation(true)
    try {
      const updated = await updateProfile(profile.profile_id, { orientation: next })
      setProfile(updated)
      Taro.showToast({ title: next === 'landscape' ? '已转为横版' : '已转为竖版', icon: 'success' })
    } finally {
      setSwitchingOrientation(false)
    }
  }

  const handleUploadBackArt = async () => {
    if (!profile || uploadingBack) return
    let filePath = ''
    try {
      const res = await Taro.chooseImage({ count: 1, sizeType: ['compressed'] })
      filePath = res.tempFilePaths[0]
    } catch {
      return
    }
    setUploadingBack(true)
    Taro.showLoading({ title: '上传作品中…' })
    try {
      const { url } = await uploadImage(filePath, 'back_art')
      const updated = await updateProfile(profile.profile_id, {
        back_art: { type: 'portfolio', media_url: url, title: '我的作品' },
      })
      setProfile(updated)
      Taro.showToast({ title: '背面作品已更新', icon: 'success' })
    } finally {
      Taro.hideLoading()
      setUploadingBack(false)
    }
  }

  const isMember = Boolean(user?.is_member)
  const goMembership = () => Taro.navigateTo({ url: '/pages/membership/index' })

  const handleMemberEntry = (label: string) => {
    if (!isMember) {
      Taro.showModal({
        title: `开通会员 · 解锁${label}`,
        content: '开通碰头终生会员，即可在名片展示代表作、视频、个人标志与个人网站，并解锁白金/黑金专属会员主题。',
        confirmText: '去开通会员',
        cancelText: '稍后再说',
        success: (res) => {
          if (res.confirm) goMembership()
        },
      })
      return
    }
    if (label === '代表作') {
      if (!flipped) triggerFlip(true)
      if (!profile?.back_art?.media_url) {
        Taro.showToast({ title: '可在名片背面点击上传代表作', icon: 'none' })
      }
    } else {
      Taro.navigateTo({ url: '/pages/profile-edit/index' })
    }
  }

  const toggleMemberTheme = () => {
    const next = theme.member ? 'glass-day' : theme.scheme === 'dark' ? 'member-night' : 'member-day'
    setTheme(next)
    Taro.showToast({ title: theme.member ? '已还原默认主题' : '已切换会员专属主题', icon: 'none' })
  }

  const toolbar: { key: string; label: string; icon: IconName; onClick: () => void }[] = [
    {
      key: 'share',
      label: '分享名片',
      icon: 'card-share',
      onClick: () => Taro.navigateTo({ url: `/pages/profile-share/index?id=${profile?.profile_id}` }),
    },
    {
      key: 'orientation',
      label: orientation === 'portrait' ? '转为横版' : '转为竖版',
      icon: orientation === 'portrait' ? 'card-landscape' : 'card-portrait',
      onClick: handleToggleOrientation,
    },
    {
      key: 'flip',
      label: flipped ? '查看正面' : '查看背面',
      icon: 'card-flip',
      onClick: () => triggerFlip(),
    },
    {
      key: 'edit',
      label: '编辑排版',
      icon: 'edit',
      onClick: () => Taro.navigateTo({ url: `/pages/card-editor/index?id=${profile?.profile_id}` }),
    },
    {
      key: 'detail',
      label: '名片详情',
      icon: 'card-detail',
      onClick: () => Taro.navigateTo({ url: `/pages/card-detail/index?id=${profile?.profile_id}` }),
    },
  ]

  return (
    <ThemeRoot tabIndex={0}>
      <View className='profile-page pt-tab-page'>
        {loaded && !profile && (
          <View className='profile-empty'>
            <View className='profile-empty__deck' onClick={handleCreateFirst}>
              <View className='profile-empty__sheet profile-empty__sheet--back' />
              <View className='profile-empty__sheet profile-empty__sheet--mid' />
              <View className='profile-empty__sheet profile-empty__sheet--front'>
                <Text className='profile-empty__brand'>碰头</Text>
                <Text className='profile-empty__en'>NAME CARD</Text>
                <Text className='profile-empty__placeholder'>待署名</Text>
              </View>
            </View>
            <Text className='profile-empty__title'>认识一下。</Text>
            <Text className='profile-empty__desc'>从公共信息资产开始，创建你的第一张碰头动态名片</Text>
            <Button className='pt-btn-primary profile-empty__cta' onClick={handleCreateFirst}>
              创建第一张名片
            </Button>
          </View>
        )}

        {profile && (
          <>
            <View className='profile-page__status-row'>
              <View
                className='profile-page__status-tag'
                onClick={() => setStaticPreview((v) => !v)}
              >
                <View className={`profile-page__status-dot ${staticPreview ? '' : 'profile-page__status-dot--live'}`} />
                <Text>{staticPreview ? '动态名片 · 静态预览' : '动态名片'}</Text>
              </View>
              <Text className='profile-page__theme-name'>{themeName}</Text>
            </View>

            <View className='v7-flip'>
              <View className={`v7-flip__inner ${flipping ? 'v7-flip__inner--folding' : ''}`}>
                <View
                  className='v7-flip__face v7-flip__face--front'
                  style={{ display: flipped ? 'none' : 'block' }}
                  onClick={handleCardTap}
                >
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
                    staticFrame={staticPreview}
                  />
                </View>
                <View
                  className='v7-flip__face v7-flip__face--back'
                  style={{
                    display: flipped ? 'block' : 'none',
                    aspectRatio: orientation === 'landscape' ? '85 / 54' : '4 / 5',
                  }}
                  onClick={handleCardTap}
                >
                  {profile.back_art?.media_url ? (
                    <View className='profile-back'>
                      <Image
                        className='profile-back__img'
                        src={resolveMediaUrl(profile.back_art.media_url)}
                        mode='aspectFill'
                      />
                      <View className='profile-back__caption'>
                        <Text className='profile-back__title'>{profile.back_art.title || '我的作品'}</Text>
                        <Text className='profile-back__hint'>再次连点三次或点击底部按钮翻回正面</Text>
                      </View>
                    </View>
                  ) : (
                    <View className='profile-back profile-back--empty'>
                      <PtIcon name='card-portfolio' size={64} color='#9CAFB8' />
                      <Text className='profile-back__empty-title'>背面还没有作品</Text>
                      <Text className='profile-back__empty-desc'>上传代表作、个人标志或形象照，让名片背面更有记忆点</Text>
                      <Button
                        className='profile-back__upload-btn'
                        disabled={uploadingBack}
                        onClick={(e) => {
                          e.stopPropagation()
                          handleUploadBackArt()
                        }}
                      >
                        {uploadingBack ? '上传中…' : '上传背面作品'}
                      </Button>
                    </View>
                  )}
                </View>
              </View>
            </View>
            <Text className='profile-page__flip-tip'>连续点按名片三次可翻面</Text>

            <View className='profile-toolbar pt-glass'>
              {toolbar.map((action) => (
                <View
                  key={action.key}
                  className={`profile-toolbar__item ${switchingOrientation && action.key === 'orientation' ? 'profile-toolbar__item--disabled' : ''}`}
                  onClick={action.onClick}
                >
                  <View className='profile-toolbar__icon'>
                    <PtIcon name={action.icon} size={38} color='#24495D' />
                  </View>
                  <Text className='profile-toolbar__label'>{action.label}</Text>
                </View>
              ))}
            </View>

            <View className={`profile-member pt-glass ${isMember ? 'profile-member--active' : ''}`}>
              <View className='row--between profile-member__head'>
                <View className='row profile-member__title-wrap'>
                  <PtIcon name='workshop-membership' size={34} color='#B79A67' />
                  <Text className='profile-member__title'>会员展示区</Text>
                </View>
                <Text className={`profile-member__badge ${isMember ? 'profile-member__badge--active' : ''}`}>
                  {isMember ? (user?.member_type === 'forever' ? '终生会员 · 已开通' : '会员 · 已开通') : '未开通'}
                </Text>
              </View>
              <Text className='profile-member__desc'>
                {isMember
                  ? '会员专属展示已解锁，可管理名片背面作品与个人标志、网站'
                  : '开通碰头会员，在名片展示代表作、视频、个人标志与网站'}
              </Text>
              <View className='profile-member__grid'>
                {([
                  { label: '代表作', icon: 'card-portfolio' as IconName },
                  { label: '个人标志', icon: 'card-logo' as IconName },
                  { label: '个人网站', icon: 'card-website' as IconName },
                ]).map((entry) => (
                  <View
                    key={entry.label}
                    className='profile-member__entry'
                    onClick={() => handleMemberEntry(entry.label)}
                  >
                    <PtIcon name={entry.icon} size={40} color='#B79A67' />
                    <Text className='profile-member__entry-label'>{entry.label}</Text>
                    <Text className='profile-member__entry-status'>
                      {isMember ? '已解锁 · 管理 ›' : '开通解锁 ›'}
                    </Text>
                  </View>
                ))}
              </View>
              {isMember ? (
                <Button className='profile-member__cta profile-member__cta--ghost' onClick={toggleMemberTheme}>
                  {theme.member ? '还原为默认主题' : '切换白金 / 黑金会员主题 ›'}
                </Button>
              ) : (
                <Button className='profile-member__cta' onClick={goMembership}>
                  开通终生会员 · 解锁专属展示 ›
                </Button>
              )}
            </View>
          </>
        )}
      </View>
    </ThemeRoot>
  )
}
