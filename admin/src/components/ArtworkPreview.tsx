import { useMemo, useState } from 'react'
import { Tag, Tree, Typography } from 'antd'
import type { Artwork, ArtworkLayer } from '@/types'

/** mm → px 缩放比例 */
const SCALE = 4

const layerTypeLabel: Record<ArtworkLayer['type'], string> = {
  text: '文字',
  image: '图片',
  qrcode: '二维码',
  nfc: 'NFC标记',
}

/** 单面画布：按 artwork 图层数据用绝对定位 div 渲染占位框 + 安全区/出血参考线 */
function SideCanvas({ title, layers, artwork }: { title: string; layers: ArtworkLayer[]; artwork: Artwork }) {
  const { w, h } = artwork.size
  const { bleed, safe } = artwork
  const chip = artwork.chipZone
  const width = w * SCALE
  const height = h * SCALE

  return (
    <div style={{ textAlign: 'center' }}>
      <Typography.Text strong>{title}</Typography.Text>
      <div
        style={{
          position: 'relative',
          width,
          height,
          margin: '8px auto',
          border: '1px solid #d9d9d9',
          background: '#fff',
          overflow: 'hidden',
        }}
      >
        {/* 图层占位框 */}
        {layers.map((l) => {
          // 坐标系：artwork 中 x/y 以含出血的画布左上角为原点（出血区为负值）
          const style: React.CSSProperties = {
            position: 'absolute',
            left: (l.x + bleed) * SCALE,
            top: (l.y + bleed) * SCALE,
            width: l.w * SCALE,
            height: l.h * SCALE,
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: Math.max(10, (l.fontSize ?? 8) * 1.2),
            overflow: 'hidden',
          }

          if (l.type === 'text') {
            return (
              <div key={l.id} style={{ ...style, color: l.color, fontWeight: 600, justifyContent: 'flex-start' }}>
                {l.content}
              </div>
            )
          }
          if (l.type === 'image') {
            return (
              <div
                key={l.id}
                style={{
                  ...style,
                  background: l.color ?? '#eee',
                  opacity: 0.6,
                  border: '1px dashed #999',
                  color: '#666',
                  fontSize: 12,
                }}
              >
                图片
              </div>
            )
          }
          if (l.type === 'qrcode') {
            return (
              <div
                key={l.id}
                style={{
                  ...style,
                  border: '2px solid #333',
                  background: 'repeating-conic-gradient(#000 0% 25%, #fff 0% 50%) 0 0 / 12px 12px',
                  opacity: 0.8,
                }}
              />
            )
          }
          // nfc 标记
          return (
            <div
              key={l.id}
              style={{
                ...style,
                border: '2px dashed #fa8c16',
                borderRadius: '50%',
                color: '#fa8c16',
                fontSize: 11,
              }}
            >
              NFC
            </div>
          )
        })}

        {/* 出血参考线（红色虚线，画布边缘内缩 bleed） */}
        <div style={{ position: 'absolute', inset: 0, border: '1px dashed #ff4d4f', pointerEvents: 'none' }} />
        {/* 安全区参考线（绿色虚线，卡面内缩 safe） */}
        <div
          style={{
            position: 'absolute',
            left: (bleed + safe) * SCALE,
            top: (bleed + safe) * SCALE,
            width: (w - safe * 2) * SCALE,
            height: (h - safe * 2) * SCALE,
            border: '1px dashed #52c41a',
            pointerEvents: 'none',
          }}
        />
        {/* 芯片/天线禁印区（灰色遮罩） */}
        <div
          style={{
            position: 'absolute',
            left: (chip.x + bleed) * SCALE - chip.r * SCALE,
            top: (chip.y + bleed) * SCALE - chip.r * SCALE,
            width: chip.r * 2 * SCALE,
            height: chip.r * 2 * SCALE,
            borderRadius: '50%',
            background: 'rgba(0,0,0,0.12)',
            border: '1px dashed #8c8c8c',
            pointerEvents: 'none',
          }}
        />
      </div>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {w} × {h} mm ｜ 出血 {bleed}mm（红）｜ 安全区 {safe}mm（绿）｜ 灰圆=芯片禁印区
      </Typography.Text>
    </div>
  )
}

/** artwork JSON 结构化预览：正反面图层树 + 占位画布渲染 */
export default function ArtworkPreview({ artwork }: { artwork: Artwork }) {
  const [side, setSide] = useState<'front' | 'back'>('front')

  const treeData = useMemo(
    () =>
      (['front', 'back'] as const).map((s) => ({
        title: s === 'front' ? '正面' : '背面',
        key: s,
        children: artwork.sides[s].layers.map((l) => ({
          title: `${l.name}（${layerTypeLabel[l.type]} ${l.w}×${l.h}mm @ ${l.x},${l.y}）`,
          key: `${s}-${l.id}`,
        })),
      })),
    [artwork],
  )

  return (
    <div style={{ display: 'flex', gap: 24 }}>
      <div style={{ width: 300, flexShrink: 0 }}>
        <Typography.Title level={5}>图层树</Typography.Title>
        <Tree defaultExpandAll treeData={treeData} onSelect={(keys) => keys[0] && setSide(String(keys[0]).split('-')[0] as 'front' | 'back')} />
        <div style={{ marginTop: 8 }}>
          <Tag color={side === 'front' ? 'blue' : 'default'}>当前画布：{side === 'front' ? '正面' : '背面'}</Tag>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
        <div onClick={() => setSide('front')} style={{ cursor: 'pointer', opacity: side === 'front' ? 1 : 0.55 }}>
          <SideCanvas title="正面" layers={artwork.sides.front.layers} artwork={artwork} />
        </div>
        <div onClick={() => setSide('back')} style={{ cursor: 'pointer', opacity: side === 'back' ? 1 : 0.55 }}>
          <SideCanvas title="背面" layers={artwork.sides.back.layers} artwork={artwork} />
        </div>
      </div>
    </div>
  )
}
