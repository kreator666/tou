// 透卡模板 / 设计稿接口
import { request } from './request'
import { Artwork, Design, PrecheckItem, Template } from './types'
import {
  isGridArtwork,
  precheckGridArtwork,
  readLocalDesigns,
} from '@/utils/printGrid'

/** 模板库（按分类过滤） */
export function getTemplates(category?: string): Promise<Template[]> {
  return request({ url: '/templates', data: category ? { category } : {} })
}

/**
 * 我的设计稿列表：优先请求后端 GET /designs；若后端暂未提供列表接口，
 * 回退读取本地缓存的已保存草稿，保证工坊「已保存的设计」可用。
 */
export async function getDesigns(): Promise<Design[]> {
  try {
    const raw = await request<(Omit<Design, 'artwork'> & { artwork: Artwork | string })[]>({
      url: '/designs',
      silent: true,
    })
    if (!Array.isArray(raw)) return readLocalDesigns()
    return raw.map((item) => ({
      ...item,
      artwork: typeof item.artwork === 'string' ? JSON.parse(item.artwork) : item.artwork,
    }))
  } catch {
    return readLocalDesigns()
  }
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

/**
 * 双模式预检：网格模式以本地网格规则（越界/碰撞/码区/二维码图片）为准，
 * 同时调用后端预检并合并未覆盖的补充提醒；自由图层直接使用后端/ mock 预检。
 */
export async function runDesignPrecheck(
  artwork: Artwork,
  assets?: Parameters<typeof precheckGridArtwork>[1]
): Promise<PrecheckItem[]> {
  if (!isGridArtwork(artwork)) return precheckDesign(artwork)
  const localItems = precheckGridArtwork(artwork, assets)
  try {
    const remoteItems = await precheckDesign(artwork)
    const extraWarnings = remoteItems.filter(
      (item) =>
        item.level === 'warning' &&
        !localItems.some((local) => local.item === item.item)
    )
    return [...localItems, ...extraWarnings]
  } catch {
    return localItems
  }
}
