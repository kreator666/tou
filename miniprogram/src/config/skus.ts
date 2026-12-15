// 碰头卡材质本地兜底常量与展示工具
// 材质列表与单价优先取 GET /api/products/skus（见 src/hooks/useProductSkus.ts）；
// 接口不可用或返回空列表时回退到 SKU_OPTIONS，单价回退到 /api/config/public 的 cardUnitPrice。
import type { ProductSku } from '@/api/types'

export interface SkuOption {
  sku_id: string
  name: string
  desc: string
}

export const SKU_OPTIONS: SkuOption[] = [
  { sku_id: 'pvc-clear', name: '透明 PVC 碰头卡', desc: '0.76mm 透明基材，NTAG213 芯片' },
  { sku_id: 'pvc-frost', name: '磨砂半透碰头卡', desc: '磨砂质感，NTAG213 芯片' },
  { sku_id: 'metal-core', name: '金属芯碰头卡', desc: '金属夹层 + 透明覆面，NTAG216 芯片' },
]

/** 本地常量转为 ProductSku 结构，供接口失败时统一渲染 */
export function localProductSkus(unitPrice: number | string = '0'): ProductSku[] {
  return SKU_OPTIONS.map((s, index) => ({
    sku_id: s.sku_id,
    name: s.name,
    category: 'physical_card',
    description: s.desc,
    unit_price: unitPrice,
    status: 'ENABLED',
    sort: index + 1,
  }))
}

/** 按 sku_id 取材质名：优先动态列表（含已下架），未匹配回退本地常量，再退化为 sku_id 原文 */
export function skuName(
  skuId: string,
  skus?: ReadonlyArray<{ sku_id: string; name: string }>,
): string {
  const remoteName = skus?.find((s) => s.sku_id === skuId)?.name
  return remoteName || SKU_OPTIONS.find((s) => s.sku_id === skuId)?.name || skuId || '标准碰头卡'
}

/** 组合材质规格 / 描述 / 芯片信息（自动去重） */
export function skuDescription(sku: ProductSku): string {
  const parts = [sku.spec, sku.description]
    .map((x) => x?.trim())
    .filter((x): x is string => !!x)
  const chip = sku.chip_type?.trim()
  if (chip && !parts.some((p) => p.includes(chip))) {
    parts.push(chip.includes('芯片') ? chip : `${chip} 芯片`)
  }
  return parts.join(' · ')
}

/** 解析单价（元），兼容 number / string；非法或负数返回 null（0 为有效免费价） */
export function parseSkuUnitPrice(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : parseFloat(value)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** 取 SKU 展示单价：优先 SKU 自带 unit_price，缺失时回退 cardUnitPrice */
export function resolveSkuUnitPrice(
  sku: Pick<ProductSku, 'unit_price'> | null | undefined,
  fallback?: number | string | null,
): number {
  return parseSkuUnitPrice(sku?.unit_price) ?? parseSkuUnitPrice(fallback) ?? 0
}
