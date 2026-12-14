import { Button, Input, ScrollView, Text, Textarea, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getDesigns, runDesignPrecheck } from '@/api/design'
import { getOrders } from '@/api/order'
import type { Design, Order, PrecheckItem, PrintRequirements } from '@/api/types'
import ArtworkThumb from '@/components/ArtworkThumb'
import PtIcon, { IconName } from '@/components/PtIcon'
import StatusTag from '@/components/StatusTag'
import ThemeRoot from '@/components/ThemeRoot'
import { syncTabBarSelected } from '@/custom-tab-bar/tabs'
import { requireAuth } from '@/utils/auth'
import { formatTime, formatYuan, orderStatusClass, orderStatusText } from '@/utils/format'
import {
  DEFAULT_REQUIREMENTS,
  hasPrecheckError,
  isGridArtwork,
  loadPrintRequirements,
  mergeDesignLists,
  PAPER_OPTIONS,
  PRINT_PALETTES,
  readLocalDesigns,
  savePrintRequirements,
  TEMPLATE_SERIES,
  TemplateSeries,
} from '@/utils/printGrid'
import { skuName } from '@/config/skus'
import './index.scss'

type SheetKind = 'needs' | 'templates' | 'tutorial' | 'service' | 'order' | null
type ServiceKind = 'ai' | 'designer' | 'skill'

const SERVICE_COPY: Record<ServiceKind, { title: string; desc: string; memberOnly?: boolean }> = {
  ai: {
    title: 'AI 抽卡／设计',
    desc: '提交用途与预算后，审核需求与额度生成候选方案；选定后可继续进入网格或自由编辑器微调，提交印刷前再次确认用途。',
  },
  designer: {
    title: '联系设计师',
    desc: '先确认将提供的资料与参考说明，再进入接待。企业微信、客服或站内工单通道接入中，当前为服务说明预览。',
  },
  skill: {
    title: '使用 Skill',
    desc: '通过可复用 Skill 自动完成排版与配色。需先确认能力、权限和费用；托管／安装位置与会员规则以正式开通页为准。',
    memberOnly: true,
  },
}

export default function WorkshopPage() {
  const [requirements, setRequirements] = useState<PrintRequirements>(DEFAULT_REQUIREMENTS)
  const [draftReq, setDraftReq] = useState<PrintRequirements>(DEFAULT_REQUIREMENTS)
  const [sheet, setSheet] = useState<SheetKind>(null)
  const [serviceKind, setServiceKind] = useState<ServiceKind>('ai')
  const [designs, setDesigns] = useState<Design[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [orderDesign, setOrderDesign] = useState<Design | null>(null)
  const [skuId, setSkuId] = useState('pvc-frost')
  const [qty, setQty] = useState(10)
  const [checkingOrder, setCheckingOrder] = useState(false)

  const loadData = async () => {
    const [remoteDesigns, orderPage] = await Promise.all([
      getDesigns(),
      getOrders(1, 50).catch(() => ({ list: [], total: 0, page: 1, size: 50 })),
    ])
    setDesigns(mergeDesignLists(remoteDesigns, readLocalDesigns()))
    setOrders(orderPage.list)
  }

  useDidShow(() => {
    syncTabBarSelected(2)
    const saved = loadPrintRequirements()
    setRequirements(saved)
    setDraftReq(saved)
    if (!requireAuth()) return
    loadData()
  })

  const openNeeds = () => {
    setDraftReq(requirements)
    setSheet('needs')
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
    setSheet('templates')
  }

  const goSeries = (series: TemplateSeries) => {
    setSheet(null)
    Taro.navigateTo({
      url: `/pages/workshop-designer/index?new=1&mode=grid&series=${encodeURIComponent(series.key)}`,
    })
  }

  const editDesign = (design: Design) => {
    Taro.navigateTo({ url: `/pages/workshop-designer/index?designId=${design.design_id}` })
  }

  const openQuickOrder = (design: Design) => {
    setOrderDesign(design)
    setSkuId('pvc-frost')
    setQty(10)
    setSheet('order')
  }

  const confirmQuickOrder = async () => {
    if (!orderDesign || checkingOrder) return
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
    setSheet('service')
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
            <Text className='workshop__subtitle'>先确认你想印什么，再选模板或设计服务。</Text>
          </View>
          <View
            className='workshop__member-pill'
            onClick={() => Taro.navigateTo({ url: '/pages/membership/index' })}
          >
            <PtIcon name='workshop-membership' size={28} color='#8C6D3F' />
            <Text>会员</Text>
          </View>
        </View>

        <View className='workshop__hero pt-glass'>
          <Button className='pt-btn-primary' onClick={openNeeds}>
            <PtIcon name='workshop-print' size={34} color='#FFFFFF' />
            <Text>开始制卡</Text>
          </Button>
          <View className='workshop__quick-links'>
            <View className='workshop__quick-link' onClick={() => setSheet('tutorial')}>
              <PtIcon name='workshop-grid' size={32} color='var(--supporting)' />
              <Text>新手教学</Text>
            </View>
            <View
              className='workshop__quick-link'
              onClick={() => Taro.navigateTo({ url: '/pages/profile-edit/index' })}
            >
              <PtIcon name='nav-account' size={32} color='var(--supporting)' />
              <Text>个人信息</Text>
            </View>
          </View>
          {(requirements.use || requirements.budget || requirements.paper !== '未选') && (
            <View className='workshop__req-summary'>
              <Text className='workshop__req-tag'>上次需求</Text>
              <Text className='workshop__req-text'>
                {requirements.use || '未填用途'} · {requirements.budget || '未填预算'} · {requirements.paper}
              </Text>
            </View>
          )}
        </View>

        <View className='workshop__section'>
          <Text className='workshop__section-title'>设计服务</Text>
          <View className='workshop__services'>
            {([
              { key: 'ai', label: 'AI 抽卡／设计', icon: 'workshop-ai' },
              { key: 'designer', label: '联系设计师', icon: 'workshop-designer' },
              { key: 'skill', label: '使用 Skill', icon: 'workshop-membership', member: true },
            ] as { key: ServiceKind; label: string; icon: IconName; member?: boolean }[]).map((svc) => (
              <View key={svc.key} className='workshop__service pt-glass' onClick={() => openService(svc.key)}>
                <PtIcon name={svc.icon} size={40} color='var(--supporting)' />
                <View className='workshop__service-label'>
                  <Text>{svc.label}</Text>
                  {svc.member && <Text className='workshop__member-badge'>会员可用</Text>}
                </View>
              </View>
            ))}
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
              <Text className='workshop__empty-hint'>点击「开始制卡」，从需求到网格排版只需几步</Text>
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
                      {skuName(order.sku)} × {order.qty}
                    </Text>
                    <StatusTag text={orderStatusText(order)} cls={orderStatusClass(order)} />
                  </View>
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
                {sheet === 'needs' && '制卡需求'}
                {sheet === 'templates' && '选择静态模板系列'}
                {sheet === 'tutorial' && '新手教学 · 网格排版'}
                {sheet === 'service' && SERVICE_COPY[serviceKind].title}
                {sheet === 'order' && '选择材质与数量'}
              </Text>
              <Text className='ws-sheet__close' onClick={() => setSheet(null)}>
                关闭
              </Text>
            </View>

            <ScrollView scrollY className='ws-sheet__body'>
              {sheet === 'needs' && (
                <View>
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
                    继续选模板
                  </Button>
                </View>
              )}

              {sheet === 'templates' && (
                <View>
                  <Text className='ws-sheet__hint'>已保存制卡需求，选择一款系列开始正背网格设计：</Text>
                  {TEMPLATE_SERIES.map((series) => {
                    const palette = PRINT_PALETTES[series.palette]
                    return (
                      <View key={series.key} className='ws-template' onClick={() => goSeries(series)}>
                        <View className='ws-template__swatch' style={{ background: palette.paper, color: palette.ink }}>
                          <View style={{ background: palette.accent }} />
                        </View>
                        <View className='ws-template__info'>
                          <Text className='ws-template__name'>{series.name}</Text>
                          <Text className='ws-template__desc'>{series.desc}</Text>
                        </View>
                        <PtIcon name='next' size={30} color='var(--supporting)' />
                      </View>
                    )
                  })}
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
                  <Button className='pt-btn-primary' onClick={openNeeds}>
                    开始制卡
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
                  <View className='ws-service-req'>
                    <Text>用途：{requirements.use || '待填'}</Text>
                    <Text>预算：{requirements.budget || '待填'} · 纸张：{requirements.paper}</Text>
                  </View>
                  {serviceKind === 'skill' ? (
                    <Button
                      className='pt-btn-primary'
                      onClick={() => {
                        setSheet(null)
                        Taro.navigateTo({ url: '/pages/membership/index' })
                      }}
                    >
                      查看会员权益
                    </Button>
                  ) : (
                    <Button className='pt-btn-primary' onClick={() => setSheet(null)}>
                      我知道了
                    </Button>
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
                    {[
                      { id: 'pvc-frost', label: '磨砂半透碰头卡', desc: '细腻磨砂质感，不易留指纹' },
                      { id: 'pvc-clear', label: '高透 PVC 碰头卡', desc: '高透明基材，通透轻盈' },
                    ].map((opt) => (
                      <View
                        key={opt.id}
                        className={`ws-order-sku ${skuId === opt.id ? 'ws-order-sku--active' : ''}`}
                        onClick={() => setSkuId(opt.id)}
                      >
                        <Text className='ws-order-sku__name'>{opt.label}</Text>
                        <Text className='ws-order-sku__desc'>{opt.desc}</Text>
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
                  <Button
                    className={`pt-btn-primary ${checkingOrder ? 'btn--disabled' : ''}`}
                    disabled={checkingOrder}
                    onClick={confirmQuickOrder}
                  >
                    填写地址并下单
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
