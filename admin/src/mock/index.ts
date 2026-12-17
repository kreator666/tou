import type { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios'
import { AxiosError } from 'axios'
import { db, seed } from './data'
import type { ApiEnvelope, Order, ProductSku } from '@/types'

seed()

/** 统一信封 */
function ok<T>(data: T, message = 'ok'): ApiEnvelope<T> {
  return { code: 0, message, data }
}

function fail(code: number, message: string): ApiEnvelope<null> {
  return { code, message, data: null }
}

function respond(config: AxiosRequestConfig, body: ApiEnvelope, status = 200): AxiosResponse {
  return {
    data: body,
    status,
    statusText: String(status),
    headers: {},
    config: config as AxiosResponse['config'],
  }
}

/** 解析请求体（transformRequest 之后是 JSON 字符串） */
function parseBody(config: AxiosRequestConfig): Record<string, unknown> {
  if (!config.data) return {}
  try {
    return JSON.parse(config.data as string)
  } catch {
    return {}
  }
}

/** 写入审计日志 */
function audit(action: string, target: string, detail: string) {
  db.audits.unshift({
    id: db.audits.length ? Math.max(...db.audits.map((a) => a.id)) + 1 : 1,
    actor: 'admin',
    action,
    target,
    detail,
    ts: new Date().toISOString(),
  })
}

/** 通用分页 + 关键字过滤 */
export function paginate<T>(
  list: T[],
  params: Record<string, unknown>,
  filters: string[],
) {
  let result = list
  for (const key of filters) {
    const v = params[key]
    if (v !== undefined && v !== null && v !== '') {
      result = result.filter((item) => String((item as Record<string, unknown>)[key]).includes(String(v)))
    }
  }
  const page = Number(params.page ?? 1)
  const pageSize = Number(params.page_size ?? 10)
  return {
    list: result.slice((page - 1) * pageSize, page * pageSize),
    total: result.length,
  }
}

function now() {
  return new Date().toISOString()
}

function pushTimeline(order: Order, status: string, remark?: string) {
  order.fulfillment_status = status as Order['fulfillment_status']
  order.updated_at = now()
  order.timeline.push({ status, ts: now(), remark })
}

/** mock 路由：匹配 method + 路径段 */
function route(config: AxiosRequestConfig): AxiosResponse {
  const method = (config.method ?? 'get').toLowerCase()
  const url = (config.url ?? '').split('?')[0]
  const seg = url.split('/').filter(Boolean) // ['admin', 'orders', ':id', ...]
  const params = (config.params ?? {}) as Record<string, unknown>
  const body = parseBody(config)

  // 登录（无需鉴权）
  if (method === 'post' && url === '/admin/auth/login') {
    const { username, password } = body as { username?: string; password?: string }
    if (username === 'admin' && password === 'admin123') {
      return respond(config, ok({ token: `mock-jwt-${Date.now()}`, username }, '登录成功'))
    }
    return respond(config, fail(1001, '用户名或密码错误（演示账号 admin / admin123）'))
  }

  // 其余接口校验 token，模拟 401
  const auth = (config.headers?.Authorization ?? config.headers?.authorization ?? '') as string
  if (!auth.startsWith('Bearer ')) {
    return respond(config, fail(401, '未登录或登录已过期'), 401)
  }

  // 仪表盘
  if (method === 'get' && url === '/admin/dashboard') {
    const today = now().slice(0, 10)
    const trend = Array.from({ length: 7 }, (_, i) => {
      const d = new Date()
      d.setDate(d.getDate() - (6 - i))
      const key = d.toISOString().slice(0, 10)
      return { date: key, orders: db.orders.filter((o) => o.created_at.startsWith(key)).length }
    })
    return respond(
      config,
      ok({
        today_orders: db.orders.filter((o) => o.created_at.startsWith(today)).length,
        pending_precheck: db.prechecks.filter((p) => p.proof_status === '待预检').length,
        pending_shipment: db.orders.filter((o) => o.fulfillment_status === '制作中').length,
        in_aftersale: db.afterSales.filter((a) => a.status === '待核验' || a.status === '已通过').length,
        trend,
      }),
    )
  }

  // 订单
  if (seg[1] === 'orders') {
    if (method === 'get' && seg.length === 2) {
      return respond(
        config,
        ok(paginate([...db.orders].reverse(), params, ['order_id', 'user_nickname', 'payment_status', 'fulfillment_status'])),
      )
    }
    const order = db.orders.find((o) => o.order_id === seg[2])
    if (!order) return respond(config, fail(404, '订单不存在'), 404)
    if (method === 'get' && seg.length === 3) {
      return respond(config, ok(order))
    }
    if (method === 'post' && seg[3] === 'audit') {
      const approve = Boolean(body.approve)
      pushTimeline(order, approve ? '制作中' : '已取消', approve ? '预检通过，进入制作' : `审核驳回：${body.reason ?? ''}`)
      audit('订单审核', order.order_id, approve ? '审核通过' : `审核驳回：${body.reason ?? ''}`)
      return respond(config, ok(null, approve ? '已通过审核' : '已驳回'))
    }
    if (method === 'post' && seg[3] === 'ship') {
      order.logistics_no = String(body.logistics_no ?? '')
      pushTimeline(order, '已发货', `物流单号 ${order.logistics_no}`)
      audit('发货', order.order_id, `回填物流单号 ${order.logistics_no}`)
      return respond(config, ok(null, '发货成功'))
    }
    if (method === 'post' && seg[3] === 'cancel') {
      pushTimeline(order, '已取消', '管理员取消订单')
      audit('订单取消', order.order_id, '管理员取消订单')
      return respond(config, ok(null, '订单已取消'))
    }
  }

  // 会员订单（微信虚拟支付）
  if (seg[1] === 'virtual-orders') {
    if (method === 'get' && seg.length === 2) {
      const page = Number(params.page ?? 1)
      const size = Number(params.size ?? 10)
      const status = String(params.status ?? '')
      const no = String(params.out_trade_no ?? '')
      const result = [...db.virtualOrders]
        .reverse()
        .filter((o) => !status || o.status === status)
        .filter((o) => !no || o.out_trade_no.includes(no))
      return respond(
        config,
        ok({ list: result.slice((page - 1) * size, page * size), total: result.length, page, size }),
      )
    }
    const vOrder = db.virtualOrders.find((o) => o.out_trade_no === seg[2])
    if (!vOrder) return respond(config, fail(404, '订单不存在'), 404)
    if (method === 'post' && seg[3] === 'sync') {
      // 模拟向微信查单：待支付订单视为已支付并补发货
      if (vOrder.status === 'CREATED') {
        vOrder.status = 'DELIVERED'
        vOrder.paid_at = now()
        vOrder.delivered_at = now()
        vOrder.wx_order_id = `wx${Date.now()}`
        vOrder.member_type = 'forever'
        vOrder.is_member = true
      }
      audit('虚拟支付同步', vOrder.out_trade_no, `状态 ${vOrder.status}`)
      return respond(
        config,
        ok({
          out_trade_no: vOrder.out_trade_no,
          status: vOrder.status,
          paid: vOrder.status === 'DELIVERED',
          member_type: vOrder.member_type,
          member_expire_at: null,
          is_member: vOrder.is_member,
        }),
      )
    }
  }

  // 设计预检
  if (seg[1] === 'prechecks') {
    if (method === 'get' && seg.length === 2) {
      return respond(config, ok(paginate([...db.prechecks].reverse(), params, ['design_id', 'order_id', 'proof_status'])))
    }
    const item = db.prechecks.find((p) => p.design_id === seg[2])
    if (!item) return respond(config, fail(404, '预检单不存在'), 404)
    if (method === 'get' && seg.length === 3) {
      return respond(config, ok(item))
    }
    if (method === 'post' && seg[3] === 'review') {
      const approve = Boolean(body.approve)
      item.proof_status = approve ? '通过' : '驳回'
      item.reject_reason = approve ? undefined : String(body.reason ?? '')
      const order = db.orders.find((o) => o.order_id === item.order_id)
      if (order) pushTimeline(order, approve ? '制作中' : '已取消', approve ? '预检通过，进入制作' : `预检驳回：${body.reason ?? ''}`)
      audit('设计预检', item.design_id, approve ? '预检通过' : `预检驳回：${body.reason ?? ''}`)
      return respond(config, ok(null, approve ? '预检已通过' : '已驳回'))
    }
  }

  // 写卡任务（ADR-003 出厂前写卡）
  if (seg[1] === 'write-tasks') {
    if (method === 'get' && seg.length === 2) {
      return respond(config, ok(paginate([...db.writeTasks].reverse(), params, ['task_id', 'order_id', 'card_id', 'status'])))
    }
    const task = db.writeTasks.find((t) => t.task_id === seg[2])
    if (!task) return respond(config, fail(404, '写卡任务不存在'), 404)
    if (method === 'post' && seg[3] === 'complete') {
      task.status = '已写入'
      task.operator = 'admin'
      task.updated_at = now()
      audit('写卡完成', task.task_id, `订单 ${task.order_id} 写卡完成`)
      return respond(config, ok(null, '已标记写入完成'))
    }
    if (method === 'post' && seg[3] === 'verify') {
      const pass = body.result === '通过'
      task.status = pass ? '校验通过' : '校验失败'
      task.verify_result = String(body.result ?? '')
      task.verify_remark = String(body.remark ?? '')
      task.operator = 'admin'
      task.updated_at = now()
      audit('校验录入', task.task_id, `读写校验${body.result}${body.remark ? `：${body.remark}` : ''}`)
      return respond(config, ok(null, '校验结果已录入'))
    }
    if (method === 'post' && seg[3] === 'batch') {
      task.batch_no = String(body.batch_no ?? '')
      task.updated_at = now()
      audit('批次填写', task.task_id, `批次号 ${task.batch_no}`)
      return respond(config, ok(null, '批次号已保存'))
    }
  }

  // 售后
  if (seg[1] === 'aftersales') {
    if (method === 'get' && seg.length === 2) {
      return respond(config, ok(paginate([...db.afterSales].reverse(), params, ['aftersale_id', 'order_id', 'type', 'status'])))
    }
    const item = db.afterSales.find((a) => a.aftersale_id === seg[2])
    if (!item) return respond(config, fail(404, '售后单不存在'), 404)
    if (method === 'post' && seg[3] === 'review') {
      const approve = Boolean(body.approve)
      item.status = approve ? '已通过' : '已驳回'
      item.reject_reason = approve ? undefined : String(body.reason ?? '')
      item.updated_at = now()
      audit('售后核验', item.aftersale_id, approve ? '核验通过' : `驳回：${body.reason ?? ''}`)
      return respond(config, ok(null, approve ? '核验已通过' : '已驳回'))
    }
    if (method === 'post' && seg[3] === 'replace') {
      // 换卡：旧 token 停用，生成新 token 占位
      const newToken = `Nw${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}Kd`
      item.status = '已换卡'
      item.new_token = newToken
      item.updated_at = now()
      audit('换卡', item.aftersale_id, `旧卡 ${item.card_id} 停用，新 token ${newToken}`)
      return respond(config, ok({ new_token: newToken }, '换卡完成，旧卡已停用'))
    }
  }

  // 商品 SKU
  if (seg[1] === 'skus') {
    if (method === 'get' && seg.length === 2) {
      const category = params.category ? String(params.category) : ''
      const list = db.skus
        .filter((s) => !category || s.category === category)
        .slice()
        .sort((a, b) => a.sort - b.sort || a.sku_id.localeCompare(b.sku_id))
      return respond(config, ok(list))
    }
    if (method === 'post' && seg.length === 2) {
      const skuId = String(body.sku_id ?? '').trim()
      const name = String(body.name ?? '').trim()
      const category = String(body.category ?? '') as ProductSku['category']
      if (!/^[A-Za-z0-9-]+$/.test(skuId)) {
        return respond(config, fail(400, '商品 ID 仅支持字母、数字和中划线'), 400)
      }
      if (db.skus.some((s) => s.sku_id === skuId)) {
        return respond(config, fail(400, '商品 ID 已存在'), 400)
      }
      if (!name) return respond(config, fail(400, '商品名称不能为空'), 400)
      if (!['physical_card', 'membership', 'virtual_goods'].includes(category)) {
        return respond(config, fail(400, '商品分类无效'), 400)
      }
      const price = Number(body.unit_price)
      if (!Number.isFinite(price) || price < 0) {
        return respond(config, fail(400, '商品单价无效'), 400)
      }
      const sku: ProductSku = {
        sku_id: skuId,
        name,
        category,
        description: body.description ? String(body.description) : undefined,
        spec: body.spec ? String(body.spec) : undefined,
        unit_price: price.toFixed(2),
        chip_type: body.chip_type ? String(body.chip_type) : undefined,
        virtual_product_id: body.virtual_product_id ? String(body.virtual_product_id) : undefined,
        status: body.status === 'DISABLED' ? 'DISABLED' : 'ENABLED',
        sort: Number(body.sort ?? 0) || 0,
        created_at: now(),
        updated_at: now(),
      }
      db.skus.push(sku)
      audit('新增商品', sku.sku_id, `${sku.name}（¥${Number(sku.unit_price).toFixed(2)}）`)
      return respond(config, ok(sku, '保存成功，实时生效'))
    }
    if (seg.length === 3) {
      const skuId = decodeURIComponent(seg[2])
      const sku = db.skus.find((s) => s.sku_id === skuId)
      if (!sku) return respond(config, fail(404, '商品不存在'), 404)
      if (method === 'put') {
        if (body.name !== undefined) sku.name = String(body.name).trim()
        if (body.category !== undefined) sku.category = body.category as ProductSku['category']
        if (body.description !== undefined) sku.description = body.description ? String(body.description) : undefined
        if (body.spec !== undefined) sku.spec = body.spec ? String(body.spec) : undefined
        if (body.unit_price !== undefined) {
          const price = Number(body.unit_price)
          if (!Number.isFinite(price) || price < 0) {
            return respond(config, fail(400, '商品单价无效'), 400)
          }
          sku.unit_price = price.toFixed(2)
        }
        if (body.chip_type !== undefined) sku.chip_type = body.chip_type ? String(body.chip_type) : undefined
        if (body.virtual_product_id !== undefined) {
          sku.virtual_product_id = body.virtual_product_id ? String(body.virtual_product_id) : undefined
        }
        if (body.status !== undefined) sku.status = body.status === 'DISABLED' ? 'DISABLED' : 'ENABLED'
        if (body.sort !== undefined) sku.sort = Number(body.sort) || 0
        sku.updated_at = now()
        audit(
          '修改商品',
          sku.sku_id,
          `${sku.name}（${sku.status === 'ENABLED' ? '上架' : '下架'}，¥${Number(sku.unit_price).toFixed(2)}）`,
        )
        return respond(config, ok(sku, '保存成功，实时生效'))
      }
      if (method === 'delete') {
        const referenced = db.orders.some((o) => o.sku === sku.sku_id || o.sku === sku.name)
        if (referenced) {
          return respond(config, fail(400, '该商品已有订单引用，建议改为下架'), 400)
        }
        db.skus.splice(db.skus.indexOf(sku), 1)
        audit('删除商品', sku.sku_id, sku.name)
        return respond(config, ok(null, '删除成功'))
      }
    }
  }

  // 系统配置（ADR-005）
  if (seg[1] === 'configs') {
    if (method === 'get' && seg.length === 2) {
      return respond(config, ok(db.configs))
    }
    if (method === 'put' && seg.length === 3) {
      const item = db.configs.find((c) => c.key === decodeURIComponent(seg[2]))
      if (!item) return respond(config, fail(404, '配置项不存在'), 404)
      item.value = String(body.value ?? item.value)
      if (body.remark !== undefined) item.remark = String(body.remark)
      item.updated_by = 'admin'
      item.updated_at = now()
      audit('配置修改', item.key, `更新为 ${item.value}`)
      return respond(config, ok(null, '配置已保存'))
    }
  }

  // 审计日志
  if (method === 'get' && seg[1] === 'audits') {
    return respond(config, ok(paginate([...db.audits], params, ['actor', 'action'])))
  }

  return respond(config, fail(404, `mock 未实现：${method.toUpperCase()} ${url}`), 404)
}

/** 将 axios 实例的 adapter 替换为 mock 路由（不发出真实网络请求） */
export function setupMock(instance: AxiosInstance) {
  instance.defaults.adapter = (config) =>
    new Promise((resolve, reject) => {
      // 模拟网络延迟，便于观察 loading 态
      setTimeout(() => {
        try {
          const res = route(config)
          // HTTP >= 400 时按 axios 语义 reject，使响应拦截器的 401 跳登录逻辑生效
          if (res.status >= 400) {
            reject(new AxiosError(res.statusText, String(res.status), config as AxiosError['config'], null, res))
          } else {
            resolve(res)
          }
        } catch (e) {
          reject(e)
        }
      }, 200)
    })
}
