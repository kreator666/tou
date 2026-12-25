import { View, Text, Button } from '@tarojs/components'
import Taro, { useDidShow, useRouter, useShareAppMessage } from '@tarojs/taro'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getProfiles, getMyProfile, updateProfile } from '@/api/profile'
import { getIdentityAssets, getMyHomepage, getMyHomepageUrllink } from '@/api/user'
import { HomepageInfo, IdentityAssets, Profile } from '@/api/types'
import PtIcon from '@/components/PtIcon'
import QrCodeCanvas from '@/components/QrCodeCanvas'
import ThemeRoot from '@/components/ThemeRoot'
import V7CardFace from '@/components/V7CardFace'
import { useTheme } from '@/themes'
import {
  CARD_FIELD_LABELS,
  CARD_FIELD_ORDER,
  ensureLayoutItems,
  profileToFields,
} from '@/utils/cardLayout'
import { requireAuth } from '@/utils/auth'
import './index.scss'

type ShareMode = 'custom' | 'all'

const EXTRA_FIELDS = ['douyin', 'red', 'website']
const ALL_FIELD_KEYS = [...CARD_FIELD_ORDER, ...EXTRA_FIELDS]

export default function ProfileSharePage() {
  const router = useRouter()
  const profileId = router.params?.id
  const { theme } = useTheme()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [assets, setAssets] = useState<IdentityAssets | null>(null)
  const [homepage, setHomepage] = useState<HomepageInfo | null>(null)
  /** 小程序 URL Link（微信内点开直接唤起小程序），为空时复制/二维码回退 H5 主页地址 */
  const [urlLink, setUrlLink] = useState('')
  const [mode, setMode] = useState<ShareMode>('custom')
  const [selected, setSelected] = useState<string[]>([])
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const initializedRef = useRef(false)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const profileRef = useRef<Profile | null>(null)

  const fields = useMemo(() => profileToFields(profile, assets), [profile, assets])

  const shareableKeys = useMemo(
    () =>
      ALL_FIELD_KEYS.filter((key) => {
        if (!fields[key]?.trim()) return false
        if (profile?.visibility?.[key] === 'private') return false
        const contact = profile?.contacts?.find((c) => c.type === key)
        if (contact && contact.visibility === 'private') return false
        return true
      }),
    [fields, profile]
  )

  const persistShareFields = useCallback(async (keys: string[], showToast = false) => {
    const current = profileRef.current
    if (!current || keys.length === 0) return
    const ordered = ALL_FIELD_KEYS.filter((k) => keys.includes(k))
    try {
      const updated = await updateProfile(current.profile_id, { ...current, share_fields: ordered })
      profileRef.current = updated
      setProfile(updated)
      if (showToast) Taro.showToast({ title: '分享范围已保存', icon: 'success' })
    } catch {
      // 请求层已提示
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const init = async () => {
      if (!requireAuth()) return
      try {
        const [list, a, hp] = await Promise.all([
          getProfiles(),
          getIdentityAssets(),
          getMyHomepage(),
        ])
        if (cancelled) return
        const p = profileId
          ? list.find((item) => String(item.profile_id) === String(profileId)) || null
          : list.find((item) => item.is_active) || (await getMyProfile())
        if (!p) {
          Taro.showToast({ title: '请先创建名片', icon: 'none' })
          setTimeout(() => Taro.navigateBack(), 600)
          return
        }
        const f = profileToFields(p, a)
        const available = ALL_FIELD_KEYS.filter((key) => {
          if (!f[key]?.trim()) return false
          if (p.visibility?.[key] === 'private') return false
          const contact = p.contacts?.find((c) => c.type === key)
          return !(contact && contact.visibility === 'private')
        })
        const defaults = ['name', 'role'].filter((k) => available.includes(k))
        profileRef.current = p
        setProfile(p)
        setAssets(a)
        setHomepage(hp)
        // URL Link 异步获取，失败（无权限/网络异常）时复制与二维码回退 H5 主页地址
        getMyHomepageUrllink()
          .then((link) => {
            if (!cancelled) setUrlLink(link.url_link || '')
          })
          .catch(() => {})
        setSelected(defaults.length > 0 ? defaults : available.slice(0, 1))
        setMode(defaults.length > 0 ? 'custom' : 'all')
        initializedRef.current = true
      } catch {
        // 请求层已提示
      } finally {
        if (!cancelled) setLoaded(true)
      }
    }
    init()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId])

  useDidShow(() => {
    if (!requireAuth()) return
  })

  useEffect(() => {
    if (!initializedRef.current || selected.length === 0) return
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    setSaving(true)
    saveTimerRef.current = setTimeout(async () => {
      await persistShareFields(selected)
      setSaving(false)
    }, 500)
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [selected, persistShareFields])

  const shareUrl = homepage?.url || ''
  const shareToken = homepage?.public_token || ''
  const copyTarget = urlLink || shareUrl

  useShareAppMessage(() => {
    if (selected.length > 0) persistShareFields(selected)
    return {
      title: `${profile?.display_name || '好友'} 的碰头名片`,
      path: `/pages/receive/index?token=${shareToken}`,
    }
  })

  const previewFields = useMemo(() => {
    const out: Record<string, string> = {}
    for (const key of selected) {
      if (fields[key]) out[key] = fields[key]
    }
    return out
  }, [fields, selected])

  const orientation = profile?.orientation || 'portrait'
  const previewItems = useMemo(() => {
    if (!profile) return []
    return ensureLayoutItems(profile.layout_preset, profile.layout_items, orientation).map((item) => ({
      ...item,
      hidden: item.hidden || (item.field ? !selected.includes(item.field) : false),
    }))
  }, [profile, orientation, selected])

  const handleSelectAll = () => {
    setMode('all')
    setSelected([...shareableKeys])
  }

  const handleCustomMode = () => {
    setMode('custom')
  }

  const handleToggle = (key: string) => {
    if (selected.includes(key)) {
      if (selected.length <= 1) {
        Taro.showToast({ title: '至少选择一项共享信息', icon: 'none' })
        return
      }
      setMode('custom')
      setSelected((list) => list.filter((k) => k !== key))
    } else {
      setMode('custom')
      setSelected((list) => [...list, key])
    }
  }

  const handleCopy = async () => {
    if (selected.length === 0) {
      Taro.showToast({ title: '至少选择一项共享信息', icon: 'none' })
      return
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    setSaving(true)
    try {
      await persistShareFields(selected)
      await Taro.setClipboardData({ data: copyTarget })
    } finally {
      setSaving(false)
    }
  }

  return (
    <ThemeRoot>
      <View className='share-page'>
        <View className='share-page__header'>
          <Text className='share-page__title'>分享范围</Text>
          <Text className='share-page__subtitle'>
            选择对方可见的字段，接收方预览与唯一主页将按此范围展示
          </Text>
        </View>

        {loaded && profile && (
          <>
            <View className='share-panel pt-glass'>
              <View className='share-page__mode-row'>
                <View
                  className={`share-page__mode ${mode === 'all' ? 'share-page__mode--active' : ''}`}
                  onClick={handleSelectAll}
                >
                  <Text>共享全部名片信息</Text>
                </View>
                <View
                  className={`share-page__mode ${mode === 'custom' ? 'share-page__mode--active' : ''}`}
                  onClick={handleCustomMode}
                >
                  <Text>自选共享项</Text>
                </View>
              </View>

              <View className='share-page__field-list'>
                {shareableKeys.map((key) => {
                  const checked = selected.includes(key)
                  return (
                    <View
                      key={key}
                      className={`share-field ${checked ? 'share-field--checked' : ''}`}
                      onClick={() => handleToggle(key)}
                    >
                      <View className={`share-field__check ${checked ? 'share-field__check--on' : ''}`}>
                        {checked && <PtIcon name='confirm' size={24} color='#FFFFFF' />}
                      </View>
                      <View className='share-field__body'>
                        <Text className='share-field__label'>{CARD_FIELD_LABELS[key] || key}</Text>
                        <Text className='share-field__value'>{fields[key]}</Text>
                      </View>
                    </View>
                  )
                })}
              </View>
              {saving && <Text className='share-page__saving'>正在同步分享范围…</Text>}
            </View>

            <View className='share-preview'>
              <Text className='share-preview__title'>接收方预览</Text>
              <View className='share-preview__stage'>
                <V7CardFace
                  items={previewItems}
                  fields={previewFields}
                  mode={profile.layout_mode || 'free'}
                  orientation={orientation}
                  themeKey={profile.theme_key || 'flow'}
                  surfaceConfig={profile.surface_config}
                  avatarUrl={profile.avatar}
                  avatarConfig={profile.avatar_config}
                  showPrefixes={profile.show_prefixes}
                />
              </View>
              <View className='share-preview__list pt-glass'>
                {selected.map((key) => (
                  <View key={key} className='share-preview__row'>
                    <Text className='share-preview__label'>{CARD_FIELD_LABELS[key] || key}</Text>
                    <Text className='share-preview__value'>{fields[key]}</Text>
                  </View>
                ))}
              </View>
            </View>

            <View className='share-panel pt-glass share-page__link-panel'>
              <View className='share-page__panel-title-row'>
                <PtIcon name='workshop-qr' size={36} color={theme.vars['--cta']} />
                <Text className='share-page__panel-title'>链接与二维码</Text>
              </View>
              <QrCodeCanvas
                value={copyTarget}
                caption={`${profile.display_name || '好友'} 的碰头名片`}
                subCaption='微信扫码打开小程序，或保存到名片夹'
              />
              <View className='share-page__link-box'>
                <Text className='share-page__link'>{copyTarget || '正在获取分享链接…'}</Text>
              </View>
              <Button
                className='pt-btn-primary'
                loading={saving}
                disabled={!copyTarget}
                onClick={handleCopy}
              >
                复制分享链接
              </Button>
              <Button
                className='share-page__weapp-btn'
                openType='share'
                disabled={!shareToken}
              >
                <PtIcon name='card-share' size={32} color={theme.vars['--cta']} />
                <Text>发送给微信好友</Text>
              </Button>
              <Text className='share-page__tip'>
                微信内点开链接或扫码可直接唤起小程序收卡页；发送给微信好友的卡片也可直接进入；非微信环境打开 H5 唯一主页也会按相同范围过滤。
              </Text>
            </View>
          </>
        )}
      </View>
    </ThemeRoot>
  )
}
