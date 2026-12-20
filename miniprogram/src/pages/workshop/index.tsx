import { Button, Input, ScrollView, Text, Textarea, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getDesigns, runDesignPrecheck } from '@/api/design'
import { getOrders } from '@/api/order'
import { getProfiles } from '@/api/profile'
import type { Design, GridArtwork, IdentityAssets, Order, PrintRequirements, Profile } from '@/api/types'
import ArtworkThumb from '@/components/ArtworkThumb'
import PtIcon from '@/components/PtIcon'
import StatusTag from '@/components/StatusTag'
import ThemeRoot from '@/components/ThemeRoot'
import V7CardFace from '@/components/V7CardFace'
import { syncTabBarSelected } from '@/custom-tab-bar/tabs'
import { requireAuth } from '@/utils/auth'
import { ensureLayoutItems, profileToFields } from '@/utils/cardLayout'
import { formatTime, formatYuan, orderStatusClass, orderStatusText } from '@/utils/format'
import {
  DEFAULT_REQUIREMENTS,
  emptyGridArtwork,
  hasPrecheckError,
  isGridArtwork,
  loadPrintRequirements,
  mergeDesignLists,
  PAPER_OPTIONS,
  PRINT_PALETTES,
  readLocalDesigns,
  savePrintRequirements,
  seedGridItems,
  TEMPLATE_SERIES,
  TemplateSeries,
} from '@/utils/printGrid'
import { getIdentityAssets } from '@/api/user'
import { resolveSkuUnitPrice, skuDescription, skuName } from '@/config/skus'
import { useProductSkus } from '@/hooks/useProductSkus'
import GridCardView from '@/pages/workshop-designer/GridCardView'
import './index.scss'

type SheetKind = 'tutorial' | 'service' | 'order' | 'pick-profile' | 'preview-series' | null
type ServiceKind = 'ai' | 'designer' | 'skill'

const SERVICE_COPY: Record<ServiceKind, { title: string; desc: string; memberOnly?: boolean }> = {
  ai: {
    title: 'AI 抽卡／设计',
    desc: '填写用途与偏好后，可由 AI 辅助生成排版与配色建议；选定后可继续进入网格或自由编辑器微调，提交印刷前再次确认用途。',
  },
  designer: {
    title: '联系设计师',
    desc: '可请设计师协助排版或处理预检问题。先保存你的印刷需求（选填），企业微信、客服或站内工单通道接入中。',
  },
  skill: {
    title: '使用名片设计 Skill',
    desc: '会员可使用名片设计 Skill，通过可复用 Skill 自动完成排版与配色。托管／安装位置与会员规则以正式开通页为准。',
    memberOnly: true,
  },
}

const SAMPLE_ASSETS: IdentityAssets = {
  name: '林岚蓝',
  role: '产品设计师',
  org: '碰头工作室',
  bio: '',
  phone: '138 0000 0000',
  wechat: 'pengtou_demo',
  email: 'hello@pengtou.cn',
  douyin: '',
  red: '',
  website: '',
  avatar: '',
  brand_logo: '',
}

export default function WorkshopPage() {
  const { skus, allSkus, fallbackUnitPrice, reload: reloadSkus, isEnabled, isDelisted } =
    useProductSkus()
  const [requirements, setRequirements] = useState<PrintRequirements>(DEFAULT_REQUIREMENTS)
  const [draftReq, setDraftReq] = useState<PrintRequirements>(DEFAULT_REQUIREMENTS)
  const [assets, setAssets] = useState<IdentityAssets | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [sheet, setSheet] = useState<SheetKind>(null)
  const [serviceKind, setServiceKind] = useState<ServiceKind>('designer')
  const [previewSeries, setPreviewSeries] = useState<TemplateSeries | null>(null)
  const [designs, setDesigns] = useState<Design[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [orderDesign, setOrderDesign] = useState<Design | null>(null)
  const [skuId, setSkuId] = useState('pvc-frost')
  const [qty, setQty] = useState(10)
  const [checkingOrder, setCheckingOrder] = useState(false)

  const loadData = async () => {
    const [remoteDesigns, orderPage, myProfiles, myAssets] = await Promise.all([
      getDesigns(),
      getOrders(1, 50).catch(() => ({ list: [], total: 0, page: 1, size: 50 })),
      getProfiles().catch(() => []),
      getIdentityAssets().catch(() => null),
      reloadSkus(),
    ])
    setDesigns(mergeDesignLists(remoteDesigns, readLocalDesigns()))
    setOrders(orderPage.list)
    setProfiles(myProfiles)
    setAssets(myAssets)
  }

  useDidShow(() => {
    syncTabBarSelected(2)
    const saved = loadPrintRequirements()
    setRequirements(saved)
    setDraftReq(saved)
    if (!requireAuth()) return
    loadData()
  })

  const previewAssets: IdentityAssets = {
    ...SAMPLE_ASSETS,
    ...(assets || {}),
    name: assets?.name || SAMPLE_ASSETS.name,
    role: assets?.role || SAMPLE_ASSETS.role,
    org: assets?.org || SAMPLE_ASSETS.org,
  }

  const buildSeriesArtwork = (series: TemplateSeries): GridArtwork => {
    const aw = emptyGridArtwork(requirements, series.key)
    aw.front = seedGridItems(series.key, 'portrait', previewAssets)
    return aw
  }

  const goSeries = (series: TemplateSeries) => {
    setSheet(null)
    setPreviewSeries(null)
    Taro.navigateTo({
      url: `/pages/workshop-designer/index?new=1&mode=grid&series=${encodeURIComponent(series.key)}`,
    })
  }

  const goFromProfile = (card: Profile) => {
    setSheet(null)
    Taro.navigateTo({
      url: `/pages/workshop-designer/index?new=1&mode=grid&fromProfile=${card.profile_id}`,
    })
  }

  const editDesign = (design: Design) => {
    Taro.navigateTo({ url: `/pages/workshop-designer/index?designId=${design.design_id}` })
  }

  const openQuickOrder = (design: Design) => {
    setOrderDesign(design)
    setSkuId(skus.some((s) => s.sku_id === 'pvc-frost') ? 'pvc-frost' : skus[0]?.sku_id || 'pvc-frost')
    setQty(10)
    setSheet('order')
  }

  const selectedQuickSku = skus.find((s) => s.sku_id === skuId)
  const quickOrderInvalid = !skuId || isDelisted(skuId) || !selectedQuickSku
  const quickOrderAmount = selectedQuickSku
    ? Math.round(resolveSkuUnitPrice(selectedQuickSku, fallbackUnitPrice) * qty * 100) / 100
    : null

  const confirmQuickOrder = async () => {
    if (!orderDesign || checkingOrder) return
    if (quickOrderInvalid) {
      Taro.showToast({ title: '请重新选择上架材质', icon: 'none' })
      return
    }
    setCheckingOrder(true)
    try {
      const items = await runDesignPrecheck(orderDesign.artwork)
      if (hasPrecheckError(items)) {
        Taro.showToast({ title: '预检未通过，请先进入编辑器修复', icon: 'none' })
        setTimeout(() => {
          setSheet(null)
          Taro.navigateTo({
            url: `/pages/workshop-designer/index?designId=${orderDesign.design_id}&preview=1`,
          })
        }, 500)
        return
      }
      setSheet(null)
      Taro.navigateTo({
        url: `/pages/order-confirm/index?designId=${orderDesign.design_id}&templateId=${orderDesign.template_id}&sku=${skuId}&qty=${qty}`,
      })
    } finally {
      setCheckingOrder(false)
    }
  }

  const openService = (kind: ServiceKind) => {
    setServiceKind(kind)
    setDraftReq(requirements)
    setSheet('service')
  }

  const confirmNeeds = () => {
    const next: PrintRequirements = {
      use: draftReq.use.trim(),
      budget: draftReq.budget.trim(),
      paper: draftReq.paper || '未选',
      reference: draftReq.reference.trim(),
    }
    savePrintRequirements(next)
    setRequirements(next)
    Taro.showToast({ title: '需求已保存', icon: 'success' })
  }

  const designTitle = (design: Design): string => {
    const aw = design.artwork
    if (isGridArtwork(aw)) {
      const series = TEMPLATE_SERIES.find((s) => s.key === aw.template_series)
      return series ? `${series.name} · 打印设计` : '打印网格设计'
    }
    return `自由图层设计 #${design.design_id}`
  }

  const designMeta = (design: Design): string => {
    const aw = design.artwork
    if (isGridArtwork(aw)) {
      const palette = PRINT_PALETTES[aw.palette] || PRINT_PALETTES[0]
      const ori = aw.orientation === 'landscape' ? '横版 85×54' : '竖版 54×85'
      return `${ori}mm · ${palette.name}`
    }
    return `更新于 ${formatTime(design.updated_at || design.created_at)}`
  }

  return (
    <ThemeRoot tabIndex={2}>
      <View className='workshop pt-tab-page'>
        <View className='workshop__header'>
          <View>
            <Text className='workshop__title'>名片工坊</Text>
            <Text className='workshop__subtitle'>选择模板或设计服务，把名片印成作品。</Text>
          </View>
          <View className='workshop__header-right'>
            <Text className='workshop__help-link' onClick={() => setSheet('tutorial')}>
              教学
            </Text>
            <View
              className='workshop__member-pill'
              onClick={() => Taro.navigateTo({ url: '/pages/membership/index' })}
            >
              <PtIcon name='workshop-membership' size={28} color='#8C6D3F' />
              <Text>会员</Text>
            </View>
          </View>
        </View>

        {/* 对齐 V7 主原型：顶部双卡片「联系设计师 / 使用名片设计 Skill」 */}
        <View className='workshop__duo'>
          <View className='workshop__duo-card pt-glass' onClick={() => openService('designer')}>
            <PtIcon name='workshop-designer' size={44} color='#245778' />
            <Text className='workshop__duo-title'>联系设计师</Text>
            <Text className='workshop__duo-desc'>协助排版与预检处理</Text>
          </View>
          <View className='workshop__duo-card pt-glass' onClick={() => openService('skill')}>
            <View className='row--between workshop__duo-icon-row'>
              <PtIcon name='workshop-membership' size={44} color='#8C6D3F' />
              <Text className='workshop__member-badge'>会员可用</Text>
            </View>
            <Text className='workshop__duo-title'>使用名片设计 Skill</Text>
            <Text className='workshop__duo-desc'>辅助设计与智能配色</Text>
          </View>
        </View>

        {/* 使用已有电子名片作为纸质名片 */}
        <View className='workshop__reuse pt-glass' onClick={() => setSheet('pick-profile')}>
          <View className='workshop__reuse-icon'>
            <PtIcon name='switch-horizontal' size={40} color='#245778' />
          </View>
          <View className='workshop__reuse-info'>
            <Text className='workshop__reuse-title'>使用已有电子名片制卡</Text>
            <Text className='workshop__reuse-desc'>带入名片资料、横竖版与相近配色，微调后即可印刷</Text>
          </View>
          <PtIcon name='next' size={32} color='var(--supporting)' />
        </View>

        {/* 对齐 V7 主原型：名片系列直接平铺在首页 */}
        <View className='workshop__section'>
          <View className='row--between workshop__section-head'>
            <Text className='workshop__section-title'>名片系列</Text>
            <Text className='workshop__section-count'>点击预览并使用</Text>
          </View>
          <View className='workshop__series-grid'>
            {TEMPLATE_SERIES.map((series) => {
              const aw = buildSeriesArtwork(series)
              return (
                <View
                  key={series.key}
                  className='workshop__series-card pt-glass'
                  onClick={() => {
                    setPreviewSeries(series)
                    setSheet('preview-series')
                  }}
                >
                  <View className='workshop__series-thumb'>
                    <GridCardView artwork={aw} side='front' assets={previewAssets} stageId={`thumb-${series.key}`} />
                  </View>
                  <Text className='workshop__series-name'>{series.name}</Text>
                  <Text className='workshop__series-desc'>{series.desc}</Text>
                </View>
              )
            })}
            <View className='workshop__series-card workshop__series-card--ai pt-glass' onClick={() => openService('ai')}>
              <PtIcon name='workshop-ai' size={52} color='#245778' />
              <Text className='workshop__series-name'>AI 抽卡／设计</Text>
              <Text className='workshop__series-desc'>描述用途，获取排版与配色建议</Text>
            </View>
          </View>
        </View>

        <View className='workshop__section'>
          <View className='row--between workshop__section-head'>
            <Text className='workshop__section-title'>已保存的设计</Text>
            <Text className='workshop__section-count'>{designs.length} 份</Text>
          </View>
          {designs.length === 0 ? (
            <View className='workshop__empty pt-glass'>
              <Text>还没有保存的设计</Text>
              <Text className='workshop__empty-hint'>从上方名片系列或已有电子名片开始设计</Text>
            </View>
          ) : (
            <ScrollView scrollX className='workshop__design-scroll' enhanced showScrollbar={false}>
              <View className='workshop__design-track'>
                {designs.map((design) => (
                  <View key={design.design_id} className='workshop__design-card pt-glass'>
                    <View className='workshop__design-preview' onClick={() => editDesign(design)}>
                      <ArtworkThumb artwork={design.artwork} />
                      <Text className='workshop__design-name'>{designTitle(design)}</Text>
                      <Text className='workshop__design-meta'>{designMeta(design)}</Text>
                    </View>
                    <View className='workshop__design-actions'>
                      <Text className='workshop__design-edit' onClick={() => editDesign(design)}>
                        继续编辑
                      </Text>
                      <Text className='workshop__design-order' onClick={() => openQuickOrder(design)}>
                        去下单
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </ScrollView>
          )}
        </View>

        <View className='workshop__section'>
          <View className='row--between workshop__section-head'>
            <Text className='workshop__section-title'>已落地的设计</Text>
            <Text className='workshop__section-count'>{orders.length} 笔订单</Text>
          </View>
          {orders.length === 0 ? (
            <View className='workshop__empty pt-glass'>
              <Text>暂无已下单的设计快照</Text>
              <Text className='workshop__empty-hint'>完成预检并下单后，这里会保留每次印刷的设计稿</Text>
            </View>
          ) : (
            orders.map((order) => (
              <View
                key={order.order_id}
                className='workshop__landed pt-glass'
                onClick={() => Taro.navigateTo({ url: `/pages/order-detail/index?orderId=${order.order_id}` })}
              >
                <ArtworkThumb artwork={order.design_snapshot?.artwork} />
                <View className='workshop__landed-meta'>
                  <View className='row--between'>
                    <Text className='workshop__landed-sku'>
                      {skuName(order.sku, allSkus)} × {order.qty}
                    </Text>
                    <StatusTag text={orderStatusText(order)} cls={orderStatusClass(order)} />
                  </View>
                  {isDelisted(order.sku) && (
                    <Text className='workshop__landed-delisted'>该材质已下架，再次下单请选择上架材质</Text>
                  )}
                  <Text className='workshop__landed-no'>订单号 {order.order_no}</Text>
                  <Text className='workshop__landed-time'>{formatTime(order.created_at)}</Text>
                </View>
                <Text className='workshop__landed-price'>¥{formatYuan(order.total)}</Text>
              </View>
            ))
          )}
        </View>
      </View>

      {sheet && (
        <View className='ws-sheet-mask' onClick={() => setSheet(null)}>
          <View className='ws-sheet' onClick={(e) => e.stopPropagation()}>
            <View className='ws-sheet__header'>
              <Text className='ws-sheet__title'>
                {sheet === 'tutorial' && '新手教学 · 网格排版'}
                {sheet === 'service' && SERVICE_COPY[serviceKind].title}
                {sheet === 'order' && '选择材质与数量'}
                {sheet === 'pick-profile' && '选择要印刷的电子名片'}
                {sheet === 'preview-series' && previewSeries?.name}
              </Text>
              <Text className='ws-sheet__close' onClick={() => setSheet(null)}>
                关闭
              </Text>
            </View>

            <ScrollView scrollY className='ws-sheet__body'>
              {sheet === 'pick-profile' && (
                <View>
                  <Text className='ws-sheet__hint'>选择一张电子名片，自动带入字段、横竖版与相近印刷配色：</Text>
                  {profiles.length === 0 ? (
                    <View className='ws-pick-empty'>
                      <Text>你还没有电子名片，先创建一张吧。</Text>
                      <Button
                        className='pt-btn-primary ws-pick-empty__btn'
                        onClick={() => {
                          setSheet(null)
                          Taro.navigateTo({ url: '/pages/profile-edit/index?create=1' })
                        }}
                      >
                        去创建电子名片
                      </Button>
                    </View>
                  ) : (
                    profiles.map((card) => {
                      const ori = card.orientation === 'landscape' ? 'landscape' : 'portrait'
                      return (
                        <View key={card.profile_id} className='ws-pick-card' onClick={() => goFromProfile(card)}>
                          <View className={`ws-pick-card__thumb ws-pick-card__thumb--${ori}`}>
                            <View className='ws-pick-card__thumb-inner'>
                              <V7CardFace
                                items={ensureLayoutItems(card.layout_preset, card.layout_items, ori)}
                                fields={profileToFields(card, assets)}
                                mode={card.layout_mode || 'free'}
                                orientation={ori}
                                themeKey={card.theme_key || 'flow'}
                                surfaceConfig={card.surface_config}
                                avatarUrl={card.avatar}
                                avatarConfig={card.avatar_config}
                                showPrefixes={card.show_prefixes}
                                staticFrame
                                plain
                              />
                            </View>
                          </View>
                          <View className='ws-pick-card__info'>
                            <View className='ws-pick-card__name-row'>
                              <Text className='ws-pick-card__name'>{card.display_name || '未命名名片'}</Text>
                              {card.is_active && <Text className='ws-pick-card__badge'>当前使用</Text>}
                            </View>
                            <Text className='ws-pick-card__meta'>
                              {[card.title, card.company].filter(Boolean).join(' · ') || '点击带入这张名片制卡'}
                            </Text>
                            <Text className='ws-pick-card__hint'>点击带入资料与配色制卡</Text>
                          </View>
                          <PtIcon name='next' size={30} color='var(--supporting)' />
                        </View>
                      )
                    })
                  )}
                </View>
              )}

              {sheet === 'preview-series' && previewSeries && (
                <View>
                  <View className='ws-series-preview'>
                    <GridCardView
                      artwork={buildSeriesArtwork(previewSeries)}
                      side='front'
                      assets={previewAssets}
                      stageId={`preview-${previewSeries.key}`}
                    />
                  </View>
                  <Text className='ws-series-preview__desc'>{previewSeries.desc}</Text>
                  <Text className='ws-series-preview__meta'>
                    默认配色：{PRINT_PALETTES[previewSeries.palette].name} · 竖版 54×85mm（可切横版与自由模式）
                  </Text>
                  <Button className='pt-btn-primary' onClick={() => goSeries(previewSeries)}>
                    使用这个模板
                  </Button>
                </View>
              )}

              {sheet === 'tutorial' && (
                <View>
                  <View className='ws-tutorial-step'>
                    <Text className='ws-tutorial-step__no'>1</Text>
                    <View>
                      <Text className='ws-tutorial-step__title'>4×10 / 10×4 磁吸网格</Text>
                      <Text className='ws-tutorial-step__desc'>
                        竖版 54×85mm 为 4 列 × 10 行，横版自动旋转为 10 列 × 4 行；粉色虚线框内为安全区。
                      </Text>
                    </View>
                  </View>
                  <View className='ws-tutorial-step'>
                    <Text className='ws-tutorial-step__no'>2</Text>
                    <View>
                      <Text className='ws-tutorial-step__title'>点选格子放置，冲突自动回退</Text>
                      <Text className='ws-tutorial-step__desc'>
                        从字段库选择姓名、职位或联系方式，再点目标格；也可直接拖动字段。越界或碰撞时会红框提示并保留原位。
                      </Text>
                    </View>
                  </View>
                  <View className='ws-tutorial-step'>
                    <Text className='ws-tutorial-step__no'>3</Text>
                    <View>
                      <Text className='ws-tutorial-step__title'>卡背独立二维码预留区</Text>
                      <Text className='ws-tutorial-step__desc'>
                        竖版固定 2×4、横版 4×2 预留区，上传真实微信码图片后即可随设计稿保存。
                      </Text>
                    </View>
                  </View>
                  <View className='ws-tutorial-step'>
                    <Text className='ws-tutorial-step__no'>4</Text>
                    <View>
                      <Text className='ws-tutorial-step__title'>10 套配色与 NFC 贴纸示意</Text>
                      <Text className='ws-tutorial-step__desc'>
                        支持横排/竖排占格、10–20px 字号、图标/前缀标记；预检通过后即可选择磨砂/高透材质下单。
                      </Text>
                    </View>
                  </View>
                  <Button className='pt-btn-primary' onClick={() => setSheet('pick-profile')}>
                    选择电子名片开始
                  </Button>
                </View>
              )}

              {sheet === 'service' && (
                <View>
                  {SERVICE_COPY[serviceKind].memberOnly && (
                    <View className='ws-service-member-tag'>
                      <PtIcon name='workshop-membership' size={26} color='#8C6D3F' />
                      <Text>会员可用</Text>
                    </View>
                  )}
                  <Text className='ws-service-desc'>{SERVICE_COPY[serviceKind].desc}</Text>

                  {serviceKind === 'skill' ? (
                    <Button
                      className='pt-btn-primary ws-service-cta'
                      onClick={() => {
                        setSheet(null)
                        Taro.navigateTo({ url: '/pages/membership/index' })
                      }}
                    >
                      查看会员权益
                    </Button>
                  ) : (
                    <View className='ws-service-form'>
                      <Text className='ws-service-form__title'>印刷需求（选填，保存后供设计与服务参考）</Text>
                      <View className='form-item'>
                        <Text className='form-item__label'>用途</Text>
                        <Input
                          className='form-item__input'
                          placeholder='例如活动现场交换'
                          value={draftReq.use}
                          onInput={(e) => setDraftReq({ ...draftReq, use: e.detail.value })}
                        />
                      </View>
                      <View className='form-item'>
                        <Text className='form-item__label'>预算</Text>
                        <Input
                          className='form-item__input'
                          placeholder='例如 300 元以内'
                          value={draftReq.budget}
                          onInput={(e) => setDraftReq({ ...draftReq, budget: e.detail.value })}
                        />
                      </View>
                      <View className='form-item'>
                        <Text className='form-item__label'>纸张质感</Text>
                        <View className='ws-sheet__chips'>
                          {PAPER_OPTIONS.map((paper) => (
                            <View
                              key={paper}
                              className={`ws-sheet__chip ${draftReq.paper === paper ? 'ws-sheet__chip--active' : ''}`}
                              onClick={() => setDraftReq({ ...draftReq, paper })}
                            >
                              {paper}
                            </View>
                          ))}
                        </View>
                      </View>
                      <View className='form-item'>
                        <Text className='form-item__label'>参考说明</Text>
                        <Textarea
                          className='form-item__input ws-sheet__textarea'
                          placeholder='想突出的字段、喜欢的风格或参考链接'
                          value={draftReq.reference}
                          maxlength={1000}
                          onInput={(e) => setDraftReq({ ...draftReq, reference: e.detail.value })}
                        />
                      </View>
                      <Button className='pt-btn-primary' onClick={confirmNeeds}>
                        保存需求
                      </Button>
                      <Button
                        className='btn btn--ghost ws-service-cta'
                        onClick={() => setSheet('pick-profile')}
                      >
                        选择模板开始设计
                      </Button>
                    </View>
                  )}
                </View>
              )}

              {sheet === 'order' && orderDesign && (
                <View>
                  <View className='ws-order-preview'>
                    <ArtworkThumb artwork={orderDesign.artwork} />
                    <View>
                      <Text className='ws-order-preview__title'>{designTitle(orderDesign)}</Text>
                      <Text className='ws-order-preview__meta'>设计稿 #{orderDesign.design_id} · 预检通过</Text>
                    </View>
                  </View>
                  <View className='ws-order-skus'>
                    {!!skuId && !isEnabled(skuId) && (
                      <View className='ws-order-sku ws-order-sku--active ws-order-sku--delisted'>
                        <View className='ws-order-sku__name-row'>
                          <Text className='ws-order-sku__name'>{skuName(skuId, allSkus)}</Text>
                          <Text className='ws-order-sku__tag'>已下架</Text>
                        </View>
                        <Text className='ws-order-sku__desc'>该材质已下架或暂不可选，请重新选择上架材质</Text>
                      </View>
                    )}
                    {skus.map((s) => (
                      <View
                        key={s.sku_id}
                        className={`ws-order-sku ${skuId === s.sku_id ? 'ws-order-sku--active' : ''}`}
                        onClick={() => setSkuId(s.sku_id)}
                      >
                        <Text className='ws-order-sku__name'>{s.name}</Text>
                        {!!skuDescription(s) && (
                          <Text className='ws-order-sku__desc'>{skuDescription(s)}</Text>
                        )}
                        <Text className='ws-order-sku__price'>
                          ¥{formatYuan(resolveSkuUnitPrice(s, fallbackUnitPrice))}/张
                        </Text>
                      </View>
                    ))}
                  </View>
                  <View className='row--between ws-order-qty'>
                    <Text>数量（1–9999）</Text>
                    <View className='row'>
                      <Button className='btn btn--ghost ws-order-step' onClick={() => setQty(Math.max(1, qty - 1))}>
                        -
                      </Button>
                      <Input
                        className='ws-order-qty-input'
                        type='number'
                        value={String(qty)}
                        onInput={(e) => setQty(Math.min(9999, Math.max(1, Number(e.detail.value) || 1)))}
                      />
                      <Button className='btn btn--ghost ws-order-step' onClick={() => setQty(Math.min(9999, qty + 1))}>
                        +
                      </Button>
                    </View>
                  </View>
                  {quickOrderAmount !== null && (
                    <Text className='ws-order-estimate'>
                      预估商品金额 ¥{formatYuan(quickOrderAmount)}，实际金额以服务端结算为准
                    </Text>
                  )}
                  <Button
                    className={`pt-btn-primary ${checkingOrder || quickOrderInvalid ? 'btn--disabled' : ''}`}
                    disabled={checkingOrder || quickOrderInvalid}
                    onClick={confirmQuickOrder}
                  >
                    {quickOrderInvalid ? '请重新选择上架材质' : '填写地址并下单'}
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
