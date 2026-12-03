// 透卡设计器：正反面切换 + canvas 2d 画布 + 图层编辑/拖动 + 安全区/禁印区遮罩 + 保存/预检
// 坐标系：卡片实际尺寸 mm（85.6 x 54），渲染时按画布像素缩放
import { View, Text, Button, Canvas, Input, ScrollView } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useRef, useState } from 'react'
import { getTemplates, saveDesign, precheckDesign } from '@/api/design'
import { getMyProfile } from '@/api/profile'
import { Artwork, DesignLayer, PrecheckItem, Template } from '@/api/types'
import ThemeRoot from '@/components/ThemeRoot'
import { requireAuth } from '@/utils/auth'
import { getCanvasPoint, initCanvas2d, IS_H5 } from '@/utils/canvas'
import { BG_TEMPLATES, BgTemplate, drawBgArt, isLightColor } from '@/utils/bgArt'
import { drawCardBg, GEN_PREFIX, genBgTemplateId, isGenBg } from '@/utils/cardBg'
import { TEMPLATES as DYN_TEMPLATES } from '@/dynamic/templates'
import { drawGenartFrame, genartBaseColor } from '@/utils/genartFrame'
import { getTemplatePreset, TemplatePreset } from '@/utils/templatePresets'
import { drawPseudoQr } from '@/utils/pseudoQr'
import './index.scss'

/** 卡面尺寸与安全区/禁印区参数（mm，按卡厂刀模图配置化前的内置默认值，架构 4.4） */
const CARD_W = 85.6
const CARD_H = 54
const SAFE_MM = 3 // 出血/安全区内缩
const ANTENNA_MM = 4 // 芯片/天线禁印区（四边环形）

const FONT_COLORS = ['#FFFFFF', '#1F2329', '#1B2A4A', '#C9A96A', '#0E7C7B', '#DC2626']

type SideKey = 'front' | 'back'

/** 默认 artwork：按模板预设初始化配色与生成艺术背景，文字图层绑定名片字段，二维码/NFC 标记默认开 */
function defaultArtwork(name: string, title: string, preset: TemplatePreset): Artwork {
  return {
    front: {
      bgColor: preset.bgColor,
      bgArt: preset.bgArt,
      bgSeed: Math.floor(Math.random() * 1e6),
      // 动态同款（gen:*）：种子用 displayName，卡面即名片动态区背景的静态定格（ADR-011）
      ...(isGenBg(preset.bgArt) ? { bgSeedText: name } : {}),
      layers: [
        { id: 'name', type: 'text', bindField: 'display_name', content: name, x: 8, y: 20, w: 45, h: 9, fontSize: 18, color: preset.nameColor, visible: true },
        { id: 'title', type: 'text', bindField: 'title', content: title, x: 8, y: 31, w: 40, h: 6, fontSize: 10, color: preset.titleColor, visible: true },
        { id: 'img', type: 'image', x: 60, y: 8, w: 18, h: 18, visible: false },
      ],
    },
    back: {
      bgColor: preset.backBgColor,
      layers: [
        { id: 'qrcode', type: 'qrcode', x: 33, y: 12, w: 20, h: 20, visible: true },
        { id: 'nfc', type: 'nfc', x: 68, y: 38, w: 12, h: 12, visible: true },
      ],
    },
  }
}

let layerSeq = 100

export default function DesignerPage() {
  const [template, setTemplate] = useState<Template | null>(null)
  const [artwork, setArtwork] = useState<Artwork | null>(null)
  const [side, setSide] = useState<SideKey>('front')
  const [selectedId, setSelectedId] = useState('')
  const [designId, setDesignId] = useState<number | ''>('')
  const [precheckItems, setPrecheckItems] = useState<PrecheckItem[] | null>(null)
  const [saving, setSaving] = useState(false)
  /** 名片姓名：动态同款背景的种子（与名片动态区一致，ADR-011） */
  const [profileName, setProfileName] = useState('')

  // canvas 节点与尺寸（px）
  const canvasRef = useRef<any>(null)
  const canvasSize = useRef({ w: 0, h: 0 })
  // 拖动状态
  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null)

  useDidShow(async () => {
    if (!requireAuth()) return
    const router = Taro.getCurrentInstance().router
    const templateId = router?.params?.templateId || ''
    const [tpls, profile] = await Promise.all([getTemplates(), getMyProfile()])
    const tpl = tpls.find((t) => String(t.template_id) === templateId) || tpls[0]
    setTemplate(tpl)
    const name = profile?.display_name || '你的名字'
    setProfileName(profile?.display_name || '')
    const aw = defaultArtwork(name, profile?.title || '你的职位', getTemplatePreset(tpl))
    setArtwork(aw)
    // 等画布挂载后初始化
    setTimeout(() => {
      initCanvas(aw)
      initBgPreviews(aw.front.bgColor, name)
    }, 100)
  })

  /** 初始化 canvas 2d 节点（平台抽象层：weapp 用 node 查询，h5 用 DOM 查询） */
  const initCanvas = (aw: Artwork) => {
    initCanvas2d('designer-canvas', ({ ctx, width, height }) => {
      canvasRef.current = { ctx }
      canvasSize.current = { w: width, h: height }
      draw(aw, side, selectedId)
    })
  }

  const mm2px = () => canvasSize.current.w / CARD_W

  /** 初始化背景模板预览小画布（纹理随当前面底色联动；动态同款用姓名作种子，与名片动态区一致） */
  const initBgPreviews = (baseColor: string, seedText?: string) => {
    BG_TEMPLATES.forEach((t) => {
      initCanvas2d(`bg-preview-${t.id}`, ({ ctx, width, height }) => {
        drawBgArt(ctx, width, height, t.id, baseColor, 7)
      })
    })
    DYN_TEMPLATES.forEach((t) => {
      initCanvas2d(`bg-preview-gen-${t.id}`, ({ ctx, width, height }) => {
        drawGenartFrame(ctx, width, height, t.id, seedText || profileName || 'TOU')
      })
    })
  }

  /** 选择纹理背景：写入当前面 artwork 并重绘（bgSeed 随机一次后随设计稿保存） */
  const onPickBg = (t: BgTemplate) => {
    if (!artwork) return
    const next: Artwork = JSON.parse(JSON.stringify(artwork))
    if (t.id === 'none') {
      delete next[side].bgArt
      delete next[side].bgSeed
      delete next[side].bgSeedText
    } else {
      next[side].bgArt = t.id
      next[side].bgSeed = Math.floor(Math.random() * 1e6)
      delete next[side].bgSeedText
    }
    setArtwork(next)
    redraw(next)
  }

  /** 选择动态同款背景（ADR-011）：bgArt='gen:<id>'，种子=姓名（与名片动态区一致），底色取模板色板 */
  const onPickGenBg = (dynId: string) => {
    if (!artwork) return
    const next: Artwork = JSON.parse(JSON.stringify(artwork))
    next[side].bgArt = GEN_PREFIX + dynId
    next[side].bgSeedText = profileName || 'TOU'
    next[side].bgColor = genartBaseColor(dynId)
    delete next[side].bgSeed
    setArtwork(next)
    redraw(next)
  }

  /** 重绘画布（外部状态变化后调用） */
  const redraw = (aw?: Artwork, s?: SideKey, sel?: string) => {
    const a = aw || artwork
    if (!a) return
    draw(a, s || side, sel !== undefined ? sel : selectedId)
  }

  /** 主绘制：背景 -> 图层 -> 选中高亮 -> 安全区/禁印区遮罩 */
  const draw = (aw: Artwork, curSide: SideKey, sel: string) => {
    const ctx = canvasRef.current?.ctx
    if (!ctx) return
    const { w, h } = canvasSize.current
    const scale = mm2px()
    const cur = aw[curSide]

    // 背景：纯色 / 生成纹理 / 动态同款静态帧（utils/cardBg 统一分发，seed 固定保证可复现）
    drawCardBg(ctx, w, h, cur.bgArt, cur.bgColor, cur.bgSeed, cur.bgSeedText)

    // 图层
    for (const layer of cur.layers) {
      if (!layer.visible) continue
      const x = layer.x * scale
      const y = layer.y * scale
      const lw = layer.w * scale
      const lh = layer.h * scale
      if (layer.type === 'text') {
        // pt -> px：1pt = 0.3528mm
        const fontPx = (layer.fontSize || 10) * 0.3528 * scale
        ctx.fillStyle = layer.color || '#FFFFFF'
        ctx.font = `${layer.id === 'name' ? 'bold ' : ''}${fontPx}px sans-serif`
        ctx.textBaseline = 'middle'
        ctx.fillText(layer.content || '', x, y + lh / 2)
      } else if (layer.type === 'qrcode') {
        drawPseudoQr(ctx, { x, y, size: lw, content: 'https://t.tou.example/c/TOKEN' })
      } else if (layer.type === 'nfc') {
        // NFC 标记：同心弧
        ctx.strokeStyle = layer.color || '#C9A96A'
        ctx.lineWidth = Math.max(1.5, scale * 0.5)
        for (let i = 1; i <= 3; i++) {
          ctx.beginPath()
          ctx.arc(x + lw / 2, y + lh / 2, (lw / 2) * (i / 3), -Math.PI / 3, Math.PI / 3)
          ctx.stroke()
        }
      } else if (layer.type === 'image') {
        // 图片上传占位（TODO：接入 OSS 直传后绘制真实图片）
        ctx.strokeStyle = '#9CA3AF'
        ctx.setLineDash([4, 3])
        ctx.strokeRect(x, y, lw, lh)
        ctx.setLineDash([])
        ctx.fillStyle = '#9CA3AF'
        ctx.font = `${Math.max(9, scale * 2.4)}px sans-serif`
        ctx.textAlign = 'center'
        ctx.fillText('图片占位', x + lw / 2, y + lh / 2)
        ctx.textAlign = 'left'
      }

      // 选中高亮框
      if (layer.id === sel) {
        ctx.strokeStyle = '#FF7A00'
        ctx.lineWidth = 1.5
        ctx.setLineDash([5, 3])
        ctx.strokeRect(x - 2, y - 2, lw + 4, lh + 4)
        ctx.setLineDash([])
      }
    }

    // 芯片/天线禁印区遮罩（四边环形，斜纹提示）
    ctx.save()
    ctx.fillStyle = 'rgba(220, 38, 38, 0.10)'
    const a = ANTENNA_MM * scale
    ctx.fillRect(0, 0, w, a)
    ctx.fillRect(0, h - a, w, a)
    ctx.fillRect(0, a, a, h - a * 2)
    ctx.fillRect(w - a, a, a, h - a * 2)
    ctx.restore()

    // 安全区虚线框（3mm 内缩）
    const s = SAFE_MM * scale
    ctx.strokeStyle = 'rgba(14, 124, 123, 0.9)'
    ctx.lineWidth = 1
    ctx.setLineDash([6, 4])
    ctx.strokeRect(s, s, w - s * 2, h - s * 2)
    ctx.setLineDash([])
  }

  // ---- 触摸/鼠标拖动（坐标换算走平台抽象层） ----
  const getTouch = (e: any) => getCanvasPoint(e, 'designer-canvas')

  const onTouchStart = (e: any) => {
    if (!artwork) return
    const { x, y } = getTouch(e)
    const scale = mm2px()
    // 命中检测：从上往下（后绘制的优先）
    const layers = artwork[side].layers
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i]
      if (!l.visible) continue
      if (x >= l.x * scale && x <= (l.x + l.w) * scale && y >= l.y * scale && y <= (l.y + l.h) * scale) {
        setSelectedId(l.id)
        dragRef.current = { id: l.id, offsetX: x - l.x * scale, offsetY: y - l.y * scale }
        redraw(artwork, side, l.id)
        return
      }
    }
    setSelectedId('')
    redraw(artwork, side, '')
  }

  const onTouchMove = (e: any) => {
    const drag = dragRef.current
    if (!drag || !artwork) return
    // H5 桌面端鼠标事件：未按下按键时不拖动
    if (IS_H5 && e.type?.startsWith('mouse') && e.buttons === 0) return
    const { x, y } = getTouch(e)
    const scale = mm2px()
    setArtwork((prev) => {
      if (!prev) return prev
      const next: Artwork = JSON.parse(JSON.stringify(prev))
      const l = next[side].layers.find((it) => it.id === drag.id)
      if (!l) return prev
      // 限制在卡片范围内拖动
      l.x = Math.min(Math.max((x - drag.offsetX) / scale, 0), CARD_W - l.w)
      l.y = Math.min(Math.max((y - drag.offsetY) / scale, 0), CARD_H - l.h)
      redraw(next)
      return next
    })
  }

  const onTouchEnd = () => {
    dragRef.current = null
  }

  // ---- 图层操作 ----
  const updateLayer = (id: string, patch: Partial<DesignLayer>) => {
    setArtwork((prev) => {
      if (!prev) return prev
      const next: Artwork = JSON.parse(JSON.stringify(prev))
      const l = next[side].layers.find((it) => it.id === id)
      if (l) Object.assign(l, patch)
      redraw(next)
      return next
    })
  }

  /** 添加文字图层（默认色按当前面底色亮度取反，保证可见） */
  const addTextLayer = () => {
    const id = `text_${layerSeq++}`
    const layer: DesignLayer = {
      id, type: 'text', content: '新文字', x: 10, y: 40, w: 30, h: 6,
      fontSize: 10, color: isLightColor(artwork?.[side].bgColor || '') ? '#1F2329' : '#FFFFFF', visible: true,
    }
    setArtwork((prev) => {
      if (!prev) return prev
      const next: Artwork = JSON.parse(JSON.stringify(prev))
      next[side].layers.push(layer)
      redraw(next, side, id)
      return next
    })
    setSelectedId(id)
  }

  const switchSide = (s: SideKey) => {
    setSide(s)
    setSelectedId('')
    redraw(artwork || undefined, s, '')
    if (artwork) initBgPreviews(artwork[s].bgColor)
  }
  // ---- 保存 / 预检 / 下单 ----
  const handleSave = async (): Promise<number | ''> => {
    if (!artwork || !template) return ''
    const design = await saveDesign({
      design_id: designId || undefined,
      template_id: template.template_id,
      artwork,
    })
    setDesignId(design.design_id)
    return design.design_id
  }

  const onSave = async () => {
    setSaving(true)
    try {
      await handleSave()
      Taro.showToast({ title: '设计已保存', icon: 'success' })
    } catch {
      // toast 已在 request 层处理
    } finally {
      setSaving(false)
    }
  }

  const onPrecheck = async () => {
    if (!artwork) return
    Taro.showLoading({ title: '预检中…' })
    try {
      const items = await precheckDesign(artwork)
      setPrecheckItems(items)
    } finally {
      Taro.hideLoading()
    }
  }

  const onGoOrder = async () => {
    const id = await handleSave()
    if (!id) return
    Taro.navigateTo({ url: `/pages/order-confirm/index?designId=${id}&templateId=${template?.template_id}` })
  }

  const currentLayers = artwork?.[side].layers || []
  const selectedLayer = currentLayers.find((l) => l.id === selectedId)

  return (
    <ThemeRoot>
      <View className='designer'>
        {/* 正反面切换 */}
        <View className='designer__side-switch'>
          <Text
            className={`designer__side ${side === 'front' ? 'designer__side--active' : ''}`}
            onClick={() => switchSide('front')}
          >
            正面
          </Text>
          <Text
            className={`designer__side ${side === 'back' ? 'designer__side--active' : ''}`}
            onClick={() => switchSide('back')}
          >
            背面
          </Text>
        </View>

        {/* 画布 */}
        <View className='designer__canvas-wrap'>
          {/* H5 桌面浏览器无触摸事件，补鼠标拖拽（IS_H5 为编译期常量，小程序端不携带） */}
          <Canvas
            type='2d'
            id='designer-canvas'
            className='designer__canvas'
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            {...(IS_H5
              ? { onMouseDown: onTouchStart, onMouseMove: onTouchMove, onMouseUp: onTouchEnd }
              : {})}
          />
          <Text className='designer__hint'>
            虚线内为 3mm 安全区；红色遮罩为芯片/天线禁印区；拖动可移动图层
          </Text>
        </View>

        {/* 背景：动态同款（ADR-011，与名片动态区同源）+ 生成纹理 */}
        <View className='card'>
          <Text className='text-title'>背景（{side === 'front' ? '正面' : '背面'}）</Text>

          <Text className='designer__bg-group'>动态同款 · 名片动态区背景的静态定格</Text>
          <ScrollView scrollX className='designer__bgs'>
            {DYN_TEMPLATES.map((t) => (
              <View
                key={t.id}
                className={`designer__bg-item ${
                  genBgTemplateId(artwork?.[side].bgArt) === t.id ? 'designer__bg-item--active' : ''
                }`}
                onClick={() => onPickGenBg(t.id)}
              >
                <Canvas type='2d' id={`bg-preview-gen-${t.id}`} className='designer__bg-preview' />
                <Text className='designer__bg-name'>{t.name}</Text>
              </View>
            ))}
          </ScrollView>

          <Text className='designer__bg-group'>生成纹理</Text>
          <ScrollView scrollX className='designer__bgs'>
            {BG_TEMPLATES.map((t) => (
              <View
                key={t.id}
                className={`designer__bg-item ${
                  (artwork?.[side].bgArt || 'none') === t.id ? 'designer__bg-item--active' : ''
                }`}
                onClick={() => onPickBg(t)}
              >
                <Canvas type='2d' id={`bg-preview-${t.id}`} className='designer__bg-preview' />
                <Text className='designer__bg-name'>{t.name}</Text>
              </View>
            ))}
          </ScrollView>

          {isGenBg(artwork?.[side].bgArt) && (
            <Text className='designer__gen-hint'>
              动态同款背景按你的姓名生成，与名片动态区看到的是同一幅——名片什么样，透卡就什么样
            </Text>
          )}
        </View>

        {/* 图层列表 */}
        <View className='card'>
          <View className='row--between'>
            <Text className='text-title'>图层（{side === 'front' ? '正面' : '背面'}）</Text>
            <Text className='designer__add-text' onClick={addTextLayer}>
              + 添加文字
            </Text>
          </View>
          {currentLayers.map((l) => (
            <View
              key={l.id}
              className={`designer__layer ${selectedId === l.id ? 'designer__layer--active' : ''}`}
              onClick={() => {
                setSelectedId(l.id)
                redraw(artwork || undefined, side, l.id)
              }}
            >
              <Text className='designer__layer-name'>
                {layerTypeName(l.type)}
                {l.type === 'text' ? `：${l.content}` : ''}
              </Text>
              <Text
                className='designer__layer-toggle'
                onClick={(e) => {
                  e.stopPropagation()
                  updateLayer(l.id, { visible: !l.visible })
                }}
              >
                {l.visible ? '显示' : '隐藏'}
              </Text>
            </View>
          ))}

          {/* 选中图层属性编辑 */}
          {selectedLayer?.type === 'text' && (
            <View className='designer__props'>
              <View className='form-item'>
                <Text className='form-item__label'>文字内容</Text>
                <Input
                  className='form-item__input'
                  value={selectedLayer.content}
                  onInput={(e) => updateLayer(selectedLayer.id, { content: e.detail.value })}
                />
              </View>
              <View className='row--between designer__prop-row'>
                <Text className='form-item__label'>字号（{selectedLayer.fontSize}pt）</Text>
                <View className='row'>
                  <Button
                    className='btn btn--ghost designer__step-btn'
                    onClick={() =>
                      updateLayer(selectedLayer.id, {
                        fontSize: Math.max(4, (selectedLayer.fontSize || 10) - 1),
                      })
                    }
                  >
                    -
                  </Button>
                  <Button
                    className='btn btn--ghost designer__step-btn'
                    onClick={() =>
                      updateLayer(selectedLayer.id, {
                        fontSize: Math.min(30, (selectedLayer.fontSize || 10) + 1),
                      })
                    }
                  >
                    +
                  </Button>
                </View>
              </View>
              <View className='designer__colors'>
                {FONT_COLORS.map((c) => (
                  <View
                    key={c}
                    className={`designer__color ${selectedLayer.color === c ? 'designer__color--active' : ''}`}
                    style={{ background: c }}
                    onClick={() => updateLayer(selectedLayer.id, { color: c })}
                  />
                ))}
              </View>
            </View>
          )}
          {selectedLayer?.type === 'image' && (
            <View className='designer__props'>
              <Button
                className='btn btn--ghost'
                onClick={() =>
                  Taro.showToast({ title: '图片上传占位：正式版接 OSS 直传', icon: 'none' })
                }
              >
                上传图片（占位）
              </Button>
            </View>
          )}
        </View>

        {/* 操作区 */}
        <View className='designer__actions'>
          <Button className='btn btn--ghost' onClick={onPrecheck}>
            自动预检
          </Button>
          <Button className={`btn btn--primary ${saving ? 'btn--disabled' : ''}`} disabled={saving} onClick={onSave}>
            保存设计
          </Button>
          <Button className='btn btn--accent' onClick={onGoOrder}>
            去下单
          </Button>
        </View>

        {/* 预检结果弹层 */}
        {precheckItems && (
          <View className='designer__modal-mask' onClick={() => setPrecheckItems(null)}>
            <View className='designer__modal' onClick={(e) => e.stopPropagation()}>
              <Text className='text-title'>自动预检结果</Text>
              {precheckItems.map((item, i) => (
                <View key={i} className='designer__check-item'>
                  <Text className={`designer__check-level designer__check-level--${item.level}`}>
                    {item.level === 'pass' ? '通过' : item.level === 'warning' ? '提醒' : '错误'}
                  </Text>
                  <View className='designer__check-body'>
                    <Text className='designer__check-name'>{item.item}</Text>
                    <Text className='designer__check-msg'>{item.message}</Text>
                  </View>
                </View>
              ))}
              <Button className='btn btn--primary' onClick={() => setPrecheckItems(null)}>
                知道了
              </Button>
            </View>
          </View>
        )}
      </View>
    </ThemeRoot>
  )
}

function layerTypeName(type: string): string {
  return { text: '文字', image: '图片', qrcode: '二维码', nfc: 'NFC 标记' }[type] || '图层'
}
