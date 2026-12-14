import { View, Text, Button, Input, Image, Switch, Slider, ScrollView } from '@tarojs/components'
import Taro, { useReady, useRouter } from '@tarojs/taro'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { activateProfile, createProfile, getProfiles, updateProfile } from '@/api/profile'
import { getCardTemplates, saveCardTemplate } from '@/api/cardTemplate'
import { getIdentityAssets } from '@/api/user'
import { uploadImage } from '@/api/media'
import {
  AvatarConfig,
  BackArt,
  CardLayoutMode,
  CardLayoutPreset,
  CardOrientation,
  ContactItem,
  ContactVisibility,
  IdentityAssets,
  LayoutItem,
  Profile,
  SurfaceConfig,
} from '@/api/types'
import PtIcon from '@/components/PtIcon'
import ThemeRoot from '@/components/ThemeRoot'
import V7CardFace from '@/components/V7CardFace'
import { resolveMediaUrl } from '@/config'
import { useTheme } from '@/themes'
import {
  AVATAR_POSITION_OPTIONS,
  canPlace,
  CARD_FIELD_LABELS,
  checkItemsOverflow,
  clampNumber,
  ensureLayoutItems,
  estimateItemHeight,
  getItemSpan,
  getItemWidth,
  gridCellPoint,
  LAYOUT_PRESETS,
  placeGridItem,
  profileToFields,
  snapItemsToGrid,
  snapPoint,
  V7_THEME_OPTIONS,
} from '@/utils/cardLayout'
import { requireAuth } from '@/utils/auth'
import { IS_H5 } from '@/utils/canvas'
import './index.scss'

const STAGE_ID = 'card-editor-stage'

type DragState = {
  kind: 'item' | 'avatar'
  id: string
  startClientX: number
  startClientY: number
  startX: number
  startY: number
  origItems: LayoutItem[]
  moved: boolean
}

function touchPoint(e: any) {
  const t = e.touches?.[0] || e.changedTouches?.[0] || e
  return { x: t.clientX ?? t.pageX ?? 0, y: t.clientY ?? t.pageY ?? 0 }
}

export default function CardEditorPage() {
  const router = useRouter()
  const params = router.params || {}
  const isNew = params.new === '1' || !params.id
  const { theme } = useTheme()

  const [ready, setReady] = useState(false)
  const [orientation, setOrientation] = useState<CardOrientation>('portrait')
  const [layoutMode, setLayoutMode] = useState<CardLayoutMode>('free')
  const [layoutPreset, setLayoutPreset] = useState<CardLayoutPreset>('oversized')
  const [themeKey, setThemeKey] = useState('flow')
  const [surfaceStyle, setSurfaceStyle] = useState<SurfaceConfig['style']>('frosted')
  const [surfaceStrength, setSurfaceStrength] = useState(30)
  const [items, setItems] = useState<LayoutItem[]>([])
  const [avatarConfig, setAvatarConfig] = useState<AvatarConfig>({ visible: true, position: 'tl' })
  const [showPrefixes, setShowPrefixes] = useState(false)
  const [backArt, setBackArt] = useState<BackArt | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [overflowIds, setOverflowIds] = useState<string[]>([])
  const [undoSnapshot, setUndoSnapshot] = useState<{ preset: CardLayoutPreset; items: LayoutItem[] } | null>(null)
  const [appearanceOpen, setAppearanceOpen] = useState(true)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false)
  const [templateName, setTemplateName] = useState('')
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [uploadingBack, setUploadingBack] = useState(false)
  const [saving, setSaving] = useState(false)

  const profileRef = useRef<Profile | null>(null)
  const assetsRef = useRef<IdentityAssets | null>(null)
  const itemsRef = useRef<LayoutItem[]>([])
  const avatarRef = useRef<AvatarConfig>(avatarConfig)
  const dragRef = useRef<DragState | null>(null)
  const stageRect = useRef({ left: 0, top: 0, width: 0, height: 0 })
  itemsRef.current = items
  avatarRef.current = avatarConfig

  const measureStage = useCallback(() => {
    Taro.createSelectorQuery()
      .select(`#${STAGE_ID}`)
      .boundingClientRect()
      .exec((res) => {
        const r = res?.[0]
        if (r) stageRect.current = { left: r.left, top: r.top, width: r.width, height: r.height }
      })
  }, [])

  useReady(() => {
    setTimeout(measureStage, 120)
  })

  useEffect(() => {
    if (!requireAuth()) return
    let cancelled = false
    const init = async () => {
      try {
        if (!isNew && params.id) {
          const [list, assets] = await Promise.all([getProfiles(), getIdentityAssets()])
          if (cancelled) return
          const found = list.find((p) => String(p.profile_id) === String(params.id))
          if (!found) {
            Taro.showToast({ title: '名片不存在', icon: 'none' })
            setTimeout(() => Taro.navigateBack(), 600)
            return
          }
          profileRef.current = found
          assetsRef.current = assets
          const ori = found.orientation || 'portrait'
          setOrientation(ori)
          setLayoutMode(found.layout_mode || 'free')
          setLayoutPreset(found.layout_preset || 'oversized')
          setThemeKey(found.theme_key || 'flow')
          setSurfaceStyle(found.surface_config?.style || 'frosted')
          setSurfaceStrength(found.surface_config?.strength ?? 30)
          const nextItems = ensureLayoutItems(found.layout_preset, found.layout_items, ori)
          setItems(found.layout_mode === 'grid' ? snapItemsToGrid(nextItems) : nextItems)
          setAvatarConfig(found.avatar_config || { visible: true, position: 'tl' })
          setShowPrefixes(!!found.show_prefixes)
          setBackArt(found.back_art || null)
        } else {
          const assets = await getIdentityAssets()
          if (cancelled) return
          if (!assets?.name?.trim()) {
            Taro.showModal({
              title: '先填写信息资产',
              content: '创建名片前需要先填写姓名等公共身份资产。',
              confirmText: '去填写',
              showCancel: false,
              success: () => Taro.redirectTo({ url: '/pages/profile-edit/index?create=1' }),
            })
            return
          }
          assetsRef.current = assets
          let tpl = null
          if (params.template) {
            const templates = await getCardTemplates()
            tpl = templates.find((t) => t.id === params.template) || null
          }
          const preset = tpl?.layout_preset || 'oversized'
          const mode = tpl?.layout_mode || 'free'
          setLayoutPreset(preset)
          setLayoutMode(mode)
          setThemeKey(tpl?.theme_key || params.theme || 'flow')
          setSurfaceStyle(tpl?.surface_config?.style || 'frosted')
          setSurfaceStrength(tpl?.surface_config?.strength ?? 30)
          const nextItems = ensureLayoutItems(preset, tpl?.layout_items, 'portrait')
          setItems(mode === 'grid' ? snapItemsToGrid(nextItems) : nextItems)
          setAvatarConfig(tpl?.avatar_config || { visible: true, position: 'tl' })
          setShowPrefixes(!!tpl?.show_prefixes)
        }
        setReady(true)
        setTimeout(measureStage, 250)
      } catch {
        // 请求层已提示
      }
    }
    init()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fields = useMemo(
    () => profileToFields(profileRef.current, assetsRef.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready]
  )

  const surfaceConfig = useMemo<SurfaceConfig>(
    () => ({ style: surfaceStyle, strength: surfaceStrength }),
    [surfaceStyle, surfaceStrength]
  )

  const handleModeChange = (mode: CardLayoutMode) => {
    if (mode === layoutMode) return
    setLayoutMode(mode)
    if (mode === 'grid') setItems(snapItemsToGrid(itemsRef.current))
    setSelectedId(null)
  }

  const handleOrientationChange = (next: CardOrientation) => {
    if (next === orientation) return
    setOrientation(next)
    setTimeout(measureStage, 200)
  }

  const handlePresetChange = async (preset: CardLayoutPreset) => {
    if (preset === layoutPreset) return
    const apply = () => {
      setUndoSnapshot({ preset: layoutPreset, items: itemsRef.current })
      const next = ensureLayoutItems(preset, itemsRef.current, orientation, true)
      setItems(layoutMode === 'grid' ? snapItemsToGrid(next) : next)
      setLayoutPreset(preset)
      setSelectedId(null)
      setOverflowIds([])
    }
    if (itemsRef.current.some((item) => item.moved)) {
      const res = await Taro.showModal({
        title: '切换母版',
        content: '切换母版会重排手动位置，是否继续？',
        confirmText: '切换母版',
        cancelText: '取消',
      })
      if (!res.confirm) return
    }
    apply()
  }

  const handleUndoPreset = () => {
    if (!undoSnapshot) return
    setLayoutPreset(undoSnapshot.preset)
    setItems(undoSnapshot.items)
    setUndoSnapshot(null)
  }

  const updateItem = (id: string, patch: Partial<LayoutItem>) => {
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }

  const handleSpanChange = (item: LayoutItem, span: number) => {
    const result = placeGridItem(
      itemsRef.current,
      item.id,
      { x: item.x, y: item.y, cells: item.cells || [0] },
      span
    )
    if (!result.ok) {
      Taro.showToast({ title: '空间不足，请先把文字移到空位', icon: 'none' })
      return
    }
    setItems(result.items)
  }

  const handleAddText = () => {
    const id = `custom_${Date.now().toString(36)}`
    const base: LayoutItem = {
      id,
      field: null,
      text: '新文本',
      x: 20,
      y: 65,
      w: 60,
      h: 10,
      size: 14,
      hidden: false,
      grid_w: 1,
      grid_h: 1,
    }
    let next = [...itemsRef.current, base]
    if (layoutMode === 'grid') {
      next = snapItemsToGrid(next)
      const placed = next.find((item) => item.id === id)
      if (placed?.hidden) {
        Taro.showToast({ title: '网格空间不足，请先隐藏部分字段', icon: 'none' })
        return
      }
    }
    setItems(next)
    setSelectedId(id)
  }

  const openTemplateDialog = () => {
    const defaultName = LAYOUT_PRESETS.find((p) => p.key === layoutPreset)?.label || '我的模板'
    setTemplateName(defaultName)
    setTemplateDialogOpen(true)
  }

  const confirmSaveTemplate = async () => {
    const name = templateName.trim()
    if (!name || savingTemplate) {
      if (!name) Taro.showToast({ title: '请填写模板名称', icon: 'none' })
      return
    }
    setSavingTemplate(true)
    try {
      await saveCardTemplate({
        name,
        layout_preset: layoutPreset,
        layout_mode: layoutMode,
        theme_key: themeKey,
        surface_config: surfaceConfig,
        layout_items: itemsRef.current.map((item) => {
          const { moved, ...rest } = item
          return item.field ? { ...rest, text: undefined } : rest
        }),
        avatar_config: avatarConfig,
        show_prefixes: showPrefixes,
      })
      setTemplateDialogOpen(false)
      Taro.showToast({ title: '已保存到我的模板', icon: 'success' })
    } catch {
      // 请求层已提示
    } finally {
      setSavingTemplate(false)
    }
  }

  const handleUploadBackArt = async () => {
    if (uploadingBack) return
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
      setBackArt((prev) => ({
        type: prev?.type || 'portfolio',
        media_url: url,
        title: prev?.title || '我的作品',
      }))
      Taro.showToast({ title: '背面作品已上传', icon: 'success' })
    } finally {
      Taro.hideLoading()
      setUploadingBack(false)
    }
  }

  // ---- 画布触摸拖拽（自由模式实时收边；网格模式松手吸附并做冲突回退） ----
  const onItemTouchStart = (e: any, item: LayoutItem) => {
    measureStage()
    setSelectedId(item.id)
    const pt = touchPoint(e)
    dragRef.current = {
      kind: 'item',
      id: item.id,
      startClientX: pt.x,
      startClientY: pt.y,
      startX: item.x,
      startY: item.y,
      origItems: itemsRef.current,
      moved: false,
    }
  }

  const onAvatarTouchStart = (e: any) => {
    measureStage()
    setSelectedId('__avatar__')
    const pt = touchPoint(e)
    const cfg = avatarRef.current
    const startX = cfg.position === 'custom' ? cfg.x || 0 : cfg.position === 'tr' || cfg.position === 'br' ? 78 : 4
    const startY = cfg.position === 'custom' ? cfg.y || 0 : cfg.position === 'bl' || cfg.position === 'br' ? 80 : 4
    dragRef.current = {
      kind: 'avatar',
      id: '__avatar__',
      startClientX: pt.x,
      startClientY: pt.y,
      startX,
      startY,
      origItems: itemsRef.current,
      moved: false,
    }
  }

  const onStageTouchStart = (e: any) => {
    const itemId = e.target?.dataset?.itemId
    if (!itemId) setSelectedId(null)
  }

  const onStageTouchMove = (e: any) => {
    const drag = dragRef.current
    if (!drag) return
    if (IS_H5 && e.type?.startsWith('mouse') && e.buttons === 0) return
    const { width: W, height: H } = stageRect.current
    if (!W || !H) return
    const pt = touchPoint(e)
    const dx = ((pt.x - drag.startClientX) / W) * 100
    const dy = ((pt.y - drag.startClientY) / H) * 100
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) drag.moved = true

    if (drag.kind === 'avatar') {
      const wPct = (56 / W) * 100
      const hPct = (56 / H) * 100
      setAvatarConfig({
        visible: true,
        position: 'custom',
        x: Math.round(clampNumber(drag.startX + dx, 0, 100 - wPct) * 10) / 10,
        y: Math.round(clampNumber(drag.startY + dy, 0, 100 - hPct) * 10) / 10,
      })
      return
    }

    const item = drag.origItems.find((entry) => entry.id === drag.id)
    if (!item) return
    if (layoutMode === 'grid') {
      const maxX = 80 - 25 * (getItemSpan(item) - 1)
      const nx = clampNumber(drag.startX + dx, 0, maxX)
      const ny = clampNumber(drag.startY + dy, 0, 85)
      setItems((list) => list.map((entry) => (entry.id === drag.id ? { ...entry, x: nx, y: ny } : entry)))
      return
    }
    const w = getItemWidth(item, 'free')
    const h = estimateItemHeight(item, showPrefixes)
    const nx = clampNumber(drag.startX + dx, 0, Math.max(0, 100 - w))
    const ny = clampNumber(drag.startY + dy, 0, Math.max(0, 96 - h))
    setItems((list) =>
      list.map((entry) =>
        entry.id === drag.id
          ? { ...entry, x: Math.round(nx * 10) / 10, y: Math.round(ny * 10) / 10, moved: true }
          : entry
      )
    )
  }

  const onStageTouchEnd = () => {
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null
    if (drag.kind === 'item' && layoutMode === 'grid' && drag.moved) {
      const current = itemsRef.current.find((item) => item.id === drag.id)
      if (!current) return
      const target = snapPoint(current.x, current.y)
      const result = placeGridItem(drag.origItems, drag.id, target)
      if (!result.ok) {
        setItems(drag.origItems)
        Taro.showToast({ title: '这个网格已占用，保留原位', icon: 'none' })
      } else {
        setItems(result.items)
      }
    }
  }

  const onGridCellClick = (index: number) => {
    if (!selectedId || selectedId === '__avatar__') {
      Taro.showToast({ title: '先点选卡面上的文字，再选择格子', icon: 'none' })
      return
    }
    const result = placeGridItem(itemsRef.current, selectedId, gridCellPoint(index))
    if (!result.ok) {
      Taro.showToast({ title: '这个网格已占用', icon: 'none' })
      return
    }
    setItems(result.items)
  }

  const validateLayout = (): boolean => {
    const issues = checkItemsOverflow(itemsRef.current, layoutMode, showPrefixes)
    setOverflowIds(issues)
    if (issues.length > 0) {
      Taro.showToast({ title: '有文字超出卡面边界，请先修正', icon: 'none' })
      return false
    }
    return true
  }

  const buildPayload = (): Partial<Profile> => {
    const base = profileToFields(profileRef.current, assetsRef.current)
    const oldContact = (type: string) => profileRef.current?.contacts?.find((c) => c.type === type)
    const contacts: ContactItem[] = (['phone', 'wechat', 'email'] as const)
      .filter((type) => !!base[type])
      .map((type) => ({
        type,
        value: base[type],
        visibility: (oldContact(type)?.visibility || 'public') as ContactVisibility,
      }))
    return {
      display_name: base.name || '未命名名片',
      title: base.role,
      company: base.org,
      bio: base.bio,
      avatar: profileRef.current?.avatar || assetsRef.current?.avatar || '',
      contacts,
      visibility: profileRef.current?.visibility || {
        display_name: 'public',
        title: 'public',
        company: 'public',
        bio: 'public',
        avatar: 'public',
      },
      share_fields: profileRef.current?.share_fields || ['name', 'role'],
      orientation,
      layout_mode: layoutMode,
      layout_preset: layoutPreset,
      theme_key: themeKey,
      surface_config: surfaceConfig,
      layout_items: itemsRef.current.map((item) => {
        const { moved, ...rest } = item
        return rest
      }),
      avatar_config: avatarConfig,
      show_prefixes: showPrefixes,
      back_art: backArt,
    }
  }

  const handleSave = async () => {
    if (!ready || saving || !validateLayout()) return
    setSaving(true)
    try {
      const payload = buildPayload()
      if (isNew) {
        const created = await createProfile({ ...payload, is_active: true })
        await activateProfile(created.profile_id)
      } else if (profileRef.current) {
        await updateProfile(profileRef.current.profile_id, payload)
      }
      setPreviewOpen(false)
      Taro.showToast({ title: '名片已保存', icon: 'success' })
      setTimeout(() => {
        if (isNew) {
          Taro.switchTab({ url: '/pages/profile/index' })
        } else {
          Taro.navigateBack({
            fail: () => Taro.switchTab({ url: '/pages/profile/index' }),
          })
        }
      }, 450)
    } catch {
      // 请求层已提示
    } finally {
      setSaving(false)
    }
  }

  const openPreview = () => {
    if (!validateLayout()) return
    setPreviewOpen(true)
  }

  const selectedItem = items.find((item) => item.id === selectedId)

  return (
    <ThemeRoot>
      <View className='card-editor'>
        <View className='card-editor__topbar pt-glass'>
          <View className='card-editor__modes'>
            {(['free', 'grid'] as const).map((mode) => (
              <View
                key={mode}
                className={`card-editor__mode ${layoutMode === mode ? 'card-editor__mode--active' : ''}`}
                onClick={() => handleModeChange(mode)}
              >
                {mode === 'free' ? '自由排版' : '网格排版'}
              </View>
            ))}
          </View>
          <View className='card-editor__orient'>
            {(['portrait', 'landscape'] as const).map((ori) => (
              <View
                key={ori}
                className={`card-editor__ori-btn ${orientation === ori ? 'card-editor__ori-btn--active' : ''}`}
                onClick={() => handleOrientationChange(ori)}
              >
                <PtIcon
                  name={ori === 'portrait' ? 'card-portrait' : 'card-landscape'}
                  size={28}
                  color={orientation === ori ? '#FFFFFF' : theme.vars['--supporting']}
                />
                <Text>{ori === 'portrait' ? '竖版' : '横版'}</Text>
              </View>
            ))}
          </View>
        </View>

        <View className='card-editor__stage-wrap'>
          <V7CardFace
            stageId={STAGE_ID}
            items={items}
            fields={fields}
            mode={layoutMode}
            orientation={orientation}
            themeKey={themeKey}
            surfaceConfig={surfaceConfig}
            avatarUrl={profileRef.current?.avatar || assetsRef.current?.avatar}
            avatarConfig={avatarConfig}
            showPrefixes={showPrefixes}
            selectedId={selectedId}
            overflowIds={overflowIds}
            editable
            showGrid
            onItemTouchStart={onItemTouchStart}
            onAvatarTouchStart={onAvatarTouchStart}
            onStageTouchStart={onStageTouchStart}
            onStageTouchMove={onStageTouchMove}
            onStageTouchEnd={onStageTouchEnd}
            onGridCellClick={onGridCellClick}
          />
          <Text className='card-editor__stage-tip'>
            {layoutMode === 'grid'
              ? '点选文字后轻点目标格，或直接拖动吸附；着色格已占用'
              : '按住文字块或头像拖动换位，点击选中后可调整属性'}
          </Text>
        </View>

        <View className='card-editor__panel pt-glass'>
          <View className='row--between'>
            <Text className='card-editor__panel-title'>排版母版</Text>
            {undoSnapshot && (
              <View className='card-editor__undo' onClick={handleUndoPreset}>
                <PtIcon name='back' size={24} color={theme.vars['--active']} />
                <Text>撤销重排</Text>
              </View>
            )}
          </View>
          <ScrollView className='card-editor__presets' scrollX enhanced showScrollbar={false}>
            <View className='card-editor__preset-track'>
              {LAYOUT_PRESETS.map((preset) => (
                <View
                  key={preset.key}
                  className={`card-editor__preset ${layoutPreset === preset.key ? 'card-editor__preset--active' : ''}`}
                  onClick={() => handlePresetChange(preset.key)}
                >
                  {preset.label}
                </View>
              ))}
            </View>
          </ScrollView>
        </View>

        <View className='card-editor__panel pt-glass'>
          <View className='row--between card-editor__panel-head' onClick={() => setAppearanceOpen((v) => !v)}>
            <Text className='card-editor__panel-title'>头像与表面</Text>
            <PtIcon name={appearanceOpen ? 'collapse' : 'expand'} size={30} color={theme.vars['--supporting']} />
          </View>
          {appearanceOpen && (
            <View className='card-editor__appearance'>
              <View className='row--between card-editor__control-row'>
                <Text className='card-editor__control-label'>显示头像</Text>
                <Switch
                  checked={avatarConfig.visible !== false}
                  color='#254876'
                  onChange={(e) =>
                    setAvatarConfig((prev) => ({ ...prev, visible: e.detail.value, position: prev.position === 'custom' ? 'tl' : prev.position }))
                  }
                />
              </View>
              <Text className='card-editor__sub-label'>头像位置{avatarConfig.position === 'custom' ? '（已自定义，可拖动）' : ''}</Text>
              <View className='card-editor__chips'>
                {AVATAR_POSITION_OPTIONS.map((opt) => (
                  <View
                    key={opt.value}
                    className={`card-editor__chip ${avatarConfig.position === opt.value ? 'card-editor__chip--active' : ''}`}
                    onClick={() => setAvatarConfig((prev) => ({ ...prev, visible: true, position: opt.value, x: undefined, y: undefined }))}
                  >
                    {opt.label}
                  </View>
                ))}
              </View>

              <Text className='card-editor__sub-label'>动态背景</Text>
              <View className='card-editor__theme-grid'>
                {V7_THEME_OPTIONS.map((t) => (
                  <View
                    key={t.key}
                    className={`card-editor__theme ${themeKey === t.key ? 'card-editor__theme--active' : ''}`}
                    onClick={() => setThemeKey(t.key)}
                  >
                    <View className='card-editor__theme-swatch' style={{ background: t.fallback }}>
                      {themeKey === t.key && (
                        <View className='card-editor__theme-check'>
                          <PtIcon name='confirm' size={22} color='#FFFFFF' />
                        </View>
                      )}
                    </View>
                    <Text className='card-editor__theme-name'>{t.name}</Text>
                  </View>
                ))}
              </View>

              <Text className='card-editor__sub-label'>表面风格</Text>
              <View className='card-editor__chips'>
                {([
                  { value: 'motion', label: '原始动态背景' },
                  { value: 'frosted', label: '动态磨砂' },
                ] as const).map((opt) => (
                  <View
                    key={opt.value}
                    className={`card-editor__chip ${surfaceStyle === opt.value ? 'card-editor__chip--active' : ''}`}
                    onClick={() => setSurfaceStyle(opt.value)}
                  >
                    {opt.label}
                  </View>
                ))}
              </View>
              <View className='card-editor__slider-row'>
                <Text className='card-editor__control-label'>表面强度</Text>
                <Slider
                  className='card-editor__slider'
                  min={0}
                  max={100}
                  step={1}
                  value={surfaceStrength}
                  showValue
                  activeColor='#254876'
                  backgroundColor='#D7E1E5'
                  onChange={(e) => setSurfaceStrength(e.detail.value)}
                />
              </View>
            </View>
          )}
        </View>

        <View className='card-editor__panel pt-glass'>
          <View className='row--between card-editor__panel-head'>
            <Text className='card-editor__panel-title'>字段与文字</Text>
            <View className='card-editor__add-text' onClick={handleAddText}>
              <PtIcon name='add' size={26} color={theme.vars['--active']} />
              <Text>新增文本框</Text>
            </View>
          </View>

          <View className='card-editor__field-list'>
            {items.map((item) => {
              const active = item.id === selectedId
              return (
                <View
                  key={item.id}
                  className={`card-editor__field ${active ? 'card-editor__field--active' : ''}`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <View className='row--between card-editor__field-head'>
                    <Text className='card-editor__field-name'>
                      {item.field ? CARD_FIELD_LABELS[item.field] || item.field : '自定义文本'}
                    </Text>
                    <View className='row card-editor__field-actions'>
                      <Text className='card-editor__field-vis'>上卡</Text>
                      <Switch
                        checked={!item.hidden}
                        color='#254876'
                        style={{ transform: 'scale(0.72)' }}
                        onChange={(e) => updateItem(item.id, { hidden: !e.detail.value })}
                      />
                    </View>
                  </View>
                  <Input
                    className='card-editor__field-input'
                    value={item.text ?? (item.field ? fields[item.field] || '' : '')}
                    maxlength={200}
                    onFocus={() => setSelectedId(item.id)}
                    onInput={(e) => updateItem(item.id, { text: e.detail.value })}
                  />
                  <View className='card-editor__field-meta'>
                    <View className='card-editor__stepper'>
                      <Text
                        className='card-editor__step-btn'
                        onClick={() => updateItem(item.id, { size: clampNumber(item.size - 2, 10, 40) })}
                      >
                        −
                      </Text>
                      <Text className='card-editor__step-val'>{item.size}px</Text>
                      <Text
                        className='card-editor__step-btn'
                        onClick={() => updateItem(item.id, { size: clampNumber(item.size + 2, 10, 40) })}
                      >
                        +
                      </Text>
                    </View>
                    {layoutMode === 'grid' && (
                      <View className='card-editor__spans'>
                        {[1, 2, 4].map((span) => (
                          <Text
                            key={span}
                            className={`card-editor__span ${getItemSpan(item) === span ? 'card-editor__span--active' : ''}`}
                            onClick={() => handleSpanChange(item, span)}
                          >
                            {span}格
                          </Text>
                        ))}
                      </View>
                    )}
                    {item.field === null && (
                      <Text
                        className='card-editor__remove-text'
                        onClick={() => {
                          setItems((list) => list.filter((entry) => entry.id !== item.id))
                          if (selectedId === item.id) setSelectedId(null)
                        }}
                      >
                        删除
                      </Text>
                    )}
                  </View>
                </View>
              )
            })}
          </View>

          <View className='row--between card-editor__control-row card-editor__prefix-row'>
            <Text className='card-editor__control-label'>显示字段前缀（如「微信：」）</Text>
            <Switch checked={showPrefixes} color='#254876' onChange={(e) => setShowPrefixes(e.detail.value)} />
          </View>
          {selectedItem && (
            <Text className='card-editor__selected-hint'>
              当前选中：{selectedItem.field ? CARD_FIELD_LABELS[selectedItem.field] : '自定义文本'}
            </Text>
          )}
        </View>

        <View className='card-editor__panel pt-glass'>
          <Text className='card-editor__panel-title'>背面作品</Text>
          <Text className='card-editor__desc'>上传代表作、个人标志或形象照，在名片背面展示</Text>
          <View className='card-editor__chips card-editor__back-types'>
            {([
              { value: 'portfolio', label: '代表作' },
              { value: 'logo', label: '个人标志' },
              { value: 'photo', label: '形象照' },
            ] as const).map((opt) => (
              <View
                key={opt.value}
                className={`card-editor__chip ${(backArt?.type || 'portfolio') === opt.value ? 'card-editor__chip--active' : ''}`}
                onClick={() =>
                  setBackArt((prev) => (prev ? { ...prev, type: opt.value } : prev))
                }
              >
                {opt.label}
              </View>
            ))}
          </View>
          {backArt?.media_url ? (
            <View className='card-editor__back-preview'>
              <Image className='card-editor__back-img' src={resolveMediaUrl(backArt.media_url)} mode='aspectFill' />
              <View className='card-editor__back-actions'>
                <Button className='card-editor__small-btn' disabled={uploadingBack} onClick={handleUploadBackArt}>
                  更换图片
                </Button>
                <Button className='card-editor__small-btn card-editor__small-btn--danger' onClick={() => setBackArt(null)}>
                  移除
                </Button>
              </View>
            </View>
          ) : (
            <Button className='card-editor__upload-btn' disabled={uploadingBack} onClick={handleUploadBackArt}>
              {uploadingBack ? '上传中…' : '上传背面作品'}
            </Button>
          )}
        </View>

        <View className='card-editor__footer-space' />
        <View className='card-editor__footer'>
          <Button className='card-editor__footer-btn card-editor__footer-btn--ghost' onClick={openTemplateDialog}>
            另存为模板
          </Button>
          <Button className='card-editor__footer-btn card-editor__footer-btn--ghost' onClick={openPreview}>
            预览
          </Button>
          <Button
            className='card-editor__footer-btn card-editor__footer-btn--primary'
            disabled={saving}
            onClick={handleSave}
          >
            {saving ? '保存中…' : '保存名片'}
          </Button>
        </View>

        {previewOpen && (
          <View className='card-editor__preview-mask'>
            <View className='card-editor__preview-body'>
              <View className='row--between card-editor__preview-head'>
                <Text className='card-editor__preview-title'>名片预览</Text>
                <Text className='card-editor__preview-status'>
                  {overflowIds.length ? '存在超界内容' : '版式检查通过'}
                </Text>
              </View>
              <V7CardFace
                items={items}
                fields={fields}
                mode={layoutMode}
                orientation={orientation}
                themeKey={themeKey}
                surfaceConfig={surfaceConfig}
                avatarUrl={profileRef.current?.avatar || assetsRef.current?.avatar}
                avatarConfig={avatarConfig}
                showPrefixes={showPrefixes}
                overflowIds={overflowIds}
              />
              <View className='card-editor__preview-actions'>
                <Button className='card-editor__preview-btn' onClick={() => setPreviewOpen(false)}>
                  返回排版
                </Button>
                <Button
                  className='card-editor__preview-btn card-editor__preview-btn--primary'
                  disabled={saving || overflowIds.length > 0}
                  onClick={handleSave}
                >
                  {saving ? '保存中…' : '保存名片'}
                </Button>
              </View>
            </View>
          </View>
        )}

        {templateDialogOpen && (
          <View className='card-editor__preview-mask' onClick={() => setTemplateDialogOpen(false)}>
            <View className='card-editor__dialog' onClick={(e) => e.stopPropagation()}>
              <Text className='card-editor__preview-title'>另存为模板</Text>
              <Text className='card-editor__dialog-desc'>保存当前母版、排版、背景与表面设置，可在名片夹「我的模板」中复用</Text>
              <Input
                className='card-editor__dialog-input'
                value={templateName}
                maxlength={40}
                placeholder='请输入模板名称'
                onInput={(e) => setTemplateName(e.detail.value)}
              />
              <View className='card-editor__preview-actions'>
                <Button className='card-editor__preview-btn' onClick={() => setTemplateDialogOpen(false)}>
                  取消
                </Button>
                <Button
                  className='card-editor__preview-btn card-editor__preview-btn--primary'
                  disabled={savingTemplate}
                  onClick={confirmSaveTemplate}
                >
                  {savingTemplate ? '保存中…' : '保存模板'}
                </Button>
              </View>
            </View>
          </View>
        )}
      </View>
    </ThemeRoot>
  )
}
