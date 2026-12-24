import { View, Text, Input, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { activateProfile, getProfiles } from '@/api/profile'
import { deleteCardTemplate, getCardTemplates } from '@/api/cardTemplate'
import { deleteReceivedCard, getReceivedCards } from '@/api/holder'
import { CardTemplate, Profile, ReceivedCard, SurfaceConfig } from '@/api/types'
import { getV7Theme, V7_THEME_LIST } from '@/dynamic/v7'
import { OverlayText, OverlayView } from '@/components/Overlay'
import PtIcon from '@/components/PtIcon'
import ThemeRoot from '@/components/ThemeRoot'
import V7CardStage from '@/components/V7CardStage'
import { syncTabBarSelected } from '@/custom-tab-bar/tabs'
import { requireAuth } from '@/utils/auth'
import { IS_H5 } from '@/utils/canvas'
import { LAYOUT_PRESETS, V7_THEME_OPTIONS } from '@/utils/cardLayout'
import { extractShareToken } from '@/utils/shareToken'
import { extractContactFields } from '@/utils/vcard'
import './index.scss'

interface MiniCardCoverProps {
  themeKey?: string
  surfaceConfig?: SurfaceConfig | null
  name: string
  role?: string
  org?: string
  badge?: string
  onClick?: () => void
  onLongPress?: () => void
  cornerIcon?: 'delete' | 'confirm'
  onCornerClick?: () => void
  /** 纯 WebView 渲染：不创建 canvas，文字/图片也不用 cover 组件。弹层打开时列表缩略图必须开启，
   *  否则小程序端原生层（canvas / cover-view）永远压在 WebView 弹层之上，造成遮挡 */
  plain?: boolean
  /** 弹层内预览用：弹层内 canvas 同层渲染正常，文字改用 WebView 层渲染，
   *  避免 cover-view 定位跟随页面滚动、在 fixed 弹层内发生漂移 */
  webviewText?: boolean
}

function MiniCardCover({
  themeKey = 'flow',
  surfaceConfig,
  name,
  role,
  org,
  badge,
  onClick,
  onLongPress,
  cornerIcon,
  onCornerClick,
  plain = false,
  webviewText = false,
}: MiniCardCoverProps) {
  const preset = getV7Theme(themeKey)
  const TextTag = plain || webviewText ? Text : OverlayText
  const ViewTag = plain || webviewText ? View : OverlayView
  return (
    <View className={`mini-card ${IS_H5 ? '' : 'mini-card--weapp'}`} onClick={onClick} onLongPress={onLongPress}>
      <View className='mini-card__bg' style={{ background: preset.fallback }} />
      <V7CardStage themeKey={themeKey} surfaceConfig={surfaceConfig} staticFrame plain={plain} className='mini-card__stage' />
      {badge && <TextTag className='mini-card__badge'>{badge}</TextTag>}
      {cornerIcon && (
        <ViewTag
          className='mini-card__corner'
          onClick={(e) => {
            e.stopPropagation()
            onCornerClick?.()
          }}
        >
          <PtIcon name={cornerIcon} size={26} color='#FFFFFF' />
        </ViewTag>
      )}
      <ViewTag className='mini-card__meta'>
        <TextTag className='mini-card__name'>{name || '未命名名片'}</TextTag>
        {Boolean(role || org) && (
          <TextTag className='mini-card__role'>{[role, org].filter(Boolean).join(' · ')}</TextTag>
        )}
      </ViewTag>
    </View>
  )
}

export default function HolderPage() {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [myTemplates, setMyTemplates] = useState<CardTemplate[]>([])
  const [received, setReceived] = useState<ReceivedCard[]>([])
  const [previewTheme, setPreviewTheme] = useState<(typeof V7_THEME_LIST)[number] | null>(null)
  const [previewTemplate, setPreviewTemplate] = useState<CardTemplate | null>(null)
  const [urlModalOpen, setUrlModalOpen] = useState(false)
  const [urlInput, setUrlInput] = useState('')
  const [urlError, setUrlError] = useState('')
  // 弹层打开时，列表缩略图切换为纯 WebView 渲染（无 canvas/cover 原生层），避免原生层盖住弹层
  const listPlain = Boolean(previewTheme || previewTemplate || urlModalOpen)

  const load = async () => {
    const [profileRes, tplRes, receivedRes] = await Promise.allSettled([
      getProfiles(),
      getCardTemplates(),
      getReceivedCards(),
    ])
    if (profileRes.status === 'fulfilled') setProfiles(profileRes.value)
    if (tplRes.status === 'fulfilled') setMyTemplates(tplRes.value)
    if (receivedRes.status === 'fulfilled') setReceived(receivedRes.value)
  }

  useDidShow(() => {
    syncTabBarSelected(1)
    if (!requireAuth()) return
    load()
  })

  const handleActivate = async (p: Profile) => {
    if (p.is_active) return
    try {
      await activateProfile(p.profile_id)
      Taro.showToast({ title: '已设为当前名片', icon: 'success' })
      await load()
    } catch {
      // 请求层已提示
    }
  }

  const promptActivate = (p: Profile) => {
    if (p.is_active) {
      Taro.showToast({ title: '当前正在使用这张名片', icon: 'none' })
      return
    }
    Taro.showModal({
      title: '设为当前名片',
      content: `将「${p.display_name || '未命名名片'}」设为当前使用名片？唯一主页链接将同步展示该名片。`,
      confirmText: '设为当前',
      success: (res) => {
        if (res.confirm) handleActivate(p)
      },
    })
  }

  const handleRemoveReceived = (card: ReceivedCard) => {
    const name = extractContactFields(card.snapshot).name || '该名片'
    Taro.showModal({
      title: '移除名片',
      content: `确定从名片夹移除「${name}」吗？`,
      confirmText: '确认移除',
      confirmColor: '#DC2626',
      success: async (res) => {
        if (!res.confirm) return
        try {
          await deleteReceivedCard(card.id)
          Taro.showToast({ title: '已移除', icon: 'success' })
          await load()
        } catch {
          // 请求层已提示
        }
      },
    })
  }

  const handleDeleteTemplate = (tpl: CardTemplate) => {
    Taro.showModal({
      title: '删除模板',
      content: `确定删除模板「${tpl.name}」吗？`,
      confirmText: '确认删除',
      confirmColor: '#DC2626',
      success: async (res) => {
        if (!res.confirm) return
        try {
          await deleteCardTemplate(tpl.id)
          setPreviewTemplate(null)
          Taro.showToast({ title: '模板已删除', icon: 'success' })
          await load()
        } catch {
          // 请求层已提示
        }
      },
    })
  }

  const handleOpenUrl = () => {
    setUrlInput('')
    setUrlError('')
    setUrlModalOpen(true)
  }

  const handleReadUrl = () => {
    const token = extractShareToken(urlInput)
    if (!token) {
      setUrlError('无法识别这条名片分享链接，请粘贴 /u/xxx、/c/xxx 链接或 22 位 token')
      return
    }
    setUrlModalOpen(false)
    Taro.navigateTo({ url: `/pages/receive/index?token=${encodeURIComponent(token)}` })
  }

  const fillExampleUrl = () => {
    const base = process.env.NODE_ENV === 'production' ? 'https://comedyclaw.cn/tou' : 'http://localhost:5173'
    const mockToken = 'MockUserToken9Ab3Cd4Ef'
    setUrlInput(`${base}/u/${mockToken}`)
    setUrlError('')
  }

  return (
    <ThemeRoot tabIndex={1}>
      <View className={`holder-page pt-tab-page ${IS_H5 ? '' : 'holder-page--weapp'}`}>
        <View className='holder-page__header'>
          <Text className='holder-page__title'>名片夹</Text>
          <Text className='holder-page__subtitle'>管理你的多名片、模板与收到的好友名片</Text>
        </View>

        {/* 1. 我的名片 */}
        <View className='holder-section pt-glass'>
          <View className='row--between holder-section__head'>
            <View className='row holder-section__title-wrap'>
              <PtIcon name='nav-card' size={36} color='#245778' />
              <Text className='holder-section__title'>我的名片</Text>
              <Text className='holder-section__count'>{profiles.length}</Text>
            </View>
            <View
              className='holder-section__action'
              onClick={() => Taro.navigateTo({ url: '/pages/card-editor/index?new=1' })}
            >
              <PtIcon name='add' size={28} color='#267BFF' />
              <Text>新建名片</Text>
            </View>
          </View>

          {profiles.length === 0 ? (
            <View className='holder-empty'>
              <Text className='holder-empty__text'>还没有名片，创建你的第一张碰头名片吧</Text>
            </View>
          ) : (
            <>
              <View className='holder-grid'>
                {profiles.map((p) => (
                  <MiniCardCover
                    key={p.profile_id}
                    themeKey={p.theme_key || 'flow'}
                    surfaceConfig={p.surface_config}
                    name={p.display_name}
                    role={p.title}
                    org={p.company}
                    badge={p.is_active ? '当前使用' : undefined}
                    plain={listPlain}
                    onClick={() => Taro.navigateTo({ url: `/pages/card-detail/index?id=${p.profile_id}` })}
                    onLongPress={() => promptActivate(p)}
                    cornerIcon={p.is_active ? undefined : 'confirm'}
                    onCornerClick={() => promptActivate(p)}
                  />
                ))}
              </View>
              <Text className='holder-section__hint'>点击卡片查看详情，长按或点击右上角角标可设为当前名片</Text>
            </>
          )}
        </View>

        {/* 2. 动态模板 */}
        <View className='holder-section pt-glass'>
          <View className='row holder-section__title-wrap'>
            <PtIcon name='card-flip' size={36} color='#245778' />
            <Text className='holder-section__title'>动态模板</Text>
            <Text className='holder-section__count'>{V7_THEME_LIST.length}</Text>
          </View>
          <View className='holder-grid'>
            {V7_THEME_LIST.map((tpl) => (
              <MiniCardCover
                key={tpl.key}
                themeKey={tpl.key}
                name={tpl.name}
                role={tpl.caption}
                plain={listPlain}
                onClick={() => setPreviewTheme(tpl)}
              />
            ))}
          </View>
        </View>

        {/* 3. 我的模板 */}
        <View className='holder-section pt-glass'>
          <View className='row holder-section__title-wrap'>
            <PtIcon name='workshop-grid' size={36} color='#245778' />
            <Text className='holder-section__title'>我的模板</Text>
            {myTemplates.length > 0 && <Text className='holder-section__count'>{myTemplates.length}</Text>}
          </View>
          {myTemplates.length === 0 ? (
            <View className='holder-empty'>
              <PtIcon name='add' size={44} color='#9CAFB8' />
              <Text className='holder-empty__text'>暂无自定义模板，可在名片编辑器中另存为模板</Text>
            </View>
          ) : (
            <View className='holder-grid'>
              {myTemplates.map((tpl) => (
                <MiniCardCover
                  key={tpl.id}
                  themeKey={tpl.theme_key}
                  surfaceConfig={tpl.surface_config}
                  name={tpl.name}
                  role={LAYOUT_PRESETS.find((p) => p.key === tpl.layout_preset)?.label || '自定义母版'}
                  cornerIcon='delete'
                  plain={listPlain}
                  onClick={() => setPreviewTemplate(tpl)}
                  onLongPress={() => handleDeleteTemplate(tpl)}
                  onCornerClick={() => handleDeleteTemplate(tpl)}
                />
              ))}
            </View>
          )}
        </View>

        {/* 4. 收到的名片 */}
        <View className='holder-section pt-glass'>
          <View className='row--between holder-section__head'>
            <View className='row holder-section__title-wrap'>
              <PtIcon name='nav-holder' size={36} color='#245778' />
              <Text className='holder-section__title'>收到的名片</Text>
              <Text className='holder-section__count'>{received.length}</Text>
            </View>
            <View className='holder-section__action' onClick={handleOpenUrl}>
              <PtIcon name='workshop-qr' size={28} color='#267BFF' />
              <Text>打开收到的 URL</Text>
            </View>
          </View>
          {received.length === 0 ? (
            <View className='holder-empty'>
              <Text className='holder-empty__text'>暂无收到的名片，好友分享给你的名片会保存在这里</Text>
            </View>
          ) : (
            <>
              <View className='holder-grid'>
                {received.map((card) => {
                  const f = extractContactFields(card.snapshot)
                  const snap = card.snapshot as Record<string, any>
                  return (
                    <MiniCardCover
                      key={card.id}
                      themeKey={snap?.themeKey || 'sinkingTide'}
                      surfaceConfig={snap?.surfaceConfig}
                      name={f.name || '匿名好友'}
                      role={f.role}
                      org={f.org}
                      plain={listPlain}
                      onClick={() =>
                        Taro.navigateTo({
                          url: `/pages/receive/index?token=${encodeURIComponent(card.source_token)}&savedId=${card.id}`,
                        })
                      }
                      onLongPress={() => handleRemoveReceived(card)}
                      cornerIcon='delete'
                      onCornerClick={() => handleRemoveReceived(card)}
                    />
                  )
                })}
              </View>
              <Text className='holder-section__hint'>点击查看收卡详情，长按或点击右上角删除</Text>
            </>
          )}
        </View>

        {/* 动态主题预览弹层 */}
        {previewTheme && (
          <View className='holder-modal-mask' onClick={() => setPreviewTheme(null)}>
            <View className='holder-modal' onClick={(e) => e.stopPropagation()}>
              <View className='holder-modal__head'>
                <Text className='holder-modal__title'>{previewTheme.name}</Text>
                <View onClick={() => setPreviewTheme(null)}>
                  <PtIcon name='close' size={36} color='#4D6570' />
                </View>
              </View>
              <View className='holder-modal__preview'>
                <MiniCardCover themeKey={previewTheme.key} name='林澈' role={previewTheme.caption} org='碰头科技' webviewText />
              </View>
              <Text className='holder-modal__desc'>{previewTheme.caption} · Canvas 2D 动态背景，支持横竖版与磨砂强度调节</Text>
              <Button
                className='pt-btn-primary'
                onClick={() => {
                  const key = previewTheme.key
                  setPreviewTheme(null)
                  Taro.navigateTo({ url: `/pages/card-editor/index?new=1&theme=${key}` })
                }}
              >
                使用该主题新建名片
              </Button>
            </View>
          </View>
        )}

        {/* 我的模板预览弹层 */}
        {previewTemplate && (
          <View className='holder-modal-mask' onClick={() => setPreviewTemplate(null)}>
            <View className='holder-modal' onClick={(e) => e.stopPropagation()}>
              <View className='holder-modal__head'>
                <Text className='holder-modal__title'>{previewTemplate.name}</Text>
                <View onClick={() => setPreviewTemplate(null)}>
                  <PtIcon name='close' size={36} color='#4D6570' />
                </View>
              </View>
              <View className='holder-modal__preview'>
                <MiniCardCover
                  themeKey={previewTemplate.theme_key}
                  surfaceConfig={previewTemplate.surface_config}
                  name={previewTemplate.name || '我的模板'}
                  role={LAYOUT_PRESETS.find((p) => p.key === previewTemplate.layout_preset)?.label}
                  org={V7_THEME_OPTIONS.find((t) => t.key === previewTemplate.theme_key)?.name}
                  webviewText
                />
              </View>
              <View className='holder-modal__meta'>
                {Object.entries(previewTemplate)
                  .filter(([k]) => ['layout_mode', 'show_prefixes'].includes(k))
                  .map(([k, v]) => (
                    <Text key={k} className='holder-modal__tag'>
                      {k === 'layout_mode' ? (v === 'grid' ? '网格排版' : '自由排版') : v ? '显示前缀' : '隐藏前缀'}
                    </Text>
                  ))}
              </View>
              <Button
                className='pt-btn-primary'
                onClick={() => {
                  const id = previewTemplate.id
                  setPreviewTemplate(null)
                  Taro.navigateTo({ url: `/pages/card-editor/index?new=1&template=${id}` })
                }}
              >
                应用模板新建名片
              </Button>
              <Button className='holder-modal__delete' onClick={() => handleDeleteTemplate(previewTemplate)}>
                删除模板
              </Button>
            </View>
          </View>
        )}

        {/* 打开收到的 URL 弹层 */}
        {urlModalOpen && (
          <View className='holder-modal-mask' onClick={() => setUrlModalOpen(false)}>
            <View className='holder-modal' onClick={(e) => e.stopPropagation()}>
              <View className='holder-modal__head'>
                <Text className='holder-modal__title'>打开收到的 URL</Text>
                <View onClick={() => setUrlModalOpen(false)}>
                  <PtIcon name='close' size={36} color='#4D6570' />
                </View>
              </View>
              <Text className='holder-modal__desc'>粘贴好友分享的名片链接或 22 位公开 token，即可查看并保存到名片夹。</Text>
              <Input
                className='holder-modal__input'
                placeholder='如 http://localhost:5173/u/xxx 或 22 位 token'
                value={urlInput}
                onInput={(e) => {
                  setUrlInput(e.detail.value)
                  setUrlError('')
                }}
                focus
              />
              {Boolean(urlError) && <Text className='holder-modal__error'>{urlError}</Text>}
              <View className='holder-modal__example' onClick={fillExampleUrl}>
                <Text>填入示例链接（演示账号唯一主页）</Text>
              </View>
              <Button className='pt-btn-primary' disabled={!urlInput.trim()} onClick={handleReadUrl}>
                打开名片
              </Button>
              <Button className='holder-modal__cancel' onClick={() => setUrlModalOpen(false)}>
                取消
              </Button>
            </View>
          </View>
        )}
      </View>
    </ThemeRoot>
  )
}
