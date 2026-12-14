// 名片接口
import { request } from './request'
import { Profile } from './types'

/** 我的当前使用名片（无名片时 data 为 null） */
export function getMyProfile(): Promise<Profile | null> {
  return request({ url: '/profiles/mine' })
}

/** 我的全部名片列表 */
export function getProfiles(): Promise<Profile[]> {
  return request({ url: '/profiles' })
}

/** 新建名片（可从信息资产初始化） */
export function createProfile(data: Partial<Profile>): Promise<Profile> {
  return request({ url: '/profiles', method: 'POST', data })
}

/** 更新名片版式、联系方式与配置 */
export function updateProfile(
  profileId: number | string,
  data: Partial<Profile>
): Promise<Profile> {
  return request({ url: `/profiles/${profileId}`, method: 'PUT', data })
}

/** 设为当前使用名片（用户唯一公开主页随之切换内容） */
export function activateProfile(profileId: number | string): Promise<Profile> {
  return request({ url: `/profiles/${profileId}/activate`, method: 'POST' })
}

/** 删除名片 */
export function deleteProfile(profileId: number | string): Promise<void> {
  return request({ url: `/profiles/${profileId}`, method: 'DELETE' })
}
