import { Image, Text, View } from '@tarojs/components'
import type { CSSProperties } from 'react'
import type { GridArtwork, GridItem, IdentityAssets } from '@/api/types'
import PtIcon from '@/components/PtIcon'
import { resolveMediaUrl } from '@/config'
import {
  defaultFontSize,
  defaultMarker,
  FIELD_LABELS,
  gridDims,
  hasMarkerIcon,
  PRINT_PALETTES,
  qrReserveCells,
} from '@/utils/printGrid'

export interface GridCardViewProps {
  artwork: GridArtwork
  side: 'front' | 'back'
  assets?: IdentityAssets | null
  selectedId?: string
  conflictCells?: number[]
  targetCells?: number[]
  targetInvalid?: boolean
  editable?: boolean
  stageId?: string
  onCellClick?: (index: number) => void
  onItemClick?: (id: string) => void
  onItemTouchStart?: (e: any, item: GridItem) => void
}

export default function GridCardView({
  artwork,
  side,
  assets,
  selectedId,
  conflictCells = [],
  targetCells = [],
  targetInvalid = false,
  editable = false,
  stageId = 'print-grid-stage',
  onCellClick,
  onItemClick,
  onItemTouchStart,
}: GridCardViewProps) {
  const { cols, rows } = gridDims(artwork.orientation)
  const palette = PRINT_PALETTES[artwork.palette] || PRINT_PALETTES[0]
  const items = artwork[side].filter((item) => !item.hidden)
  const reserved = side === 'back' ? qrReserveCells(artwork.orientation) : []
  const qrItem = artwork.back.find((item) => item.id === 'qr')
  const iconColor = palette.ink

  const cellClass = (index: number): string => {
    const occupied = items.some((item) => item.cells.includes(index))
    const classes = ['pg-cell']
    if (occupied) classes.push('pg-cell--occupied')
    if (!qrItem && reserved.includes(index)) classes.push('pg-cell--qr')
    if (conflictCells.includes(index)) classes.push('pg-cell--conflict')
    if (targetCells.includes(index)) classes.push(targetInvalid ? 'pg-cell--invalid' : 'pg-cell--target')
    return classes.join(' ')
  }

  const renderContent = (item: GridItem) => {
    const label = FIELD_LABELS[item.id] || item.id
    if (item.id === 'qr') {
      return artwork.qr_image ? (
        <Image className='pg-field__qr-img' src={resolveMediaUrl(artwork.qr_image)} mode='aspectFit' />
      ) : (
        <View className='pg-field__qr-empty'>
          <PtIcon name='workshop-qr' size={30} color={iconColor} />
          <Text className='pg-field__qr-tip'>待上传码</Text>
        </View>
      )
    }
    if (item.id === 'avatar' || item.id === 'logo') {
      const src = item.image || (item.id === 'avatar' ? assets?.avatar : assets?.brand_logo)
      return src ? (
        <Image className='pg-field__photo' src={resolveMediaUrl(src)} mode='aspectFill' />
      ) : (
        <View className='pg-field__photo-empty' style={{ borderColor: iconColor, color: iconColor }}>
          <PtIcon name={item.id === 'avatar' ? 'nav-account' : 'card-logo'} size={30} color={iconColor} />
          <Text>待上传{label}</Text>
        </View>
      )
    }
    const value = (item.text ?? (assets?.[item.id as keyof IdentityAssets] as string | undefined) ?? '').trim()
    const marker = item.id === 'name' ? 'plain' : item.marker || defaultMarker(item.id)
    const showIcon = marker === 'icon' && hasMarkerIcon(item.id)
    const iconName = showIcon ? (item.id === 'website' ? 'card-website' : item.id === 'role' ? 'field-role' : item.id === 'org' ? 'field-organization' : item.id === 'bio' ? 'field-bio' : item.id === 'phone' ? 'contact-phone' : item.id === 'email' ? 'contact-email' : item.id === 'wechat' ? 'contact-wechat' : item.id === 'douyin' ? 'contact-douyin' : item.id === 'red' ? 'contact-xiaohongshu' : 'card-detail') : undefined
    return (
      <View className='pg-field__content'>
        {iconName && <PtIcon name={iconName} size={24} color={iconColor} className='pg-field__icon' />}
        <Text className='pg-field__text'>
          {marker === 'prefix' ? `${label}：` : ''}
          {value || (editable ? `填写${label}` : '')}
        </Text>
      </View>
    )
  }

  const style: CSSProperties = {
    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
    aspectRatio: artwork.orientation === 'landscape' ? '85 / 54' : '54 / 85',
    background: palette.paper,
    color: palette.ink,
    ['--pg-accent' as string]: palette.accent,
  }

  return (
    <View className={`pg-card-wrap ${artwork.orientation === 'landscape' ? 'pg-card-wrap--landscape' : ''}`}>
      <View id={stageId} className={`pg-grid ${editable ? 'pg-grid--editable' : 'pg-grid--preview'}`} style={style}>
        {Array.from({ length: cols * rows }, (_, index) => (
          <View
            key={index}
            className={cellClass(index)}
            onClick={() => editable && onCellClick?.(index)}
          >
            {editable && !qrItem && index === reserved[0] && (
              <Text className='pg-cell__qr-label'>微信码区</Text>
            )}
          </View>
        ))}

        {items.map((item) => {
          const start = item.cells[0]
          const col = start % cols
          const row = Math.floor(start / cols)
          const isSelected = editable && item.id === selectedId
          const itemStyle: CSSProperties = {
            left: `calc(${(col / cols) * 100}% + 3rpx)`,
            top: `calc(${(row / rows) * 100}% + 3rpx)`,
            width: `calc(${(item.w / cols) * 100}% - 6rpx)`,
            height: `calc(${(item.h / rows) * 100}% - 6rpx)`,
            fontSize: `${item.size || defaultFontSize(item.id)}px`,
          }
          return (
            <View
              key={item.id}
              className={`pg-field ${item.direction === 'vertical' ? 'pg-field--vertical' : ''} ${
                item.id === 'name' ? 'pg-field--name' : ''
              } ${isSelected ? 'pg-field--selected' : ''}`}
              style={itemStyle}
              onTouchStart={(e) => editable && onItemTouchStart?.(e, item)}
              onClick={(e) => {
                e.stopPropagation()
                if (editable) onItemClick?.(item.id)
              }}
            >
              {renderContent(item)}
            </View>
          )
        })}

        {artwork.show_nfc_sticker && (
          <View className='pg-sticker' style={{ background: palette.accent }}>
            <Text>NFC</Text>
          </View>
        )}
      </View>
      <View className='pg-safe-caption'>
        <Text>54 × 85 mm {artwork.orientation === 'landscape' ? '横版（10×4）' : '竖版（4×10）'} · 粉色虚线内为安全区</Text>
      </View>
    </View>
  )
}
