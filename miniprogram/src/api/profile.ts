// 名片接口
import { request } from './request'
import { Profile } from './types'

/** 我的名片（无名片时 data 为 null） */
export function getMyProfile(): Promise<Profile | null> {
  return request({ url: '/profiles/mine' })
}

/** 创建名片 */
export function createProfile(data: Partial<Profile>): Promise<Profile> {
  return request({ url: '/profiles', method: 'POST', data })
}

/** 编辑名片（含 contacts 数组与字段级可见性） */
export function updateProfile(
  profileId: number | string,
  data: Partial<Profile>
): Promise<Profile> {
  return request({ url: `/profiles/${profileId}`, method: 'PUT', data })
}
