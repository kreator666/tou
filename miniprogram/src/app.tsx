// 应用入口
import { PropsWithChildren } from 'react'
import Taro, { useLaunch } from '@tarojs/taro'
import { getThemeId, syncSystemTheme } from '@/themes'
import './app.scss'
// H5 桌面端限宽样式（平台差异文件：h5 引入 scss，weapp 为空实现）
import '@/styles/h5-desktop'

function App({ children }: PropsWithChildren) {
  useLaunch(() => {
    // 启动时按外观偏好（跟随系统/浅色/深色）解析并应用主题
    syncSystemTheme()
    const themeId = getThemeId()
    console.log('[app] 启动，主题:', themeId)
    if (typeof Taro.onThemeChange === 'function') {
      Taro.onThemeChange(() => {
        syncSystemTheme()
      })
    }
    // 登录拦截统一由各页面 useDidShow 的 requireAuth() 处理：
    // 在 useLaunch 阶段首页尚未完成 onLoad，同步 reLaunch 会触发 reLaunch:fail timeout。
  })

  return children
}

export default App
