// 页面主题根容器：挂载主题 class + 注入 CSS 变量，所有页面统一包一层
import { View } from '@tarojs/components'
import { PropsWithChildren } from 'react'
import { useTheme } from '@/themes'
import './index.scss'

export default function ThemeRoot({ children }: PropsWithChildren) {
  const { themeClass, themeStyle } = useTheme()
  return (
    <View className={`theme-root ${themeClass}`} style={themeStyle}>
      {children}
    </View>
  )
}
