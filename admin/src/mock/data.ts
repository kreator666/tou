import type {
  AfterSale,
  Artwork,
  AuditLog,
  Order,
  Precheck,
  ProductSku,
  SysConfig,
  VirtualPayOrderView,
  WriteTask,
} from '@/types'

/** 生成近 n 天的时间字符串 */
function daysAgo(n: number, hour = 10): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  d.setHours(hour + Math.floor(Math.random() * 8), Math.floor(Math.random() * 60), 0, 0)
  return d.toISOString()
}

const nicknames = ['陈晨', '李晚', '王珂', '赵一鸣', '刘思远', '孙可', '周舟', '吴桐', '郑好', '林一']
const skus = ['透卡·标准版', '透卡·磨砂版', '透卡·镭射版']

/** 标准卡面 85.6 x 54 mm，出血 3mm，安全区 3mm，芯片区按卡厂刀模 */
function sampleArtwork(name: string): Artwork {
  return {
    size: { w: 85.6, h: 54, unit: 'mm' },
    bleed: 3,
    safe: 3,
    chipZone: { x: 70, y: 27, r: 11 },
    sides: {
      front: {
        layers: [
          { id: 'f-bg', type: 'image', name: '底图', x: -3, y: -3, w: 91.6, h: 60, color: '#e8f4ff' },
          { id: 'f-name', type: 'text', name: '姓名', x: 8, y: 12, w: 40, h: 8, content: name, color: '#1a1a1a', fontSize: 18 },
          { id: 'f-title', type: 'text', name: '职位', x: 8, y: 22, w: 40, h: 5, content: '产品经理', color: '#555555', fontSize: 10 },
          { id: 'f-logo', type: 'image', name: 'Logo', x: 8, y: 38, w: 16, h: 10, color: '#1677ff' },
          { id: 'f-nfc', type: 'nfc', name: 'NFC 芯片区', x: 70, y: 27, w: 22, h: 22 },
        ],
      },
      back: {
        layers: [
          { id: 'b-bg', type: 'image', name: '底图', x: -3, y: -3, w: 91.6, h: 60, color: '#f6f6f6' },
          { id: 'b-qr', type: 'qrcode', name: '二维码', x: 60, y: 14, w: 20, h: 20, content: 'https://t.tou.example/c/Ab3xK9' },
          { id: 'b-tip', type: 'text', name: '提示文案', x: 8, y: 40, w: 50, h: 5, content: '手机碰一碰，查看我的名片', color: '#888888', fontSize: 9 },
        ],
      },
    },
  }
}

/** 内存数据库：mock 模式下所有操作都落在这里，页面刷新前状态保持 */
export const db = {
  skus: [] as ProductSku[],
  orders: [] as Order[],
  virtualOrders: [] as VirtualPayOrderView[],
  prechecks: [] as Precheck[],
  writeTasks: [] as WriteTask[],
  afterSales: [] as AfterSale[],
  configs: [] as SysConfig[],
  audits: [] as AuditLog[],
}

const fulfillmentFlow = ['待支付', '已支付', '待审核', '制作中', '已发货', '已签收'] as const

export function seed() {
  // 商品 SKU：3 个实体卡 + 2 个下架会员套餐
  const skuCreated = daysAgo(30)
  db.skus = [
    {
      sku_id: 'pvc-clear',
      name: '透卡·标准版',
      category: 'physical_card',
      description: '标准透明 PVC 实体碰头卡，内置 NFC 芯片',
      spec: '85.6 × 54 mm / 透明 PVC',
      unit_price: '39.00',
      chip_type: 'NTAG213',
      status: 'ENABLED',
      sort: 1,
      created_at: skuCreated,
      updated_at: skuCreated,
    },
    {
      sku_id: 'pvc-frost',
      name: '透卡·磨砂版',
      category: 'physical_card',
      description: '磨砂质感 PVC 实体碰头卡，内置 NFC 芯片',
      spec: '85.6 × 54 mm / 磨砂 PVC',
      unit_price: '39.00',
      chip_type: 'NTAG213',
      status: 'ENABLED',
      sort: 2,
      created_at: skuCreated,
      updated_at: skuCreated,
    },
    {
      sku_id: 'metal-core',
      name: '金属芯碰头卡',
      category: 'physical_card',
      description: '金属芯实体碰头卡，内置大容量 NFC 芯片',
      spec: '85.6 × 54 mm / 金属芯',
      unit_price: '39.00',
      chip_type: 'NTAG216',
      status: 'ENABLED',
      sort: 3,
      created_at: skuCreated,
      updated_at: skuCreated,
    },
    {
      sku_id: 'member-monthly',
      name: '会员套餐·月卡',
      category: 'membership',
      description: '30 天会员权益套餐',
      spec: '30 天',
      unit_price: '25.00',
      virtual_product_id: 'tou_member_monthly',
      status: 'DISABLED',
      sort: 10,
      created_at: skuCreated,
      updated_at: skuCreated,
    },
    {
      sku_id: 'member-yearly',
      name: '会员套餐·年卡',
      category: 'membership',
      description: '365 天会员权益套餐',
      spec: '365 天',
      unit_price: '198.00',
      virtual_product_id: 'tou_member_yearly',
      status: 'DISABLED',
      sort: 11,
      created_at: skuCreated,
      updated_at: skuCreated,
    },
  ]

  // 订单：40 条，覆盖状态机各节点
  for (let i = 0; i < 40; i++) {
    const stage = i % 9 // 均匀覆盖各状态（含取消/售后）
    const fulfillment =
      stage < 6 ? fulfillmentFlow[stage] : stage === 6 ? '已取消' : stage === 7 ? '售后中' : '已签收'
    const payment = fulfillment === '待支付' ? '待支付' : fulfillment === '已取消' && i % 2 ? '已支付' : fulfillment === '已取消' ? '待支付' : '已支付'
    const qty = 1 + (i % 3)
    const price = 39.9
    const created = daysAgo(Math.floor((39 - i) * 0.9))
    const order: Order = {
      order_id: `TOU${created.slice(0, 10).replace(/-/g, '')}${String(1000 + i)}`,
      user_id: `u_${1000 + i}`,
      user_nickname: nicknames[i % nicknames.length],
      sku: skus[i % skus.length],
      qty,
      amount: Number((price * qty).toFixed(2)),
      freight: qty >= 2 ? 0 : 8,
      payment_status: payment,
      fulfillment_status: fulfillment,
      logistics_no: ['已发货', '已签收', '售后中'].includes(fulfillment) ? `SF${13800000000 + i * 7}` : undefined,
      shipping_address: '张* 138****5678 浙江省杭州市西湖区文三路***号',
      design_snapshot: sampleArtwork(nicknames[i % nicknames.length]) as unknown as Record<string, unknown>,
      created_at: created,
      updated_at: created,
      timeline: buildTimeline(fulfillment, created),
    }
    db.orders.push(order)

    // 待审核订单生成预检单
    if (fulfillment === '待审核') {
      db.prechecks.push({
        design_id: `d_${1000 + i}`,
        order_id: order.order_id,
        template_id: `tpl_${(i % 3) + 1}`,
        user_nickname: order.user_nickname,
        proof_status: '待预检',
        artwork: sampleArtwork(order.user_nickname),
        created_at: created,
      })
    }
  }

  // 会员订单（微信虚拟支付）：待支付、已发货、关闭与退款
  const virtualStatuses: VirtualPayOrderView['status'][] = [
    'CREATED', 'DELIVERED', 'CREATED', 'DELIVERED', 'CLOSED', 'REFUNDED',
  ]
  for (let i = 0; i < virtualStatuses.length; i++) {
    const st = virtualStatuses[i]
    const created = daysAgo(6 - i, 14)
    const delivered = st === 'DELIVERED'
    db.virtualOrders.push({
      out_trade_no: `VP202612${String(10 + i)}1430${String(100000 + i * 7).slice(0, 6)}`,
      user_id: 1001 + i,
      user_nickname: nicknames[i % nicknames.length],
      member_type: delivered ? 'forever' : 'none',
      is_member: delivered,
      openid: `o6zAJ****${String(1000 + i)}JE`,
      sku_id: 'memberForever',
      product_id: 'memberForever',
      goods_price: 10,
      env: 0,
      status: st,
      wx_order_id: delivered ? `wx${String(4100000000000000 + i * 977)}` : null,
      paid_at: delivered ? created : null,
      delivered_at: delivered ? created : null,
      created_at: created,
    })
  }

  // 写卡任务：制作中订单对应任务，另补几条不同状态
  const statuses: WriteTask['status'][] = ['待写入', '已写入', '校验通过', '校验失败']
  for (let i = 0; i < 12; i++) {
    const st = statuses[i % statuses.length]
    const created = daysAgo(12 - i)
    db.writeTasks.push({
      task_id: `WT${String(202600 + i)}`,
      order_id: db.orders[i * 3].order_id,
      card_id: `card_${5000 + i}`,
      public_token: `Ab3xK9${String(100000 + i * 137).slice(0, 6)}Qz`,
      write_payload: `NDEF[URI: https://t.tou.example/c/...] + NDEF[Text: ${nicknames[i % nicknames.length]}|产品经理|透TOU]`,
      status: st,
      verify_result: st === '校验通过' ? '通过' : st === '校验失败' ? '失败' : undefined,
      verify_remark: st === '校验失败' ? 'UID 读取超时，需复测' : undefined,
      batch_no: st === '校验通过' ? `B2026${String(1100 + i)}` : undefined,
      operator: st === '待写入' ? undefined : 'op_lin',
      created_at: created,
      updated_at: created,
    })
  }

  // 售后单
  const asTypes: AfterSale['type'][] = ['错印', '破损', '芯片故障']
  for (let i = 0; i < 8; i++) {
    const st: AfterSale['status'] = i < 3 ? '待核验' : i < 5 ? '已通过' : i < 7 ? '已换卡' : '已驳回'
    const created = daysAgo(8 - i)
    db.afterSales.push({
      aftersale_id: `AS${String(202600 + i)}`,
      order_id: db.orders[i * 5].order_id,
      card_id: `card_${5000 + i}`,
      type: asTypes[i % 3],
      reason: ['卡面文字印刷偏移超出安全区', '运输过程中卡体断裂', '手机无法读取 NFC 芯片'][i % 3],
      status: st,
      reject_reason: st === '已驳回' ? '凭证照片无法确认芯片故障' : undefined,
      new_token: st === '已换卡' ? `Nw9pQ2${String(200000 + i * 91).slice(0, 6)}Kd` : undefined,
      created_at: created,
      updated_at: created,
    })
  }

  // 系统配置（ADR-005）
  db.configs = [
    { key: 'price.card.standard', value: '39.90', remark: '透卡·标准版单价（元）', updated_by: 'admin', updated_at: daysAgo(30) },
    { key: 'price.card.frosted', value: '49.90', remark: '透卡·磨砂版单价（元）', updated_by: 'admin', updated_at: daysAgo(30) },
    { key: 'price.card.laser', value: '59.90', remark: '透卡·镭射版单价（元）', updated_by: 'admin', updated_at: daysAgo(30) },
    { key: 'freight.default', value: '8.00', remark: '默认运费（元）', updated_by: 'admin', updated_at: daysAgo(28) },
    { key: 'freight.free_qty', value: '2', remark: '满 N 件免运费', updated_by: 'admin', updated_at: daysAgo(28) },
    { key: 'production.lead_time_days', value: '5', remark: '制作时效（工作日）', updated_by: 'op_lin', updated_at: daysAgo(20) },
    { key: 'ai.quota.free', value: '3', remark: 'AI 生成免费额度（次/用户）', updated_by: 'admin', updated_at: daysAgo(15) },
    { key: 'video.enabled', value: 'false', remark: '视频能力开关（ADR-006，M1 关闭）', updated_by: 'admin', updated_at: daysAgo(15) },
    { key: 'video.bandwidth_price', value: '0.24', remark: '视频带宽计费标准（元/GB，预留）', updated_by: 'admin', updated_at: daysAgo(15) },
    { key: 'order.pay_timeout_minutes', value: '30', remark: '订单支付超时时间（分钟）', updated_by: 'admin', updated_at: daysAgo(10) },
  ]

  // 审计日志
  const actions = ['登录', '订单审核', '发货', '写卡完成', '校验录入', '售后核验', '配置修改', '换卡']
  for (let i = 0; i < 30; i++) {
    db.audits.push({
      id: 1000 + i,
      actor: i % 4 === 0 ? 'admin' : 'op_lin',
      action: actions[i % actions.length],
      target: `TOU2026${String(1100 + i)}`,
      detail: `示例操作详情 #${i + 1}：${actions[i % actions.length]}成功`,
      ts: daysAgo(30 - i),
    })
  }
}

function buildTimeline(status: string, created: string) {
  const idx = fulfillmentFlow.indexOf(status as (typeof fulfillmentFlow)[number])
  const steps: { status: string; ts: string; remark?: string }[] = [
    { status: '创建订单', ts: created },
  ]
  if (status === '已取消') {
    steps.push({ status: '已取消', ts: created, remark: '超时未支付自动取消' })
    return steps
  }
  if (status === '售后中') {
    for (let i = 1; i <= 5; i++) steps.push({ status: fulfillmentFlow[i], ts: created })
    steps.push({ status: '售后中', ts: created, remark: '用户申请售后，待核验' })
    return steps
  }
  for (let i = 1; i <= idx; i++) steps.push({ status: fulfillmentFlow[i], ts: created })
  return steps
}
