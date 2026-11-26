// 用户接口
import { request } from './request'
import { ThemeInfo, User } from './types'

/** 当前用户信息 */
export function getMyInfo(): Promise<User> {
  return request({ url: '/users/me' })
}

/** 启用主题列表（用于本地主题 code -> 服务端数值 theme_id 映射） */
export function getThemes(): Promise<ThemeInfo[]> {
  return request({ url: '/themes' })
}

let themeIdCache: Record<string, number> | null = null

/**
 * 同步主题偏好（ADR/PRD 主题体系）。
 * 入参为本地主题 code（business / minimal-tech），服务端契约为数值 theme_id，
 * 这里先查 /api/themes 按 code 映射后再同步；查不到则跳过（静默容错）。
 */
export async function updateMyTheme(themeCode: string): Promise<void> {
  if (!themeIdCache) {
    const list = await getThemes()
    themeIdCache = {}
    for (const t of list) {
      themeIdCache[t.code] = t.theme_id
    }
  }
  const themeId = themeIdCache[themeCode]
  if (themeId == null) return
  return request({
    url: '/users/me/theme',
    method: 'PUT',
    data: { theme_id: themeId },
    silent: true,
  })
}
