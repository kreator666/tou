import { useCallback, useEffect, useState } from 'react'
import {
  Button,
  Descriptions,
  Drawer,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Timeline,
  Typography,
} from 'antd'
import { auditOrder, cancelOrder, getOrderDetail, getOrders, shipOrder } from '@/api'
import type { FulfillmentStatus, Order, PaymentStatus } from '@/types'

/** 履约状态对应的标签颜色 */
const fulfillmentColor: Record<string, string> = {
  待支付: 'default',
  已支付: 'blue',
  待审核: 'orange',
  制作中: 'processing',
  已发货: 'cyan',
  已签收: 'green',
  已取消: 'default',
  售后中: 'red',
}

const fulfillmentOptions: FulfillmentStatus[] = ['待支付', '已支付', '待审核', '制作中', '已发货', '已签收', '已取消', '售后中']
const paymentOptions: PaymentStatus[] = ['待支付', '已支付', '已退款']

/** 订单管理：列表 + 多条件筛选 + 详情抽屉 + 审核/发货/取消 */
export default function Orders() {
  const [list, setList] = useState<Order[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [loading, setLoading] = useState(false)
  const [filters, setFilters] = useState<Record<string, string>>({})

  const [detail, setDetail] = useState<Order | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const [shipTarget, setShipTarget] = useState<Order | null>(null)
  const [rejectTarget, setRejectTarget] = useState<Order | null>(null)
  const [shipForm] = Form.useForm<{ logistics_no: string }>()
  const [rejectForm] = Form.useForm<{ reason: string }>()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getOrders({ ...filters, page, page_size: pageSize })
      setList(res.list)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [filters, page, pageSize])

  useEffect(() => {
    load()
  }, [load])

  const openDetail = async (id: string) => {
    const res = await getOrderDetail(id)
    setDetail(res)
    setDrawerOpen(true)
  }

  const onAudit = async (order: Order, approve: boolean, reason?: string) => {
    await auditOrder(order.order_id, { approve, reason })
    message.success(approve ? '审核通过' : '已驳回')
    load()
  }

  const onShip = async () => {
    const { logistics_no } = await shipForm.validateFields()
    if (!shipTarget) return
    await shipOrder(shipTarget.order_id, { logistics_no })
    message.success('发货成功，物流单号已回填')
    setShipTarget(null)
    shipForm.resetFields()
    load()
  }

  const onCancel = async (order: Order) => {
    await cancelOrder(order.order_id)
    message.success('订单已取消')
    load()
  }

  return (
    <div>
      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search
          placeholder="订单号"
          allowClear
          style={{ width: 200 }}
          onSearch={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, order_id: v }))
          }}
        />
        <Input.Search
          placeholder="用户昵称"
          allowClear
          style={{ width: 160 }}
          onSearch={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, user_nickname: v }))
          }}
        />
        <Select
          placeholder="支付状态"
          allowClear
          style={{ width: 130 }}
          options={paymentOptions.map((s) => ({ value: s, label: s }))}
          onChange={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, payment_status: v ?? '' }))
          }}
        />
        <Select
          placeholder="履约状态"
          allowClear
          style={{ width: 130 }}
          options={fulfillmentOptions.map((s) => ({ value: s, label: s }))}
          onChange={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, fulfillment_status: v ?? '' }))
          }}
        />
      </Space>

      <Table<Order>
        rowKey="order_id"
        loading={loading}
        dataSource={list}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条`,
          onChange: (p, ps) => {
            setPage(p)
            setPageSize(ps)
          },
        }}
        columns={[
          { title: '订单号', dataIndex: 'order_id' },
          { title: '用户', dataIndex: 'user_nickname' },
          { title: 'SKU', dataIndex: 'sku' },
          { title: '数量', dataIndex: 'qty', width: 70 },
          { title: '金额', dataIndex: 'amount', width: 100, render: (v: number) => `¥${v.toFixed(2)}` },
          {
            title: '支付状态',
            dataIndex: 'payment_status',
            width: 100,
            render: (v: PaymentStatus) => <Tag color={v === '已支付' ? 'green' : 'default'}>{v}</Tag>,
          },
          {
            title: '履约状态',
            dataIndex: 'fulfillment_status',
            width: 100,
            render: (v: FulfillmentStatus) => <Tag color={fulfillmentColor[v]}>{v}</Tag>,
          },
          { title: '下单时间', dataIndex: 'created_at', width: 170, render: (v: string) => v.slice(0, 16).replace('T', ' ') },
          {
            title: '操作',
            width: 240,
            render: (_, record) => (
              <Space>
                <Button size="small" type="link" onClick={() => openDetail(record.order_id)}>
                  详情
                </Button>
                {record.fulfillment_status === '待审核' && (
                  <>
                    <Popconfirm title="确认审核通过？" onConfirm={() => onAudit(record, true)}>
                      <Button size="small" type="link">
                        通过
                      </Button>
                    </Popconfirm>
                    <Button size="small" type="link" danger onClick={() => setRejectTarget(record)}>
                      驳回
                    </Button>
                  </>
                )}
                {record.fulfillment_status === '制作中' && (
                  <Button size="small" type="link" onClick={() => setShipTarget(record)}>
                    发货
                  </Button>
                )}
                {['待支付', '已支付', '待审核'].includes(record.fulfillment_status) && (
                  <Popconfirm title="确认取消该订单？" onConfirm={() => onCancel(record)}>
                    <Button size="small" type="link" danger>
                      取消
                    </Button>
                  </Popconfirm>
                )}
              </Space>
            ),
          },
        ]}
      />

      {/* 详情抽屉 */}
      <Drawer title={`订单详情 ${detail?.order_id ?? ''}`} width={640} open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        {detail && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Descriptions column={2} bordered size="small">
              <Descriptions.Item label="用户">{detail.user_nickname}</Descriptions.Item>
              <Descriptions.Item label="SKU">{detail.sku}</Descriptions.Item>
              <Descriptions.Item label="数量">{detail.qty}</Descriptions.Item>
              <Descriptions.Item label="金额">¥{detail.amount.toFixed(2)}（含运费 ¥{detail.freight.toFixed(2)}）</Descriptions.Item>
              <Descriptions.Item label="支付状态">{detail.payment_status}</Descriptions.Item>
              <Descriptions.Item label="履约状态">
                <Tag color={fulfillmentColor[detail.fulfillment_status]}>{detail.fulfillment_status}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="物流单号">{detail.logistics_no ?? '-'}</Descriptions.Item>
              <Descriptions.Item label="收货地址（脱敏）">{detail.shipping_address}</Descriptions.Item>
            </Descriptions>

            <div>
              <Typography.Title level={5}>状态时间线</Typography.Title>
              <Timeline
                items={detail.timeline.map((t) => ({
                  children: (
                    <>
                      <Typography.Text strong>{t.status}</Typography.Text>
                      <Typography.Text type="secondary" style={{ marginLeft: 8 }}>
                        {t.ts.slice(0, 16).replace('T', ' ')}
                      </Typography.Text>
                      {t.remark && <div style={{ color: '#888' }}>{t.remark}</div>}
                    </>
                  ),
                }))}
              />
            </div>

            <div>
              <Typography.Title level={5}>设计快照（支付后冻结，禁止改稿）</Typography.Title>
              <pre
                style={{
                  background: '#f5f5f5',
                  padding: 12,
                  borderRadius: 6,
                  maxHeight: 320,
                  overflow: 'auto',
                  fontSize: 12,
                }}
              >
                {JSON.stringify(detail.design_snapshot, null, 2)}
              </pre>
            </div>
          </Space>
        )}
      </Drawer>

      {/* 发货弹窗 */}
      <Modal
        title={`发货 - ${shipTarget?.order_id ?? ''}`}
        open={!!shipTarget}
        onOk={onShip}
        onCancel={() => setShipTarget(null)}
        okText="确认发货"
      >
        <Form form={shipForm} layout="vertical">
          <Form.Item name="logistics_no" label="物流单号" rules={[{ required: true, message: '请填写物流单号' }]}>
            <Input placeholder="例如 SF13800001234" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 驳回弹窗 */}
      <Modal
        title={`审核驳回 - ${rejectTarget?.order_id ?? ''}`}
        open={!!rejectTarget}
        onOk={async () => {
          const { reason } = await rejectForm.validateFields()
          if (rejectTarget) await onAudit(rejectTarget, false, reason)
          setRejectTarget(null)
          rejectForm.resetFields()
        }}
        onCancel={() => setRejectTarget(null)}
        okText="确认驳回"
        okButtonProps={{ danger: true }}
      >
        <Form form={rejectForm} layout="vertical">
          <Form.Item name="reason" label="驳回原因" rules={[{ required: true, message: '请填写驳回原因' }]}>
            <Input.TextArea rows={3} placeholder="例如：设计稿文字超出安全区" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
