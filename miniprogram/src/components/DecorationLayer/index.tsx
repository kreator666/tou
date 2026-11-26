// 装饰叠加层（展示用，ADR-009）
// 所有展示模式（canvas/video/template）共用：绝对定位铺满父容器，
// 装饰位置 x/y∈[0,1]、scale∈[0.5,2]，颜色取当前模板 accent 或主题主色
import { View } from '@tarojs/components'
import { DynamicDecoration } from '@/api/types'
import { decorationDataUri } from '@/dynamic/decorations'
import './index.scss'

export interface DecorationLayerProps {
  decorations?: DynamicDecoration[] | null
  /** 装饰颜色（模板 accent 或主题主色） */
  color: string
  /** 基准尺寸 px（scale=1 时的边长），默认 28 */
  baseSize?: number
}

export default function DecorationLayer({ decorations, color, baseSize = 28 }: DecorationLayerProps) {
  if (!decorations || decorations.length === 0) return null
  return (
    <View className='decoration-layer'>
      {decorations.map((d, i) => (
        <View
          key={`${d.id}-${i}`}
          className='decoration-layer__item'
          style={{
            left: `${d.x * 100}%`,
            top: `${d.y * 100}%`,
            width: `${baseSize}px`,
            height: `${baseSize}px`,
            transform: `translate(-50%, -50%) scale(${d.scale})`,
            backgroundImage: `url("${decorationDataUri(d.id, color)}")`,
          }}
        />
      ))}
    </View>
  )
}
