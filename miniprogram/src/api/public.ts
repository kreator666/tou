import { request } from './request'
import type { PublicCardData } from './types'

/** 匿名公开解析名片（支持用户唯一主页 token、名片 token、实体卡 token） */
export function getPublicCard(token: string, silent = false): Promise<PublicCardData> {
  return request({ url: `/p/${encodeURIComponent(token)}`, silent })
}
