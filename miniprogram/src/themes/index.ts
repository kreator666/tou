// 主题运行时：读取/切换/持久化主题，向页面根节点注入 CSS 变量
// 小程序端做法：根 View 挂主题 class + 内联 CSS 变量，变量随节点树向下继承
import Taro from '@tarojs/taro'
import { useEffect, useState } from 'react'
import { DEFAULT_THEME_ID, themes, ThemeToken } from './tokens'
import { updateMyTheme } from '@/api/user'

const THEME_STORAGE_KEY = 'tou_theme_id'

/** 读取当前主题 ID（storage 持久化，未设置时用默认） */
export function getThemeId(): string {
  try {
    return Taro.getStorageSync(THEME_STORAGE_KEY) || DEFAULT_THEME_ID
  } catch {
    return DEFAULT_THEME_ID
  }
}

export function getTheme(id?: string): ThemeToken {
  const themeId = id || getThemeId()
  return themes.find((t) => t.id === themeId) || themes[0]
}

/** 根节点 class 名，便于在 scss 中按主题覆写 */
export function getThemeClass(id?: string): string {
  return `theme-${id || getThemeId()}`
}

/**
 * 切换主题：本地持久化 + 同步服务端（PUT /api/users/me/theme）。
 * 服务端失败不阻塞本地切换（弱网容错），仅静默记录。
 */
export async function applyTheme(id: string): Promise<void> {
  Taro.setStorageSync(THEME_STORAGE_KEY, id)
  // 触发全局事件，各页面 useTheme 监听刷新
  Taro.eventCenter.trigger('themeChanged', id)
  try {
    await updateMyTheme(id)
  } catch (e) {
    console.warn('[theme] 同步服务端主题失败', e)
  }
}

/** 主题变化事件名 */
export const THEME_CHANGED_EVENT = 'themeChanged'

/** 页面内使用主题的 Hook：返回主题 token / class / CSS 变量样式对象 */
export function useTheme() {
  const [themeId, setThemeId] = useState(getThemeId())

  useEffect(() => {
    const handler = (id: string) => setThemeId(id)
    Taro.eventCenter.on(THEME_CHANGED_EVENT, handler)
    return () => {
      Taro.eventCenter.off(THEME_CHANGED_EVENT, handler)
    }
  }, [])

  const theme = getTheme(themeId)
  return {
    theme,
    themeId,
    themeClass: `theme-${themeId}`,
    themeStyle: theme.vars as React.CSSProperties,
  }
}
