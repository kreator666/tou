import request from './request'
import type {
  AfterSale,
  AuditLog,
  DashboardData,
  Order,
  PageResult,
  Precheck,
  ProductSku,
  ProductSkuCategory,
  ProductSkuPayload,
  SysConfig,
  VirtualPayOrderView,
  VirtualPaySyncResult,
  WriteTask,
} from '@/types'

/** 登录 POST /api/admin/auth/login */
export function login(data: { username: string; password: string }) {
  return request.post<unknown, { token: string }>('/admin/auth/login', data)
}

/** 仪表盘 GET /api/admin/dashboard */
export function getDashboard() {
  return request.get<unknown, DashboardData>('/admin/dashboard')
}

/** 订单列表 GET /api/admin/orders */
export function getOrders(params: Record<string, unknown>) {
  return request.get<unknown, PageResult<Order>>('/admin/orders', { params })
}

/** 订单详情 GET /api/admin/orders/{id} */
export function getOrderDetail(id: string) {
  return request.get<unknown, Order>(`/admin/orders/${id}`)
}

/** 订单审核（通过/驳回） POST /api/admin/orders/{id}/audit */
export function auditOrder(id: string, data: { approve: boolean; reason?: string }) {
  return request.post(`/admin/orders/${id}/audit`, data)
}

/** 发货回填物流单号 POST /api/admin/orders/{id}/ship */
export function shipOrder(id: string, data: { logistics_no: string }) {
  return request.post(`/admin/orders/${id}/ship`, data)
}

/** 取消订单 POST /api/admin/orders/{id}/cancel */
export function cancelOrder(id: string) {
  return request.post(`/admin/orders/${id}/cancel`)
}

/** 预检列表 GET /api/admin/prechecks */
export function getPrechecks(params: Record<string, unknown>) {
  return request.get<unknown, PageResult<Precheck>>('/admin/prechecks', { params })
}

/** 预检详情 GET /api/admin/prechecks/{id} */
export function getPrecheckDetail(id: string) {
  return request.get<unknown, Precheck>(`/admin/prechecks/${id}`)
}

/** 预检审核（通过/驳回） POST /api/admin/prechecks/{id}/review */
export function reviewPrecheck(id: string, data: { approve: boolean; reason?: string }) {
  return request.post(`/admin/prechecks/${id}/review`, data)
}

/** 写卡任务列表 GET /api/admin/write-tasks */
export function getWriteTasks(params: Record<string, unknown>) {
  return request.get<unknown, PageResult<WriteTask>>('/admin/write-tasks', { params })
}

/** 标记写入完成 POST /api/admin/write-tasks/{id}/complete */
export function completeWriteTask(id: string) {
  return request.post(`/admin/write-tasks/${id}/complete`)
}

/** 录入读写校验结果 POST /api/admin/write-tasks/{id}/verify */
export function verifyWriteTask(id: string, data: { result: '通过' | '失败'; remark?: string }) {
  return request.post(`/admin/write-tasks/${id}/verify`, data)
}

/** 填写批次号 POST /api/admin/write-tasks/{id}/batch */
export function setWriteTaskBatch(id: string, data: { batch_no: string }) {
  return request.post(`/admin/write-tasks/${id}/batch`, data)
}

/** 售后列表 GET /api/admin/aftersales */
export function getAfterSales(params: Record<string, unknown>) {
  return request.get<unknown, PageResult<AfterSale>>('/admin/aftersales', { params })
}

/** 售后审核（通过/驳回） POST /api/admin/aftersales/{id}/review */
export function reviewAfterSale(id: string, data: { approve: boolean; reason?: string }) {
  return request.post(`/admin/aftersales/${id}/review`, data)
}

/** 售后换卡（旧 token 停用 + 新 token） POST /api/admin/aftersales/{id}/replace */
export function replaceAfterSaleCard(id: string) {
  return request.post<unknown, { new_token: string }>(`/admin/aftersales/${id}/replace`)
}

/** 配置列表 GET /api/admin/configs */
export function getConfigs() {
  return request.get<unknown, SysConfig[]>('/admin/configs')
}

/** 修改配置 PUT /api/admin/configs/{key} */
export function updateConfig(key: string, data: { value: string; remark?: string }) {
  return request.put(`/admin/configs/${key}`, data)
}

/** 审计日志 GET /api/admin/audits */
export function getAudits(params: Record<string, unknown>) {
  return request.get<unknown, PageResult<AuditLog>>('/admin/audits', { params })
}

/** 商品 SKU 列表 GET /api/admin/skus */
export function getSkus(params?: { category?: ProductSkuCategory }) {
  return request.get<unknown, ProductSku[]>('/admin/skus', { params })
}

/** 新增商品 SKU POST /api/admin/skus */
export function createSku(data: ProductSkuPayload) {
  return request.post<unknown, ProductSku>('/admin/skus', data)
}

/** 编辑商品 SKU / 上下架 PUT /api/admin/skus/{skuId} */
export function updateSku(skuId: string, data: ProductSkuPayload) {
  return request.put<unknown, ProductSku>(`/admin/skus/${encodeURIComponent(skuId)}`, data)
}

/** 删除商品 SKU DELETE /api/admin/skus/{skuId}（已被订单引用时返回 400，由页面提示建议下架） */
export function deleteSku(skuId: string) {
  return request.delete<unknown, null>(`/admin/skus/${encodeURIComponent(skuId)}`, {
    skipErrorMessage: true,
  })
}

/** 会员订单列表 GET /api/admin/virtual-orders */
export function getVirtualOrders(params: Record<string, unknown>) {
  return request.get<unknown, PageResult<VirtualPayOrderView>>('/admin/virtual-orders', { params })
}

/** 会员订单单笔向微信查单同步（已支付未发货则补发货） POST /api/admin/virtual-orders/{outTradeNo}/sync */
export function syncVirtualOrder(outTradeNo: string) {
  return request.post<unknown, VirtualPaySyncResult>(
    `/admin/virtual-orders/${encodeURIComponent(outTradeNo)}/sync`,
  )
}
