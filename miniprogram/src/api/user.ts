// 用户接口
import { request } from './request'
import { HomepageInfo, HomepageUrllinkInfo, IdentityAssets, ThemeInfo, User } from './types'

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
 * 同步主题偏好。
 * 优先下发 V7 theme_code；若服务端返回了对应数值 theme_id，一并携带兼容旧版后端。
 */
export async function updateMyTheme(themeCode: string): Promise<void> {
  if (!themeIdCache) {
    try {
      const list = await getThemes()
      themeIdCache = {}
      for (const t of list) {
        themeIdCache[t.code] = t.theme_id
      }
    } catch {
      themeIdCache = {}
    }
  }
  const themeId = themeIdCache[themeCode]
  return request({
    url: '/users/me/theme',
    method: 'PUT',
    data: {
      theme_code: themeCode,
      ...(themeId != null ? { theme_id: themeId } : {}),
    },
    silent: true,
  })
}

/** 读取公共信息资产 */
export function getIdentityAssets(): Promise<IdentityAssets> {
  return request({ url: '/users/me/assets' })
}

/** 保存公共信息资产 */
export function updateIdentityAssets(data: IdentityAssets): Promise<IdentityAssets> {
  return request({ url: '/users/me/assets', method: 'PUT', data })
}

/** 获取用户唯一公开主页 URL 与 token */
export function getMyHomepage(): Promise<HomepageInfo> {
  return request({ url: '/users/me/homepage' })
}

/** 获取唯一主页的小程序 URL Link（微信内点开直接唤起小程序收卡页） */
export function getMyHomepageUrllink(): Promise<HomepageUrllinkInfo> {
  return request({ url: '/users/me/homepage/urllink' })
}
