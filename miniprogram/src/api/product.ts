// 商品 SKU 接口
import { request } from './request'
import type { ProductSku, ProductSkuCategory } from './types'

/** 商品 SKU 列表（匿名可访问；silent 由调用方决定是否回退本地常量，避免重复 toast） */
export function getSkus(category: ProductSkuCategory = 'physical_card'): Promise<ProductSku[]> {
  return request<ProductSku[]>({ url: '/products/skus', data: { category }, silent: true })
}
