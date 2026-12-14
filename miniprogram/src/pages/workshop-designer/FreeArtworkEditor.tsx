import { Button, Canvas, Input, ScrollView, Text, View } from '@tarojs/components'
import { useEffect, useRef, useState } from 'react'
import type { FreeArtwork, Template } from '@/api/types'
import { getCanvasPoint, initCanvas2d, IS_H5 } from '@/utils/canvas'
import { BG_TEMPLATES, BgTemplate, drawBgArt, isLightColor } from '@/utils/bgArt'
import { drawCardBg, GEN_PREFIX, genBgTemplateId, isGenBg } from '@/utils/cardBg'
import { TEMPLATES as DYN_TEMPLATES } from '@/dynamic/templates'
import { drawGenartFrame, genartBaseColor } from '@/utils/genartFrame'
import { getTemplatePreset, TemplatePreset } from '@/utils/templatePresets'
import { drawPseudoQr } from '@/utils/pseudoQr'
import './free-editor.scss'

const CARD_W = 85.6
const CARD_H = 54
const SAFE_MM = 3
const ANTENNA_MM = 4
const FONT_COLORS = ['#FFFFFF', '#1F2329', '#1B2A4A', '#C9A96A', '#0E7C7B', '#DC2626']

type SideKey = 'front' | 'back'

let layerSeq = 100

export function defaultFreeArtwork(name: string, title: string, preset: TemplatePreset): FreeArtwork {
  return {
    kind: 'free',
    front: {
      bgColor: preset.bgColor,
      bgArt: preset.bgArt,
      bgSeed: Math.floor(Math.random() * 1e6),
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

interface FreeArtworkEditorProps {
  artwork: FreeArtwork
  template: Template | null
  profileName: string
  onChange: (next: FreeArtwork) => void
}

export default function FreeArtworkEditor({ artwork, template, profileName, onChange }: FreeArtworkEditorProps) {
  const [side, setSide] = useState<SideKey>('front')
  const [selectedId, setSelectedId] = useState('')
  const canvasRef = useRef<any>(null)
  const canvasSize = useRef({ w: 0, h: 0 })
  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      initCanvas(artwork)
      initBgPreviews(artwork.front.bgColor, profileName)
    }, 100)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const initCanvas = (aw: FreeArtwork) => {
    initCanvas2d('designer-canvas', ({ ctx, width, height }) => {
      canvasRef.current = { ctx }
      canvasSize.current = { w: width, h: height }
      draw(aw, side, selectedId)
    })
  }

  const mm2px = () => canvasSize.current.w / CARD_W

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

  const redraw = (aw?: FreeArtwork, s?: SideKey, sel?: string) => {
    const a = aw || artwork
    draw(a, s || side, sel !== undefined ? sel : selectedId)
  }

  const draw = (aw: FreeArtwork, curSide: SideKey, sel: string) => {
    const ctx = canvasRef.current?.ctx
    if (!ctx) return
    const { w, h } = canvasSize.current
    const scale = mm2px()
    const cur = aw[curSide]
    drawCardBg(ctx, w, h, cur.bgArt, cur.bgColor, cur.bgSeed, cur.bgSeedText)
    for (const layer of cur.layers) {
      if (!layer.visible) continue
      const x = layer.x * scale
      const y = layer.y * scale
      const lw = layer.w * scale
      const lh = layer.h * scale
      if (layer.type === 'text') {
        const fontPx = (layer.fontSize || 10) * 0.3528 * scale
        ctx.fillStyle = layer.color || '#FFFFFF'
        ctx.font = `${layer.id === 'name' ? 'bold ' : ''}${fontPx}px sans-serif`
        ctx.textBaseline = 'middle'
        ctx.fillText(layer.content || '', x, y + lh / 2)
      } else if (layer.type === 'qrcode') {
        drawPseudoQr(ctx, { x, y, size: lw, content: 'https://t.tou.example/c/TOKEN' })
      } else if (layer.type === 'nfc') {
        ctx.strokeStyle = layer.color || '#C9A96A'
        ctx.lineWidth = Math.max(1.5, scale * 0.5)
        for (let i = 1; i <= 3; i++) {
          ctx.beginPath()
          ctx.arc(x + lw / 2, y + lh / 2, (lw / 2) * (i / 3), -Math.PI / 3, Math.PI / 3)
          ctx.stroke()
        }
      } else if (layer.type === 'image') {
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
      if (layer.id === sel) {
        ctx.strokeStyle = '#FF7A00'
        ctx.lineWidth = 1.5
        ctx.setLineDash([5, 3])
        ctx.strokeRect(x - 2, y - 2, lw + 4, lh + 4)
        ctx.setLineDash([])
      }
    }
    ctx.save()
    ctx.fillStyle = 'rgba(220, 38, 38, 0.10)'
    const a = ANTENNA_MM * scale
    ctx.fillRect(0, 0, w, a)
    ctx.fillRect(0, h - a, w, a)
    ctx.fillRect(0, a, a, h - a * 2)
    ctx.fillRect(w - a, a, a, h - a * 2)
    ctx.restore()
    const s = SAFE_MM * scale
    ctx.strokeStyle = 'rgba(14, 124, 123, 0.9)'
    ctx.lineWidth = 1
    ctx.setLineDash([6, 4])
    ctx.strokeRect(s, s, w - s * 2, h - s * 2)
    ctx.setLineDash([])
  }

  const onTouchStart = (e: any) => {
    const { x, y } = getCanvasPoint(e, 'designer-canvas')
    const scale = mm2px()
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
    if (!drag) return
    if (IS_H5 && e.type?.startsWith('mouse') && e.buttons === 0) return
    const { x, y } = getCanvasPoint(e, 'designer-canvas')
    const scale = mm2px()
    const next: FreeArtwork = JSON.parse(JSON.stringify(artwork))
    const l = next[side].layers.find((it) => it.id === drag.id)
    if (!l) return
    l.x = Math.min(Math.max((x - drag.offsetX) / scale, 0), CARD_W - l.w)
    l.y = Math.min(Math.max((y - drag.offsetY) / scale, 0), CARD_H - l.h)
    onChange(next)
    redraw(next)
  }

  const onTouchEnd = () => {
    dragRef.current = null
  }

  const updateLayer = (id: string, patch: Partial<FreeArtwork['front']['layers'][number]>) => {
    const next: FreeArtwork = JSON.parse(JSON.stringify(artwork))
    const l = next[side].layers.find((it) => it.id === id)
    if (l) Object.assign(l, patch)
    onChange(next)
    redraw(next)
  }

  const addTextLayer = () => {
    const id = `text_${layerSeq++}`
    const next: FreeArtwork = JSON.parse(JSON.stringify(artwork))
    next[side].layers.push({
      id, type: 'text', content: '新文字', x: 10, y: 40, w: 30, h: 6,
      fontSize: 10, color: isLightColor(artwork[side].bgColor || '') ? '#1F2329' : '#FFFFFF', visible: true,
    })
    onChange(next)
    redraw(next, side, id)
    setSelectedId(id)
  }

  const switchSide = (s: SideKey) => {
    setSide(s)
    setSelectedId('')
    redraw(artwork, s, '')
    initBgPreviews(artwork[s].bgColor)
  }

  const currentLayers = artwork[side].layers
  const selectedLayer = currentLayers.find((l) => l.id === selectedId)

  return (
    <View className='free-editor'>
      <View className='free-editor__sides'>
        <Text className={`free-editor__side ${side === 'front' ? 'free-editor__side--active' : ''}`} onClick={() => switchSide('front')}>正面</Text>
        <Text className={`free-editor__side ${side === 'back' ? 'free-editor__side--active' : ''}`} onClick={() => switchSide('back')}>背面</Text>
      </View>
      <View className='free-editor__canvas-wrap'>
        <Canvas
          type='2d'
          id='designer-canvas'
          className='free-editor__canvas'
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          {...(IS_H5 ? { onMouseDown: onTouchStart, onMouseMove: onTouchMove, onMouseUp: onTouchEnd } : {})}
        />
        <Text className='free-editor__hint'>85.6 × 54 mm 自由图层模式 · 虚线内为 3mm 安全区，红色为芯片禁印区，拖动可移动图层</Text>
      </View>

      <View className='card'>
        <Text className='text-title'>背景（{side === 'front' ? '正面' : '背面'}）</Text>
        <Text className='free-editor__bg-group'>动态同款</Text>
        <ScrollView scrollX className='free-editor__bgs'>
          {DYN_TEMPLATES.map((t) => (
            <View
              key={t.id}
              className={`free-editor__bg-item ${genBgTemplateId(artwork[side].bgArt) === t.id ? 'free-editor__bg-item--active' : ''}`}
              onClick={() => {
                const next: FreeArtwork = JSON.parse(JSON.stringify(artwork))
                next[side].bgArt = GEN_PREFIX + t.id
                next[side].bgSeedText = profileName || 'TOU'
                next[side].bgColor = genartBaseColor(t.id)
                delete next[side].bgSeed
                onChange(next)
                redraw(next)
              }}
            >
              <Canvas type='2d' id={`bg-preview-gen-${t.id}`} className='free-editor__bg-preview' />
              <Text className='free-editor__bg-name'>{t.name}</Text>
            </View>
          ))}
        </ScrollView>
        <Text className='free-editor__bg-group'>生成纹理</Text>
        <ScrollView scrollX className='free-editor__bgs'>
          {BG_TEMPLATES.map((t) => (
            <View
              key={t.id}
              className={`free-editor__bg-item ${(artwork[side].bgArt || 'none') === t.id ? 'free-editor__bg-item--active' : ''}`}
              onClick={() => {
                const next: FreeArtwork = JSON.parse(JSON.stringify(artwork))
                if (t.id === 'none') {
                  delete next[side].bgArt
                  delete next[side].bgSeed
                  delete next[side].bgSeedText
                } else {
                  next[side].bgArt = t.id
                  next[side].bgSeed = Math.floor(Math.random() * 1e6)
                  delete next[side].bgSeedText
                }
                onChange(next)
                redraw(next)
              }}
            >
              <Canvas type='2d' id={`bg-preview-${t.id}`} className='free-editor__bg-preview' />
              <Text className='free-editor__bg-name'>{t.name}</Text>
            </View>
          ))}
        </ScrollView>
      </View>

      <View className='card'>
        <View className='row--between'>
          <Text className='text-title'>图层（{side === 'front' ? '正面' : '背面'}）</Text>
          <Text className='free-editor__add' onClick={addTextLayer}>+ 添加文字</Text>
        </View>
        {currentLayers.map((l) => (
          <View
            key={l.id}
            className={`free-editor__layer ${selectedId === l.id ? 'free-editor__layer--active' : ''}`}
            onClick={() => {
              setSelectedId(l.id)
              redraw(artwork, side, l.id)
            }}
          >
            <Text>{l.type === 'text' ? `文字：${l.content}` : l.type === 'qrcode' ? '二维码' : l.type === 'nfc' ? 'NFC 标记' : '图片'}</Text>
            <Text
              className='free-editor__layer-toggle'
              onClick={(e) => {
                e.stopPropagation()
                updateLayer(l.id, { visible: !l.visible })
              }}
            >
              {l.visible ? '显示' : '隐藏'}
            </Text>
          </View>
        ))}
        {selectedLayer?.type === 'text' && (
          <View className='free-editor__props'>
            <View className='form-item'>
              <Text className='form-item__label'>文字内容</Text>
              <Input className='form-item__input' value={selectedLayer.content} onInput={(e) => updateLayer(selectedLayer.id, { content: e.detail.value })} />
            </View>
            <View className='row--between free-editor__prop-row'>
              <Text className='form-item__label'>字号（{selectedLayer.fontSize}pt）</Text>
              <View className='row'>
                <Button className='btn btn--ghost free-editor__step' onClick={() => updateLayer(selectedLayer.id, { fontSize: Math.max(4, (selectedLayer.fontSize || 10) - 1) })}>-</Button>
                <Button className='btn btn--ghost free-editor__step' onClick={() => updateLayer(selectedLayer.id, { fontSize: Math.min(30, (selectedLayer.fontSize || 10) + 1) })}>+</Button>
              </View>
            </View>
            <View className='free-editor__colors'>
              {FONT_COLORS.map((c) => (
                <View
                  key={c}
                  className={`free-editor__color ${selectedLayer.color === c ? 'free-editor__color--active' : ''}`}
                  style={{ background: c }}
                  onClick={() => updateLayer(selectedLayer.id, { color: c })}
                />
              ))}
            </View>
          </View>
        )}
      </View>
      {template && <Text className='free-editor__tpl-tip'>当前系列：{template.name}</Text>}
    </View>
  )
}
