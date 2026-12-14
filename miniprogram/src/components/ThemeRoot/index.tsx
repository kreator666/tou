// 页面主题根容器：挂载主题 class + data-theme + CSS 变量 + 环境光背景
import { View } from '@tarojs/components'
import { PropsWithChildren, useEffect } from 'react'
import { useDidShow } from '@tarojs/taro'
import { syncNavigationBar, useTheme } from '@/themes'
import AmbientBackground from '@/components/AmbientBackground'
import H5TabBar from '@/components/H5TabBar'
import { syncTabBarSelected } from '@/custom-tab-bar/tabs'
import './index.scss'

interface ThemeRootProps {
  /** Tab 页传入索引，用于 H5 端挂载自定义导航并同步选中态 */
  tabIndex?: number
}

export default function ThemeRoot({ children, tabIndex }: PropsWithChildren<ThemeRootProps>) {
  const { theme, themeId, themeClass, themeStyle } = useTheme()

  useDidShow(() => {
    if (tabIndex !== undefined) syncTabBarSelected(tabIndex)
  })

  useEffect(() => {
    syncNavigationBar(theme)
  }, [theme])

  return (
    <View className={`theme-root ${themeClass}`} style={themeStyle} data-theme={themeId}>
      <AmbientBackground>{children}</AmbientBackground>
      {tabIndex !== undefined && <H5TabBar />}
    </View>
  )
}
