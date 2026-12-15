import { Button, Input, ScrollView, Switch, Text, Textarea, View } from '@tarojs/components'
import Taro, { useReady } from '@tarojs/taro'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getDesigns, getTemplates, runDesignPrecheck, saveDesign } from '@/api/design'
import { uploadImage } from '@/api/media'
import { getMyProfile, getProfiles } from '@/api/profile'
import { getIdentityAssets } from '@/api/user'
import type {
  Artwork,
  CardOrientation,
  FreeArtwork,
  GridArtwork,
  GridDirection,
  GridItem,
  GridMarker,
  IdentityAssets,
  PrecheckItem,
  Template,
} from '@/api/types'
import PtIcon, { IconName } from '@/components/PtIcon'
import ThemeRoot from '@/components/ThemeRoot'
import { resolveSkuUnitPrice, skuDescription, skuName } from '@/config/skus'
import { useProductSkus } from '@/hooks/useProductSkus'
import { requireAuth } from '@/utils/auth'
import { clampNumber } from '@/utils/cardLayout'
import {
  applyGridFormat,
  artworkDisplayName,
  cacheLocalDesign,
  computePlacement,
  defaultFontSize,
  defaultMarker,
  emptyGridArtwork,
  FIELD_LABELS,
  gridDims,
  hasMarkerIcon,
  hasPrecheckError,
  isGridArtwork,
  loadPrintRequirements,
  MARKER_LABELS,
  PRINT_FIELDS,
  PRINT_PALETTES,
  qrReserve,
  recommendPalette,
  rotateGridItems,
  seedGridItems,
  seedGridItemsFromProfile,
  TEMPLATE_SERIES,
} from '@/utils/printGrid'
import { formatYuan } from '@/utils/format'
import { getTemplatePreset } from '@/utils/templatePresets'
import FreeArtworkEditor, { defaultFreeArtwork } from './FreeArtworkEditor'
import GridCardView from './GridCardView'
import './index.scss'

type SideKey = 'front' | 'back'
type SheetKind = 'palette' | 'ai-layout' | 'preview' | 'order' | null

const FONT_SIZES = [10, 12, 14, 16, 18, 20]
const DEFAULT_TEMPLATE_STUB = { template_id: 1, category: 'business' as const, theme_tag: 'glass-day' }
const FIELD_ICON_MAP: Record<string, IconName> = {
  name: 'card-detail',
  role: 'field-role',
  org: 'field-organization',
  bio: 'field-bio',
  phone: 'contact-phone',
  email: 'contact-email',
  website: 'card-website',
  wechat: 'contact-wechat',
  douyin: 'contact-douyin',
  red: 'contact-xiaohongshu',
  avatar: 'nav-account',
  logo: 'card-logo',
  qr: 'workshop-qr',
}

function touchPoint(e: any) {
  const t = e.touches?.[0] || e.changedTouches?.[0] || e
  return { x: t.clientX ?? t.pageX ?? 0, y: t.clientY ?? t.pageY ?? 0 }
}

export default function WorkshopDesignerPage() {
  const { skus, allSkus, fallbackUnitPrice, isEnabled, isDelisted } = useProductSkus()
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<'grid' | 'free'>('grid')
  const [template, setTemplate] = useState<Template | null>(null)
  const [templateId, setTemplateId] = useState<number>(1)
  const [designId, setDesignId] = useState<number | ''>('')
  const [grid, setGrid] = useState<GridArtwork>(() => emptyGridArtwork())
  const [freeArtwork, setFreeArtwork] = useState<FreeArtwork | null>(null)
  const [assets, setAssets] = useState<IdentityAssets | null>(null)
  const [profileName, setProfileName] = useState('')

  const [side, setSide] = useState<SideKey>('front')
  const [selectedId, setSelectedId] = useState('name')
  const [direction, setDirection] = useState<GridDirection>('horizontal')
  const [span, setSpan] = useState(4)
  const [conflictCells, setConflictCells] = useState<number[]>([])
  const [targetCells, setTargetCells] = useState<number[]>([])
  const [targetInvalid, setTargetInvalid] = useState(false)

  const [sheet, setSheet] = useState<SheetKind>(null)
  const [pendingPalette, setPendingPalette] = useState(0)
  const [paletteTip, setPaletteTip] = useState('')
  const [aiRequest, setAiRequest] = useState('')
  const [precheckItems, setPrecheckItems] = useState<PrecheckItem[] | null>(null)
  const [previewSide, setPreviewSide] = useState<SideKey>('front')
  const [skuId, setSkuId] = useState('pvc-frost')
  const [qty, setQty] = useState(10)
  const [saving, setSaving] = useState(false)
  const [checking, setChecking] = useState(false)

  const itemsRef = useRef<GridItem[]>([])
  const stageRect = useRef({ left: 0, top: 0, width: 0, height: 0 })
  const dragRef = useRef<{ id: string; origItems: GridItem[]; moved: boolean } | null>(null)
  const targetIndexRef = useRef<number | null>(null)
  const conflictTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const currentItems = grid[side]
  itemsRef.current = currentItems
  const dims = gridDims(grid.orientation)
  const selectedItem = currentItems.find((item) => item.id === selectedId)
  const selectedIsImage = selectedId === 'avatar' || selectedId === 'logo'
  const selectedIsQr = selectedId === 'qr'
  const spanLimit = direction === 'horizontal' ? dims.cols : dims.rows
  const activeSpan = selectedItem
    ? direction === 'horizontal'
      ? selectedItem.w
      : selectedItem.h
    : Math.min(span, spanLimit)

  const measureStage = useCallback(() => {
    Taro.createSelectorQuery()
      .select('#print-grid-stage')
      .boundingClientRect()
      .exec((res) => {
        const r = res?.[0]
        if (r) stageRect.current = { left: r.left, top: r.top, width: r.width, height: r.height }
      })
  }, [])

  useReady(() => {
    setTimeout(measureStage, 200)
  })

  useEffect(() => {
    if (!requireAuth()) return
    let cancelled = false
    const params = Taro.getCurrentInstance().router?.params || {}
    const init = async () => {
      try {
        const [tpls, userAssets, profile] = await Promise.all([
          getTemplates(),
          getIdentityAssets().catch(() => null),
          getMyProfile().catch(() => null),
        ])
        if (cancelled) return
        setTemplate(tpls[0] || null)
        setAssets(userAssets)
        setProfileName(profile?.display_name || userAssets?.name || '碰头用户')

        if (params.designId) {
          const list = await getDesigns()
          if (cancelled) return
          const found = list.find((d) => String(d.design_id) === String(params.designId))
          if (!found) {
            Taro.showToast({ title: '未找到该设计稿，已新建草稿', icon: 'none' })
          } else {
            setDesignId(found.design_id)
            setTemplateId(found.template_id)
            if (isGridArtwork(found.artwork)) {
              setMode('grid')
              setGrid(found.artwork)
              setSelectedId(found.artwork.front[0]?.id || 'name')
            } else {
              setMode('free')
              setFreeArtwork(found.artwork)
            }
            setReady(true)
            if (params.preview === '1') {
              setTimeout(() => setSheet('preview'), 200)
            }
            return
          }
        }

        const seriesKey = params.series || 'minimal'
        const seriesTplId = TEMPLATE_SERIES.find((s) => s.key === seriesKey)?.templateId || 1
        setTemplateId(seriesTplId)
        const tpl = tpls.find((t) => t.template_id === seriesTplId) || tpls[0]
        if (tpl) setTemplate(tpl)

        if (params.fromProfile) {
          // 使用已有电子名片制卡：带入该名片的字段、覆盖文字、横竖版与相近印刷配色
          const cards = await getProfiles().catch(() => [])
          if (cancelled) return
          const sourceCard =
            cards.find((c) => String(c.profile_id) === String(params.fromProfile)) || profile
          if (sourceCard) {
            const seeded = seedGridItemsFromProfile(sourceCard, seriesKey, userAssets)
            const nextGrid = emptyGridArtwork(loadPrintRequirements(), seriesKey)
            nextGrid.orientation = seeded.orientation
            nextGrid.palette = seeded.palette
            nextGrid.front = seeded.items
            setAssets(seeded.assets)
            setProfileName(seeded.assets.name || '碰头用户')
            setGrid(nextGrid)
            setSelectedId(nextGrid.front[0]?.id || 'name')
            if (nextGrid.front[0]) {
              setDirection(nextGrid.front[0].direction)
              setSpan(nextGrid.front[0].w)
            }
            setReady(true)
            Taro.showToast({ title: `已带入「${seeded.assets.name || '电子名片'}」`, icon: 'none' })
            return
          }
        }

        const nextGrid = emptyGridArtwork(loadPrintRequirements(), seriesKey)
        nextGrid.front = seedGridItems(seriesKey, 'portrait', userAssets)
        setGrid(nextGrid)
        setSelectedId(nextGrid.front[0]?.id || 'name')
        if (nextGrid.front[0]) {
          setDirection(nextGrid.front[0].direction)
          setSpan(nextGrid.front[0].w)
        }
        setReady(true)
        if (params.mode === 'free') {
          const preset = getTemplatePreset(tpl || DEFAULT_TEMPLATE_STUB)
          setFreeArtwork(defaultFreeArtwork(profile?.display_name || userAssets?.name || '你的名字', profile?.title || userAssets?.role || '你的职位', preset))
          setMode('free')
        }
      } catch {
        // 请求层已提示
      }
    }
    init()
    return () => {
      cancelled = true
      if (conflictTimer.current) clearTimeout(conflictTimer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const artwork: Artwork = useMemo(
    () => (mode === 'grid' ? grid : freeArtwork || grid),
    [mode, grid, freeArtwork]
  )

  const selectedOrderSku = skus.find((s) => s.sku_id === skuId)
  const orderSkuInvalid = !skuId || isDelisted(skuId) || !selectedOrderSku
  const orderGoodsAmount = selectedOrderSku
    ? Math.round(resolveSkuUnitPrice(selectedOrderSku, fallbackUnitPrice) * qty * 100) / 100
    : null

  const flashConflict = (cells: number[]) => {
    setConflictCells(cells)
    if (conflictTimer.current) clearTimeout(conflictTimer.current)
    conflictTimer.current = setTimeout(() => setConflictCells([]), 1800)
  }

  const selectField = (id: string) => {
    setSelectedId(id)
    setConflictCells([])
    if (id === 'qr') {
      if (side !== 'back') setSide('back')
      const list = grid.back
      if (!list.some((item) => item.id === 'qr')) {
        const reserve = qrReserve(grid.orientation)
        const { cells, blocked } = computePlacement(list, 'back', grid.orientation, 'qr', reserve.start, reserve.w, reserve.h)
        if (!blocked) {
          setGrid((prev) => ({ ...prev, back: [...prev.back, { id: 'qr', cells, w: reserve.w, h: reserve.h, direction: 'horizontal' }] }))
        }
      }
      if (!grid.qr_image) chooseAndUploadImage('qr')
      return
    }
    const item = grid[side].find((entry) => entry.id === id)
    if (item) {
      setDirection(item.direction)
      setSpan(item.direction === 'horizontal' ? item.w : item.h)
    } else {
      setSpan((prev) => Math.min(prev, direction === 'horizontal' ? dims.cols : dims.rows))
    }
  }

  const placeSelectedAt = (index: number) => {
    if (!selectedId) {
      Taro.showToast({ title: '先从下方字段库选择内容，再点击目标格', icon: 'none' })
      return
    }
    const list = currentItems
    const existing = list.find((item) => item.id === selectedId)
    const dir = existing?.direction || direction
    const w = selectedIsQr ? qrReserve(grid.orientation).w : dir === 'horizontal' ? (existing?.w || Math.min(span, dims.cols)) : 1
    const h = selectedIsQr ? qrReserve(grid.orientation).h : dir === 'vertical' ? (existing?.h || Math.min(span, dims.rows)) : 1
    const start = selectedIsQr ? qrReserve(grid.orientation).start : index
    const { cells, blocked } = computePlacement(list, side, grid.orientation, selectedId, start, w, h)
    if (blocked) {
      flashConflict(cells.length ? cells : [start])
      Taro.showToast({ title: '位置冲突或超界，原来位置已保留', icon: 'none' })
      return
    }
    const nextItem: GridItem = {
      id: selectedId,
      cells,
      w,
      h,
      direction: dir,
      size: existing?.size || defaultFontSize(selectedId),
      marker: selectedId === 'name' ? 'plain' : existing?.marker || defaultMarker(selectedId),
      text: existing?.text,
      image: existing?.image,
      hidden: false,
    }
    setGrid((prev) => ({
      ...prev,
      [side]: [...prev[side].filter((item) => item.id !== selectedId), nextItem],
    }))
    setDirection(dir)
    setSpan(dir === 'horizontal' ? w : h)
    setConflictCells([])
  }

  const onStageTouchMove = (e: any) => {
    const drag = dragRef.current
    if (!drag) return
    const { width, height, left, top } = stageRect.current
    if (!width || !height) return
    const pt = touchPoint(e)
    const col = Math.floor(((pt.x - left) / width) * dims.cols)
    const row = Math.floor(((pt.y - top) / height) * dims.rows)
    if (col < 0 || col >= dims.cols || row < 0 || row >= dims.rows) return
    drag.moved = true
    const index = row * dims.cols + col
    const item = drag.origItems.find((entry) => entry.id === drag.id)
    if (!item || drag.id === 'qr') return
    targetIndexRef.current = index
    const { cells, blocked } = computePlacement(drag.origItems, side, grid.orientation, drag.id, index, item.w, item.h)
    setTargetCells(cells.length ? cells : [index])
    setTargetInvalid(blocked)
  }

  const onStageTouchEnd = () => {
    const drag = dragRef.current
    const targetIndex = targetIndexRef.current
    dragRef.current = null
    targetIndexRef.current = null
    setTargetCells([])
    setTargetInvalid(false)
    if (!drag?.moved) return
    const item = drag.origItems.find((entry) => entry.id === drag.id)
    if (!item) return
    const list = drag.origItems
    const index = targetIndex ?? item.cells[0]
    const { cells, blocked } = computePlacement(list, side, grid.orientation, drag.id, index, item.w, item.h)
    if (blocked) {
      setGrid((prev) => ({ ...prev, [side]: list }))
      flashConflict(cells.length ? cells : [index])
      Taro.showToast({ title: '位置冲突或超界，原来位置已保留', icon: 'none' })
    } else {
      setGrid((prev) => ({
        ...prev,
        [side]: list.map((entry) => (entry.id === drag.id ? { ...entry, cells, hidden: false } : entry)),
      }))
    }
  }

  const changeOrientation = (next: CardOrientation) => {
    if (next === grid.orientation) return
    setGrid((prev) => ({
      ...prev,
      orientation: next,
      front: rotateGridItems(prev.front, prev.orientation, next),
      back: rotateGridItems(prev.back, prev.orientation, next),
    }))
    const nextDims = gridDims(next)
    setSpan((prev) => Math.min(prev, direction === 'horizontal' ? nextDims.cols : nextDims.rows))
    setConflictCells([])
    setTimeout(measureStage, 200)
  }

  const changeDirection = (next: GridDirection) => {
    setDirection(next)
    const nextSpan = Math.min(activeSpan, next === 'horizontal' ? dims.cols : dims.rows)
    setSpan(nextSpan)
    if (!selectedItem || selectedIsQr) return
    const res = applyGridFormat(currentItems, side, grid.orientation, selectedId, next, nextSpan)
    if (!res.ok) {
      flashConflict(res.conflict)
      Taro.showToast({ title: '尺寸或方向有冲突，保留上一有效设置', icon: 'none' })
      return
    }
    setGrid((prev) => ({ ...prev, [side]: res.items }))
    setConflictCells([])
  }

  const changeSpan = (nextSpan: number) => {
    setSpan(nextSpan)
    if (!selectedItem || selectedIsQr) return
    const res = applyGridFormat(currentItems, side, grid.orientation, selectedId, direction, nextSpan)
    if (!res.ok) {
      flashConflict(res.conflict)
      Taro.showToast({ title: '尺寸或方向有冲突，保留上一有效设置', icon: 'none' })
      return
    }
    setGrid((prev) => ({ ...prev, [side]: res.items }))
    setConflictCells([])
  }

  const updateSelected = (patch: Partial<GridItem>) => {
    if (!selectedItem) return
    setGrid((prev) => ({
      ...prev,
      [side]: prev[side].map((item) => (item.id === selectedId ? { ...item, ...patch } : item)),
    }))
  }

  const removeSelected = () => {
    if (!selectedId) return
    setGrid((prev) => ({ ...prev, [side]: prev[side].filter((item) => item.id !== selectedId) }))
    setSelectedId('')
  }

  const cycleField = (step: number) => {
    const visible = currentItems.filter((item) => !item.hidden)
    if (!visible.length) return
    const idx = visible.findIndex((item) => item.id === selectedId)
    const next = visible[(idx < 0 ? 0 : (idx + step + visible.length) % visible.length)]
    selectField(next.id)
  }

  const chooseAndUploadImage = async (target: 'qr' | 'avatar' | 'logo') => {
    let filePath = ''
    try {
      const res = await Taro.chooseImage({ count: 1, sizeType: ['compressed'] })
      filePath = res.tempFilePaths[0]
    } catch {
      return
    }
    Taro.showLoading({ title: '上传图片中…' })
    try {
      const { url } = await uploadImage(filePath, target === 'qr' ? 'wechat_qr' : target)
      if (target === 'qr') {
        setGrid((prev) => ({ ...prev, qr_image: url }))
      } else {
        setGrid((prev) => ({
          ...prev,
          [side]: prev[side].map((item) => (item.id === target ? { ...item, image: url } : item)),
        }))
      }
      Taro.showToast({ title: '图片已上传', icon: 'success' })
    } finally {
      Taro.hideLoading()
    }
  }

  const handleModeChange = (nextMode: 'grid' | 'free') => {
    if (nextMode === mode) return
    if (nextMode === 'free' && !freeArtwork) {
      const tpl = template
      const preset = getTemplatePreset(tpl || DEFAULT_TEMPLATE_STUB)
      setFreeArtwork(defaultFreeArtwork(profileName, assets?.role || '你的职位', preset))
    }
    setMode(nextMode)
  }

  const buildCurrentArtwork = (): Artwork => artwork

  const handleSave = async (silent = false): Promise<number | ''> => {
    const payload = buildCurrentArtwork()
    setSaving(true)
    try {
      const saved = await saveDesign({
        design_id: designId || undefined,
        template_id: templateId,
        artwork: payload,
      })
      setDesignId(saved.design_id)
      cacheLocalDesign(saved)
      if (!silent) Taro.showToast({ title: '设计已保存', icon: 'success' })
      return saved.design_id
    } catch {
      return ''
    } finally {
      setSaving(false)
    }
  }

  const openPreview = async () => {
    setChecking(true)
    try {
      const items = await runDesignPrecheck(buildCurrentArtwork(), assets)
      setPrecheckItems(items)
      setPreviewSide('front')
      setSheet('preview')
    } finally {
      setChecking(false)
    }
  }

  const handleAiLayout = () => {
    const req = aiRequest.trim()
    if (!req) {
      Taro.showToast({ title: '请先描述这张卡的用途', icon: 'none' })
      return
    }
    const keys = ['name', ...PRINT_FIELDS.map((f) => f.id).filter((id) => id !== 'name' && id !== 'qr' && req.includes(FIELD_LABELS[id]))]
    const seeded = seedGridItems(grid.template_series || 'minimal', grid.orientation, assets).filter((item) =>
      keys.includes(item.id)
    )
    if (!seeded.length) {
      Taro.showToast({ title: '未匹配到可用字段，请补充需求', icon: 'none' })
      return
    }
    setGrid((prev) => ({ ...prev, front: seeded }))
    setSide('front')
    setSheet(null)
    Taro.showToast({ title: '已应用排版建议', icon: 'success' })
  }

  const previewItems = precheckItems || []
  const blockedByError = hasPrecheckError(previewItems)
  const currentAssetText =
    selectedId && assets && selectedId in assets
      ? String(assets[selectedId as keyof IdentityAssets] || '')
      : ''

  return (
    <ThemeRoot>
      <View className='designer'>
        <View className='designer__topbar pt-glass'>
          <View className='designer__modes'>
            {(['grid', 'free'] as const).map((m) => (
              <View
                key={m}
                className={`designer__mode ${mode === m ? 'designer__mode--active' : ''}`}
                onClick={() => handleModeChange(m)}
              >
                {m === 'grid' ? '网格排版' : '自由排版'}
              </View>
            ))}
          </View>
          {mode === 'grid' && (
            <View className='designer__ori-group'>
              {(['portrait', 'landscape'] as const).map((ori) => (
                <View
                  key={ori}
                  className={`designer__ori ${grid.orientation === ori ? 'designer__ori--active' : ''}`}
                  onClick={() => changeOrientation(ori)}
                >
                  <PtIcon name={ori === 'portrait' ? 'card-portrait' : 'card-landscape'} size={26} color={grid.orientation === ori ? '#FFFFFF' : 'var(--supporting)'} />
                  <Text>{ori === 'portrait' ? '竖版' : '横版'}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {mode === 'grid' ? (
          <>
            <View className='designer__side-bar'>
              <View
                className={`designer__side-pill ${side === 'front' ? 'designer__side-pill--active' : ''}`}
                onClick={() => { setSide('front'); setConflictCells([]) }}
              >
                正面
              </View>
              <View
                className={`designer__side-pill ${side === 'back' ? 'designer__side-pill--active' : ''}`}
                onClick={() => { setSide('back'); setConflictCells([]) }}
              >
                背面
              </View>
              <View className='designer__palette-btn' onClick={() => { setPendingPalette(grid.palette); setPaletteTip(''); setSheet('palette') }}>
                <PtIcon name='workshop-color' size={28} color='var(--cta)' />
                <Text>{PRINT_PALETTES[grid.palette].name}</Text>
              </View>
            </View>

            <View className='designer__stage' onTouchMove={onStageTouchMove} onTouchEnd={onStageTouchEnd} onTouchCancel={onStageTouchEnd}>
              <GridCardView
                artwork={grid}
                side={side}
                assets={assets}
                selectedId={selectedId}
                conflictCells={conflictCells}
                targetCells={targetCells}
                targetInvalid={targetInvalid}
                editable
                onCellClick={placeSelectedAt}
                onItemClick={selectField}
                onItemTouchStart={(e, item) => {
                  measureStage()
                  setSelectedId(item.id)
                  dragRef.current = { id: item.id, origItems: itemsRef.current, moved: false }
                }}
              />
            </View>

            <View className='designer__panel pt-glass'>
              <View className='row--between designer__panel-head'>
                <Text className='designer__panel-title'>字段库（{side === 'front' ? '正面' : '背面'}）</Text>
                <View className='designer__ai-link' onClick={() => setSheet('ai-layout')}>
                  <PtIcon name='workshop-ai' size={24} color='var(--cta)' />
                  <Text>AI 排版建议</Text>
                </View>
              </View>
              <ScrollView scrollX className='designer__field-scroll' enhanced showScrollbar={false}>
                <View className='designer__field-track'>
                  {PRINT_FIELDS.map((field) => {
                    const onCard = currentItems.some((item) => item.id === field.id)
                    const isActive = selectedId === field.id
                    return (
                      <View
                        key={field.id}
                        className={`designer__field-chip ${isActive ? 'designer__field-chip--active' : ''} ${onCard ? 'designer__field-chip--on' : ''}`}
                        onClick={() => selectField(field.id)}
                      >
                        <PtIcon name={FIELD_ICON_MAP[field.id]} size={28} color={isActive ? '#FFFFFF' : 'var(--supporting)'} />
                        <Text>{field.label}</Text>
                      </View>
                    )
                  })}
                </View>
              </ScrollView>

              <View className='designer__cycle'>
                <Text className='designer__cycle-btn' onClick={() => cycleField(-1)}>← 上一项</Text>
                <Text className='designer__cycle-current'>{selectedId ? FIELD_LABELS[selectedId] : '未选择字段'}</Text>
                <Text className='designer__cycle-btn' onClick={() => cycleField(1)}>下一项 →</Text>
              </View>

              {selectedId && (
                <View className='designer__format'>
                  <View className='designer__format-row'>
                    <Text className='designer__format-label'>方向</Text>
                    {(['horizontal', 'vertical'] as const).map((dir) => (
                      <View
                        key={dir}
                        className={`designer__chip ${direction === dir ? 'designer__chip--active' : ''} ${selectedIsQr ? 'designer__chip--disabled' : ''}`}
                        onClick={() => !selectedIsQr && changeDirection(dir)}
                      >
                        {dir === 'horizontal' ? '横排' : '竖排'}
                      </View>
                    ))}
                    <View className='designer__remove' onClick={removeSelected}>移除</View>
                  </View>

                  {!selectedIsQr && !selectedIsImage && (
                    <>
                      <View className='designer__format-row designer__format-row--wrap'>
                        <Text className='designer__format-label'>占格</Text>
                        {Array.from({ length: spanLimit }, (_, i) => i + 1).map((n) => (
                          <View
                            key={n}
                            className={`designer__chip ${activeSpan === n ? 'designer__chip--active' : ''}`}
                            onClick={() => changeSpan(n)}
                          >
                            {direction === 'horizontal' ? `1×${n}` : `${n}×1`}{n === spanLimit ? '·满' : ''}
                          </View>
                        ))}
                      </View>

                      <View className='designer__format-row designer__format-row--wrap'>
                        <Text className='designer__format-label'>字号</Text>
                        {FONT_SIZES.map((size) => (
                          <View
                            key={size}
                            className={`designer__chip ${(selectedItem?.size || defaultFontSize(selectedId)) === size ? 'designer__chip--active' : ''}`}
                            onClick={() => updateSelected({ size })}
                          >
                            {size}px
                          </View>
                        ))}
                      </View>

                      <View className='designer__format-row designer__format-row--wrap'>
                        <Text className='designer__format-label'>标记</Text>
                        {(['icon', 'prefix', 'plain'] as GridMarker[])
                          .filter((m) => (selectedId === 'name' ? m === 'plain' : m !== 'icon' || hasMarkerIcon(selectedId)))
                          .map((m) => (
                            <View
                              key={m}
                              className={`designer__chip ${(selectedId === 'name' ? 'plain' : selectedItem?.marker || defaultMarker(selectedId)) === m ? 'designer__chip--active' : ''}`}
                              onClick={() => updateSelected({ marker: m })}
                            >
                              {MARKER_LABELS[m]}
                            </View>
                          ))}
                      </View>

                      <Input
                        className='designer__text-input'
                        placeholder={currentAssetText ? `默认读取：${currentAssetText}` : `填写${FIELD_LABELS[selectedId]}（可选）`}
                        value={selectedItem?.text ?? ''}
                        onInput={(e) => updateSelected({ text: e.detail.value })}
                      />
                    </>
                  )}

                  {selectedIsQr && (
                    <View className='designer__upload-box'>
                      <Text className='designer__upload-tip'>
                        {grid.qr_image ? '已上传真实微信码图片，点击可更换' : '请上传真实微信二维码图片（固定预留区）'}
                      </Text>
                      <Button className='btn btn--ghost designer__upload-btn' onClick={() => chooseAndUploadImage('qr')}>
                        {grid.qr_image ? '更换微信码' : '上传微信码'}
                      </Button>
                    </View>
                  )}

                  {selectedIsImage && (
                    <View className='designer__upload-box'>
                      <Button className='btn btn--ghost designer__upload-btn' onClick={() => chooseAndUploadImage(selectedId as 'avatar' | 'logo')}>
                        上传{FIELD_LABELS[selectedId]}
                      </Button>
                    </View>
                  )}

                  <View className='row--between designer__visible-row'>
                    <Text className='designer__format-label'>在卡片显示</Text>
                    <Switch
                      checked={!selectedItem?.hidden}
                      color='#254876'
                      onChange={(e) => updateSelected({ hidden: !e.detail.value })}
                    />
                  </View>
                </View>
              )}
            </View>

            <View className='designer__panel pt-glass'>
              <View className='row--between designer__panel-head' onClick={() => { setPendingPalette(grid.palette); setSheet('palette') }}>
                <Text className='designer__panel-title'>颜色台 · NFC 贴纸</Text>
                <Text className='designer__ai-link'>{PRINT_PALETTES[grid.palette].name} ›</Text>
              </View>
              <View className='row--between designer__visible-row'>
                <Text className='designer__format-label'>显示 NFC 贴纸示意</Text>
                <Switch
                  checked={grid.show_nfc_sticker}
                  color='#254876'
                  onChange={(e) => setGrid((prev) => ({ ...prev, show_nfc_sticker: e.detail.value }))}
                />
              </View>
            </View>
          </>
        ) : (
          freeArtwork && (
            <FreeArtworkEditor
              artwork={freeArtwork}
              template={template}
              profileName={profileName}
              onChange={setFreeArtwork}
            />
          )
        )}

        <View className='designer__actions'>
          <Button className='btn btn--ghost designer__action-btn' disabled={saving} onClick={() => handleSave()}>
            {saving ? '保存中…' : '保存草稿'}
          </Button>
          <Button className='pt-btn-primary designer__action-btn' disabled={checking} onClick={openPreview}>
            预览与预检
          </Button>
        </View>
      </View>

      {sheet && (
        <View className='designer__modal-mask' onClick={() => setSheet(null)}>
          <View className='designer__sheet' onClick={(e) => e.stopPropagation()}>
            <View className='designer__sheet-head'>
              <Text className='designer__sheet-title'>
                {sheet === 'palette' && '颜色台 · 10 套预设'}
                {sheet === 'ai-layout' && 'AI 排版建议 · 本地演示'}
                {sheet === 'preview' && '实体预览与预检'}
                {sheet === 'order' && '选择材质与数量'}
              </Text>
              <Text className='designer__sheet-close' onClick={() => setSheet(null)}>关闭</Text>
            </View>

            <ScrollView scrollY className='designer__sheet-body'>
              {sheet === 'palette' && (
                <View>
                  <Text className='designer__sheet-hint'>第一色为卡底色，第二色为文字色，第三色为强调色（可预览为 NFC 贴纸）。</Text>
                  <View className='designer__palette-grid'>
                    {PRINT_PALETTES.map((p, idx) => (
                      <View
                        key={p.name}
                        className={`designer__palette-item ${pendingPalette === idx ? 'designer__palette-item--active' : ''}`}
                        onClick={() => { setPendingPalette(idx); setPaletteTip('') }}
                      >
                        <View className='designer__palette-paper' style={{ background: p.paper, color: p.ink }}>
                          Aa
                        </View>
                        <View className='designer__palette-meta'>
                          <Text>{p.name}</Text>
                          <View className='designer__palette-dots'>
                            {[p.paper, p.ink, p.accent].map((c) => (
                              <View key={c} className='designer__palette-dot' style={{ background: c }} />
                            ))}
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                  <View className='designer__palette-preview' style={{ background: PRINT_PALETTES[pendingPalette].paper, color: PRINT_PALETTES[pendingPalette].ink }}>
                    <Text>卡底与文字预览 · <Text className='designer__palette-preview-name'>{profileName}</Text></Text>
                    <View className='designer__palette-sticker' style={{ background: PRINT_PALETTES[pendingPalette].accent }}>NFC 贴纸示意</View>
                  </View>
                  {!!paletteTip && <Text className='designer__palette-tip'>{paletteTip}</Text>}
                  <View className='designer__palette-tools'>
                    <Button className='btn btn--ghost designer__tool-btn' onClick={() => setGrid((prev) => ({ ...prev, show_nfc_sticker: !prev.show_nfc_sticker }))}>
                      {grid.show_nfc_sticker ? '隐藏 NFC 贴纸示意' : '显示 NFC 贴纸示意'}
                    </Button>
                    <Button
                      className='btn btn--ghost designer__tool-btn'
                      onClick={() => {
                        const rec = recommendPalette(grid.requirements, assets)
                        setPendingPalette(rec.index)
                        setPaletteTip(`AI 推荐：${rec.reason}（本地规则演示）`)
                      }}
                    >
                      AI 推荐配色
                    </Button>
                  </View>
                  <Button
                    className='pt-btn-primary'
                    onClick={() => { setGrid((prev) => ({ ...prev, palette: pendingPalette })); setSheet(null) }}
                  >
                    应用配色
                  </Button>
                </View>
              )}

              {sheet === 'ai-layout' && (
                <View>
                  <Text className='designer__sheet-hint'>描述使用场景与想突出的平台，本地规则会生成正面排版建议。</Text>
                  <Textarea
                    className='designer__ai-textarea'
                    placeholder='例如：创意市集，突出小红书，微信二维码放背面'
                    value={aiRequest}
                    onInput={(e) => setAiRequest(e.detail.value)}
                  />
                  <Button className='pt-btn-primary' onClick={handleAiLayout}>应用到正面</Button>
                </View>
              )}

              {sheet === 'preview' && (
                <View>
                  <View className='designer__side-bar designer__side-bar--center'>
                    <View className={`designer__side-pill ${previewSide === 'front' ? 'designer__side-pill--active' : ''}`} onClick={() => setPreviewSide('front')}>正面</View>
                    <View className={`designer__side-pill ${previewSide === 'back' ? 'designer__side-pill--active' : ''}`} onClick={() => setPreviewSide('back')}>背面</View>
                  </View>
                  <View className='designer__preview-stage'>
                    {isGridArtwork(artwork) ? (
                      <GridCardView artwork={artwork} side={previewSide} assets={assets} stageId='print-grid-preview' />
                    ) : (
                      <Text className='designer__sheet-hint'>自由图层设计稿（{artworkDisplayName(artwork)}），请返回编辑器查看画布。</Text>
                    )}
                  </View>
                  {grid.requirements.use && (
                    <View className='designer__req-note'>用途：{grid.requirements.use} · 预算：{grid.requirements.budget || '未填'} · 纸张：{grid.requirements.paper}</View>
                  )}
                  <View className='designer__precheck-list'>
                    {previewItems.map((item, idx) => {
                      const isOk = item.level === 'ok' || item.level === 'pass'
                      return (
                        <View key={idx} className={`designer__check designer__check--${isOk ? 'ok' : item.level}`}>
                          <Text className='designer__check-badge'>{isOk ? '通过' : item.level === 'warning' ? '提醒' : '拦截'}</Text>
                          <View className='designer__check-body'>
                            <Text className='designer__check-item'>{item.item}</Text>
                            <Text className='designer__check-msg'>{item.message}</Text>
                          </View>
                        </View>
                      )
                    })}
                  </View>
                  {blockedByError && (
                    <Text className='designer__blocked-tip'>存在红色拦截项，请返回编辑修复后再下单。</Text>
                  )}
                  <Button
                    className={`pt-btn-primary ${blockedByError ? 'btn--disabled' : ''}`}
                    disabled={blockedByError}
                    onClick={async () => {
                      const id = await handleSave(true)
                      if (!id) return
                      if (!isEnabled(skuId)) {
                        setSkuId(skus.some((s) => s.sku_id === 'pvc-frost') ? 'pvc-frost' : skus[0]?.sku_id || '')
                      }
                      setSheet('order')
                    }}
                  >
                    保存并准备下单
                  </Button>
                </View>
              )}

              {sheet === 'order' && (
                <View>
                  <View className='designer__order-skus'>
                    {!!skuId && !isEnabled(skuId) && (
                      <View className='designer__order-sku designer__order-sku--active designer__order-sku--delisted'>
                        <View className='designer__order-sku-name-row'>
                          <Text className='designer__order-sku-name'>{skuName(skuId, allSkus)}</Text>
                          <Text className='designer__order-sku-tag'>已下架</Text>
                        </View>
                        <Text className='designer__order-sku-desc'>该材质已下架或暂不可选，请重新选择上架材质</Text>
                      </View>
                    )}
                    {skus.map((s) => (
                      <View
                        key={s.sku_id}
                        className={`designer__order-sku ${skuId === s.sku_id ? 'designer__order-sku--active' : ''}`}
                        onClick={() => setSkuId(s.sku_id)}
                      >
                        <Text className='designer__order-sku-name'>{s.name}</Text>
                        {!!skuDescription(s) && (
                          <Text className='designer__order-sku-desc'>{skuDescription(s)}</Text>
                        )}
                        <Text className='designer__order-sku-price'>
                          ¥{formatYuan(resolveSkuUnitPrice(s, fallbackUnitPrice))}/张
                        </Text>
                      </View>
                    ))}
                  </View>
                  <View className='row--between designer__order-qty'>
                    <Text>数量（1–9999）</Text>
                    <View className='row'>
                      <Button className='btn btn--ghost designer__qty-btn' onClick={() => setQty(Math.max(1, qty - 1))}>-</Button>
                      <Input
                        className='designer__qty-input'
                        type='number'
                        value={String(qty)}
                        onInput={(e) => setQty(clampNumber(Number(e.detail.value) || 1, 1, 9999))}
                      />
                      <Button className='btn btn--ghost designer__qty-btn' onClick={() => setQty(Math.min(9999, qty + 1))}>+</Button>
                    </View>
                  </View>
                  {orderGoodsAmount !== null && (
                    <Text className='designer__order-estimate'>
                      预估商品金额 ¥{formatYuan(orderGoodsAmount)}，实际金额以服务端结算为准
                    </Text>
                  )}
                  <Button
                    className={`pt-btn-primary ${orderSkuInvalid ? 'btn--disabled' : ''}`}
                    disabled={orderSkuInvalid}
                    onClick={() => {
                      if (orderSkuInvalid) {
                        Taro.showToast({ title: '请重新选择上架材质', icon: 'none' })
                        return
                      }
                      Taro.navigateTo({
                        url: `/pages/order-confirm/index?designId=${designId}&templateId=${templateId}&sku=${skuId}&qty=${qty}`,
                      })
                    }}
                  >
                    {orderSkuInvalid ? '请重新选择上架材质' : '去填写收货地址'}
                  </Button>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      )}
    </ThemeRoot>
  )
}
