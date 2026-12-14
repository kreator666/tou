// 透卡材质选项（本地常量）
// TODO(后端 SKU 化)：后端 /api/config/public 当前只下发统一单价 cardUnitPrice，
// 尚无 SKU/材质列表接口；材质选项暂为小程序本地常量，下单时以 sku 字段透传给服务端，
// 计价以后端 sys_config.card_unit_price 为准（ADR-005）。待后端 SKU 化后改为接口下发。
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

/** 按 sku_id 取材质名（订单展示用，未匹配时原样返回） */
export function skuName(skuId: string): string {
  return SKU_OPTIONS.find((s) => s.sku_id === skuId)?.name || skuId || '标准碰头卡'
}
