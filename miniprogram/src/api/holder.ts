// 名片夹（收卡）接口
import { request } from './request'
import { ReceivedCard, SaveReceivedCardPayload } from './types'

/** 我收到的名片列表 */
export function getReceivedCards(): Promise<ReceivedCard[]> {
  return request({ url: '/holder/received' })
}

/** 保存名片到名片夹 */
export function saveReceivedCard(data: SaveReceivedCardPayload): Promise<ReceivedCard> {
  return request({ url: '/holder/received', method: 'POST', data })
}

/** 从名片夹移除收到的名片 */
export function deleteReceivedCard(id: number | string): Promise<void> {
  return request({ url: `/holder/received/${id}`, method: 'DELETE' })
}
