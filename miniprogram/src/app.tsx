// 应用入口
import { PropsWithChildren } from 'react'
import Taro, { useLaunch } from '@tarojs/taro'
import { getToken } from '@/api/request'
import { getThemeId } from '@/themes'
import './app.scss'
// H5 桌面端限宽样式（平台差异文件：h5 引入 scss，weapp 为空实现）
import '@/styles/h5-desktop'

function App({ children }: PropsWithChildren) {
  useLaunch(() => {
    // 启动时读取持久化主题（注入在各页面 ThemeRoot 中完成）
    const themeId = getThemeId()
    console.log('[app] 启动，主题:', themeId)
    // 未登录直接进登录页（tab 页也有 requireAuth 兜底）
    if (!getToken()) {
      Taro.reLaunch({ url: '/pages/login/index' })
    }
  })

  return children
}

export default App
