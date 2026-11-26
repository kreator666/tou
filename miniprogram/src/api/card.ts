// 实体卡接口
import { request } from './request'
import { PhysicalCard } from './types'

/** 我的卡片列表 */
export function getMyCards(): Promise<PhysicalCard[]> {
  return request({ url: '/cards/mine' })
}

/** 按卡背编号查询卡片（激活前定位卡片） */
export function getCardByNo(cardNo: string): Promise<PhysicalCard> {
  return request({ url: '/cards/lookup', data: { card_no: cardNo } })
}

/** 激活绑定：将卡片绑定到我的名片 */
export function activateCard(cardId: number | string): Promise<PhysicalCard> {
  return request({ url: `/cards/${cardId}/activate`, method: 'POST' })
}

/** 挂失（二次确认后调用） */
export function disableCard(cardId: number | string): Promise<PhysicalCard> {
  return request({ url: `/cards/${cardId}/disable`, method: 'POST' })
}
