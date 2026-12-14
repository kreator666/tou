import { View, Image } from '@tarojs/components'
import { PropsWithChildren } from 'react'
import { useTheme } from '@/themes'
import { AmbientKey } from '@/themes/tokens'
import glassDaySoft from '@/assets/ambient/glass-day-soft.svg'
import glassNightSoft from '@/assets/ambient/glass-night-soft.svg'
import memberDaySoft from '@/assets/ambient/member-day-soft.svg'
import memberNightSoft from '@/assets/ambient/member-night-soft.svg'
import './index.scss'

export const AMBIENT_IMAGES: Record<AmbientKey, string> = {
  'glass-day': glassDaySoft,
  'glass-night': glassNightSoft,
  'member-day': memberDaySoft,
  'member-night': memberNightSoft,
}

interface AmbientBackgroundProps {
  className?: string
  ambientKey?: AmbientKey
}

/** V2.3 静态环境光背景 + 内容层 */
export default function AmbientBackground({
  className = '',
  ambientKey,
  children,
}: PropsWithChildren<AmbientBackgroundProps>) {
  const { themeId } = useTheme()
  const src = AMBIENT_IMAGES[ambientKey || themeId] || AMBIENT_IMAGES['glass-day']

  return (
    <View className={`pt-ambient ${className}`}>
      <View className='pt-ambient__bg' aria-hidden>
        <Image className='pt-ambient__img' src={src} mode='aspectFill' />
      </View>
      <View className='pt-ambient__content'>{children}</View>
    </View>
  )
}
