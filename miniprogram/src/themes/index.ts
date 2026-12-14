// 主题运行时：读取/切换/持久化主题与外观偏好，向页面根节点注入 CSS 变量
// 小程序端做法：根 View 挂主题 class + data-theme + 内联 CSS 变量，变量随节点树向下继承
import Taro from '@tarojs/taro'
import { useEffect, useState } from 'react'
import {
  AppearanceMode,
  DEFAULT_THEME_ID,
  getThemeById,
  isDarkTheme,
  normalizeThemeId,
  ThemeId,
  ThemeToken,
} from './tokens'
import { updateMyTheme } from '@/api/user'

export type { AppearanceMode, ThemeId } from './tokens'

const THEME_STORAGE_KEY = 'tou_theme_id'
const APPEARANCE_STORAGE_KEY = 'tou_appearance'
export const THEME_CHANGED_EVENT = 'themeChanged'

export function getThemeId(): ThemeId {
  try {
    const stored = Taro.getStorageSync(THEME_STORAGE_KEY)
    return normalizeThemeId(stored) || DEFAULT_THEME_ID
  } catch {
    return DEFAULT_THEME_ID
  }
}

export function getTheme(id?: string): ThemeToken {
  return getThemeById(id || getThemeId())
}

export function getAppearance(): AppearanceMode {
  try {
    const stored = Taro.getStorageSync(APPEARANCE_STORAGE_KEY)
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
  } catch {
    // ignore
  }
  return 'system'
}

export function resolveSystemThemeId(): ThemeId {
  try {
    return Taro.getSystemInfoSync().theme === 'dark' ? 'glass-night' : 'glass-day'
  } catch {
    return 'glass-day'
  }
}

export function getThemeClass(id?: string): string {
  return `theme-${id || getThemeId()}`
}

function persistTheme(id: ThemeId) {
  Taro.setStorageSync(THEME_STORAGE_KEY, id)
  Taro.eventCenter.trigger(THEME_CHANGED_EVENT, id)
}

let lastNavBarKey = ''

/** 同步原生导航栏配色（按主题明暗缓存，避免重复调用闪烁） */
export function syncNavigationBar(theme: ThemeToken) {
  if (process.env.TARO_ENV !== 'weapp') return
  const key = `${theme.id}:${theme.vars['--background']}`
  if (key === lastNavBarKey) return
  lastNavBarKey = key
  Taro.setNavigationBarColor({
    frontColor: theme.scheme === 'dark' ? '#ffffff' : '#000000',
    backgroundColor: theme.vars['--background'],
  }).catch(() => {
    lastNavBarKey = ''
  })
}

async function notifyServerTheme(id: ThemeId) {
  try {
    await updateMyTheme(id)
  } catch (e) {
    console.warn('[theme] 同步服务端主题失败', e)
  }
}

/** 切换指定主题（含会员主题预览）：本地持久化 + 事件广播 + 同步服务端 */
export async function applyTheme(id: string): Promise<void> {
  const normalized = normalizeThemeId(id) || DEFAULT_THEME_ID
  const theme = getThemeById(normalized)
  Taro.setStorageSync(APPEARANCE_STORAGE_KEY, theme.scheme)
  persistTheme(normalized)
  syncNavigationBar(theme)
  await notifyServerTheme(normalized)
}

/** 切换外观偏好：跟随系统 / 浅色 / 深色 */
export async function applyAppearance(mode: AppearanceMode): Promise<void> {
  Taro.setStorageSync(APPEARANCE_STORAGE_KEY, mode)
  const targetId =
    mode === 'light' ? 'glass-day' : mode === 'dark' ? 'glass-night' : resolveSystemThemeId()
  const theme = getThemeById(targetId)
  persistTheme(targetId)
  syncNavigationBar(theme)
  await notifyServerTheme(targetId)
}

/** 系统主题变化时调用：仅在「跟随系统」模式下自动切换 */
export async function syncSystemTheme(): Promise<void> {
  if (getAppearance() !== 'system') return
  const targetId = resolveSystemThemeId()
  if (targetId === getThemeId()) return
  persistTheme(targetId)
  syncNavigationBar(getThemeById(targetId))
  await notifyServerTheme(targetId)
}

export function useTheme() {
  const [themeId, setThemeId] = useState<ThemeId>(getThemeId())
  const [appearance, setAppearanceState] = useState<AppearanceMode>(getAppearance())

  useEffect(() => {
    const handler = (id: ThemeId) => {
      setThemeId(id)
      setAppearanceState(getAppearance())
    }
    Taro.eventCenter.on(THEME_CHANGED_EVENT, handler)
    return () => {
      Taro.eventCenter.off(THEME_CHANGED_EVENT, handler)
    }
  }, [])

  const theme = getThemeById(themeId)
  return {
    theme,
    themeId,
    appearance,
    isDark: isDarkTheme(themeId),
    themeClass: `theme-${themeId}`,
    themeStyle: theme.vars as React.CSSProperties,
    setTheme: applyTheme,
    setAppearance: applyAppearance,
  }
}
