// 透卡模板 / 设计稿接口
import { request } from './request'
import { Artwork, Design, PrecheckItem, Template } from './types'

/** 模板库（按分类过滤） */
export function getTemplates(category?: string): Promise<Template[]> {
  return request({ url: '/templates', data: category ? { category } : {} })
}

/**
 * 保存设计稿（artwork JSON）。
 * 真实接口返回 card_design 实体，artwork 为 JSON 字符串，这里统一解析为对象，
 * 与 mock 层返回形状保持一致。
 */
export async function saveDesign(data: {
  design_id?: number | string
  template_id: number | string
  artwork: Artwork
}): Promise<Design> {
  const raw = await request<Omit<Design, 'artwork'> & { artwork: Artwork | string }>({
    url: '/designs',
    method: 'POST',
    data,
  })
  return {
    ...raw,
    artwork: typeof raw.artwork === 'string' ? JSON.parse(raw.artwork) : raw.artwork,
  }
}

/** 自动预检：最小字号 / 安全区越界 / 二维码缺失等 */
export function precheckDesign(artwork: Artwork): Promise<PrecheckItem[]> {
  return request({ url: '/designs/precheck', method: 'POST', data: { artwork } })
}
