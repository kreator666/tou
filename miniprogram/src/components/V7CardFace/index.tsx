import { Image, Text, View } from '@tarojs/components'
import type { CSSProperties } from 'react'
import type {
  AvatarConfig,
  CardLayoutMode,
  CardOrientation,
  LayoutItem,
  SurfaceConfig,
} from '@/api/types'
import { OverlayImage, OverlayText, OverlayView } from '@/components/Overlay'
import V7CardStage from '@/components/V7CardStage'
import { resolveMediaUrl } from '@/config'
import { IS_H5 } from '@/utils/canvas'
import {
  CARD_FIELD_LABELS,
  formatItemLabel,
  getAvatarStyle,
  getItemSpan,
  getItemWidth,
  GRID_CELL_COUNT,
  gridCellPoint,
} from '@/utils/cardLayout'
import './index.scss'

export interface V7CardFaceProps {
  items: LayoutItem[]
  fields: Record<string, string>
  mode?: CardLayoutMode
  orientation?: CardOrientation
  themeKey?: string
  surfaceConfig?: SurfaceConfig | null
  avatarUrl?: string
  avatarConfig?: AvatarConfig | null
  showPrefixes?: boolean
  staticFrame?: boolean
  /**
   * 纯 WebView 静态渲染：不创建 canvas，头像/文字用普通 View/Image/Text 而非 cover-view。
   * cover-view 与 canvas 属小程序原生层，不跟随 scroll-view 滚动、不吃祖先 transform:scale，
   * 嵌在滚动列表里滑动时头像/名字会相对卡片漂移；列表缩略图请开启本模式。
   */
  plain?: boolean
  selectedId?: string | null
  overflowIds?: string[]
  editable?: boolean
  showGrid?: boolean
  statusText?: string
  className?: string
  stageId?: string
  onItemTouchStart?: (e: any, item: LayoutItem) => void
  onAvatarTouchStart?: (e: any) => void
  onStageTouchStart?: (e: any) => void
  onStageTouchMove?: (e: any) => void
  onStageTouchEnd?: (e: any) => void
  onGridCellClick?: (index: number) => void
}

export default function V7CardFace({
  items,
  fields,
  mode = 'free',
  orientation = 'portrait',
  themeKey = 'flow',
  surfaceConfig,
  avatarUrl,
  avatarConfig,
  showPrefixes = false,
  staticFrame = false,
  plain = false,
  selectedId,
  overflowIds = [],
  editable = false,
  showGrid = false,
  statusText,
  className = '',
  stageId,
  onItemTouchStart,
  onAvatarTouchStart,
  onStageTouchStart,
  onStageTouchMove,
  onStageTouchEnd,
  onGridCellClick,
}: V7CardFaceProps) {
  const isGrid = mode === 'grid'
  const visibleItems = items.filter((item) => !item.hidden)
  const FaceView: any = plain ? View : OverlayView
  const FaceText: any = plain ? Text : OverlayText
  const FaceImage: any = plain ? Image : OverlayImage

  return (
    <View
      id={stageId}
      className={`v7-card-face ${IS_H5 ? '' : 'v7-card-face--weapp'} v7-card-face--${orientation} ${isGrid ? 'v7-card-face--grid' : ''} ${editable ? 'v7-card-face--editable' : ''} ${className}`}
      catchMove={editable}
      onTouchStart={onStageTouchStart}
      onTouchMove={onStageTouchMove}
      onTouchEnd={onStageTouchEnd}
      onTouchCancel={onStageTouchEnd}
    >
      <V7CardStage
        themeKey={themeKey}
        surfaceConfig={surfaceConfig}
        staticFrame={staticFrame}
        plain={plain}
        className='v7-card-face__stage'
      />
      {isGrid && showGrid && (
        <FaceView className='v7-card-face__grid'>
          {Array.from({ length: GRID_CELL_COUNT }, (_, index) => {
            const point = gridCellPoint(index)
            const occupant = visibleItems.find(
              (item) =>
                Math.abs(item.y - point.y) < 1 &&
                point.x >= item.x &&
                point.x < item.x + 25 * getItemSpan(item)
            )
            const state = occupant
              ? occupant.id === selectedId
                ? 'selected'
                : 'occupied'
              : 'empty'
            return (
              <FaceView
                key={index}
                className={`v7-card-face__cell v7-card-face__cell--${state}`}
                onClick={() => onGridCellClick?.(index)}
              />
            )
          })}
        </FaceView>
      )}
      {avatarConfig?.visible !== false && (
        <FaceView
          className={`v7-card-face__avatar ${selectedId === '__avatar__' ? 'v7-card-face__avatar--selected' : ''}`}
          style={getAvatarStyle(avatarConfig)}
          data-item-id='__avatar__'
          onTouchStart={(e: any) => onAvatarTouchStart?.(e)}
        >
          {avatarUrl ? (
            <FaceImage className='v7-card-face__avatar-img' src={resolveMediaUrl(avatarUrl)} mode='aspectFill' />
          ) : (
            <FaceView className='v7-card-face__avatar-fallback'>
              <FaceText>{(fields.name || '碰').slice(0, 1)}</FaceText>
            </FaceView>
          )}
        </FaceView>
      )}
      {visibleItems.map((item) => {
        const label = formatItemLabel(item, fields, showPrefixes)
        if (!label) return null
        const style: CSSProperties = {
          left: `${item.x}%`,
          top: `${item.y}%`,
          width: `${getItemWidth(item, mode)}%`,
          fontSize: `${item.size}px`,
        }
        const overflow = overflowIds.includes(item.id)
        const selected = item.id === selectedId
        return (
          <FaceView
            key={item.id}
            className={`v7-card-face__block ${item.field === 'name' ? 'v7-card-face__block--name' : ''} ${item.field === 'bio' ? 'v7-card-face__block--bio' : ''} ${selected ? 'v7-card-face__block--selected' : ''} ${overflow ? 'v7-card-face__block--overflow' : ''}`}
            style={style}
            data-item-id={item.id}
            onTouchStart={(e: any) => onItemTouchStart?.(e, item)}
          >
            {IS_H5 || plain ? label : <OverlayView className='v7-card-face__block-text'>{label}</OverlayView>}
            {isGrid && editable && selected && (
              <FaceText className='v7-card-face__block-tag'>
                {CARD_FIELD_LABELS[item.field || ''] || '文本'} · {getItemSpan(item)}格
              </FaceText>
            )}
          </FaceView>
        )
      })}
      {statusText && <FaceView className='v7-card-face__status'>{statusText}</FaceView>}
    </View>
  )
}
