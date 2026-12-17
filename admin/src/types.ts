// 透 TOU 管理后台类型定义（与 docs/architecture-v1.md 第 3 节数据模型对齐）

/** 统一响应信封 */
export interface ApiEnvelope<T = unknown> {
  code: number
  message: string
  data: T
}

/** 分页结果 */
export interface PageResult<T> {
  list: T[]
  total: number
}

/** 订单支付状态 */
export type PaymentStatus = '待支付' | '已支付' | '已退款'

/** 订单履约状态机（4.5）：待支付→已支付→待审核→制作中→已发货→已签收，售后分支 */
export type FulfillmentStatus =
  | '待支付'
  | '已支付'
  | '待审核'
  | '制作中'
  | '已发货'
  | '已签收'
  | '已取消'
  | '售后中'

/** 订单 */
export interface Order {
  order_id: string
  user_id: string
  user_nickname: string
  sku: string
  qty: number
  amount: number // 服务端按 sys_config 计价并快照
  freight: number
  payment_status: PaymentStatus
  fulfillment_status: FulfillmentStatus
  logistics_no?: string
  shipping_address: string // 已脱敏
  design_snapshot: Record<string, unknown> // 支付后冻结的设计快照
  reject_reason?: string
  created_at: string
  updated_at: string
  /** 状态时间线 */
  timeline: { status: string; ts: string; remark?: string }[]
}

/** 预检状态 */
export type ProofStatus = '待预检' | '通过' | '驳回'

/** 设计稿图层 */
export interface ArtworkLayer {
  id: string
  type: 'text' | 'image' | 'qrcode' | 'nfc'
  name: string
  x: number // 单位 mm，以卡面左上角为原点
  y: number
  w: number
  h: number
  content?: string
  color?: string
  fontSize?: number
}

/** 设计稿 artwork JSON（正反面图层） */
export interface Artwork {
  size: { w: number; h: number; unit: 'mm' } // 标准卡 85.6 x 54
  bleed: number // 出血 mm
  safe: number // 安全区 mm
  chipZone: { x: number; y: number; r: number } // 芯片/天线禁印区
  sides: {
    front: { layers: ArtworkLayer[] }
    back: { layers: ArtworkLayer[] }
  }
}

/** 设计预检单 */
export interface Precheck {
  design_id: string
  order_id: string
  template_id: string
  user_nickname: string
  proof_status: ProofStatus
  artwork: Artwork
  reject_reason?: string
  created_at: string
}

/** 写卡任务状态（ADR-003 出厂前写卡） */
export type WriteTaskStatus = '待写入' | '已写入' | '校验通过' | '校验失败'

/** 写卡任务 */
export interface WriteTask {
  task_id: string
  order_id: string
  card_id: string
  public_token: string
  write_payload: string // NDEF 写入内容摘要
  status: WriteTaskStatus
  verify_result?: string // 读写校验结果
  verify_remark?: string
  batch_no?: string
  operator?: string
  created_at: string
  updated_at: string
}

/** 售后类型 */
export type AfterSaleType = '错印' | '破损' | '芯片故障'

/** 售后单 */
export interface AfterSale {
  aftersale_id: string
  order_id: string
  card_id: string
  type: AfterSaleType
  reason: string
  status: '待核验' | '已通过' | '已驳回' | '已换卡'
  reject_reason?: string
  new_token?: string // 换卡后自动生成的新 token
  created_at: string
  updated_at: string
}

/** 商品分类 */
export type ProductSkuCategory = 'physical_card' | 'membership' | 'virtual_goods'

/** 商品上下架状态 */
export type ProductSkuStatus = 'ENABLED' | 'DISABLED'

/** 商品 SKU：下单金额由服务端按 SKU 实时计价 */
export interface ProductSku {
  sku_id: string
  name: string
  category: ProductSkuCategory
  description?: string
  spec?: string
  unit_price: number | string // 如 39.00 或 "39.00"
  chip_type?: string
  virtual_product_id?: string // 米大师道具 ID
  status: ProductSkuStatus
  sort: number
  created_at?: string
  updated_at?: string
}

/** 新增 / 编辑商品请求体（编辑时 sku_id 不可改） */
export interface ProductSkuPayload {
  sku_id: string
  name: string
  category: ProductSkuCategory
  description?: string
  spec?: string
  unit_price: number
  chip_type?: string
  virtual_product_id?: string
  status?: ProductSkuStatus
  sort?: number
}

/** 系统配置（ADR-005 商业参数配置化） */
export interface SysConfig {
  key: string
  value: string
  remark: string
  updated_by: string
  updated_at: string
}

/** 审计日志 */
export interface AuditLog {
  id: number
  actor: string
  action: string
  target: string
  detail: string
  ts: string
}

/** 仪表盘统计 */
export interface DashboardData {
  today_orders: number
  pending_precheck: number
  pending_shipment: number
  in_aftersale: number
  trend: { date: string; orders: number }[] // 近 7 日订单趋势
}

/** 会员订单状态（微信虚拟支付） */
export type VirtualPayOrderStatus = 'CREATED' | 'PAID' | 'DELIVERED' | 'CLOSED' | 'REFUNDED'

/** 会员订单（微信虚拟支付）：金额单位为分 */
export interface VirtualPayOrderView {
  out_trade_no: string
  user_id: number
  user_nickname: string | null
  member_type: 'none' | 'monthly' | 'yearly' | 'forever' | null
  is_member: boolean
  openid: string // 脱敏
  sku_id: string
  product_id: string
  goods_price: number
  env: number // 0 现网 / 1 沙箱
  status: VirtualPayOrderStatus
  wx_order_id: string | null
  paid_at: string | null
  delivered_at: string | null
  created_at: string
}

/** 会员订单单笔同步结果（POST /api/admin/virtual-orders/{outTradeNo}/sync） */
export interface VirtualPaySyncResult {
  out_trade_no: string
  status: VirtualPayOrderStatus
  paid: boolean
  member_type: 'none' | 'monthly' | 'yearly' | 'forever' | null
  member_expire_at: string | null
  is_member: boolean
}
