import { useCallback, useEffect, useState } from 'react'
import { Button, Input, message, Popconfirm, Select, Space, Table, Tag } from 'antd'
import { SyncOutlined } from '@ant-design/icons'
import { getVirtualOrders, syncVirtualOrder } from '@/api'
import type { VirtualPayOrderStatus, VirtualPayOrderView } from '@/types'

const statusOptions: VirtualPayOrderStatus[] = ['CREATED', 'PAID', 'DELIVERED', 'CLOSED', 'REFUNDED']

/** 状态 → 中文与标签色 */
const statusMeta: Record<VirtualPayOrderStatus, { text: string; color: string }> = {
  CREATED: { text: '待支付', color: 'default' },
  PAID: { text: '已支付', color: 'blue' },
  DELIVERED: { text: '已发货', color: 'green' },
  CLOSED: { text: '已关闭', color: 'default' },
  REFUNDED: { text: '已退款', color: 'red' },
}

const memberText: Record<string, string> = {
  forever: '终生会员',
  yearly: '年度会员',
  monthly: '月度会员',
  none: '普通用户',
}

function fmtTime(v: string | null): string {
  return v ? v.slice(0, 16).replace('T', ' ') : '-'
}

/** 会员订单（微信虚拟支付）：本地订单全量列表 + 单笔向微信查单同步补发货 */
export default function MemberOrders() {
  const [list, setList] = useState<VirtualPayOrderView[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [loading, setLoading] = useState(false)
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [syncing, setSyncing] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getVirtualOrders({ ...filters, page, size: pageSize })
      setList(res.list)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [filters, page, pageSize])

  useEffect(() => {
    load()
  }, [load])

  const onSync = async (record: VirtualPayOrderView) => {
    setSyncing(record.out_trade_no)
    try {
      const res = await syncVirtualOrder(record.out_trade_no)
      if (res.paid) {
        message.success(`同步完成：${statusMeta[res.status]?.text ?? res.status}，会员已开通`)
      } else {
        message.info(`同步完成：微信侧仍未支付（${statusMeta[res.status]?.text ?? res.status}）`)
      }
      load()
    } finally {
      setSyncing('')
    }
  }

  return (
    <div>
      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search
          placeholder="订单号（VP…）"
          allowClear
          style={{ width: 240 }}
          onSearch={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, out_trade_no: v }))
          }}
        />
        <Select
          placeholder="支付状态"
          allowClear
          style={{ width: 130 }}
          options={statusOptions.map((s) => ({ value: s, label: statusMeta[s].text }))}
          onChange={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, status: v ?? '' }))
          }}
        />
        <Button icon={<SyncOutlined />} onClick={() => load()}>
          刷新
        </Button>
      </Space>

      <Table<VirtualPayOrderView>
        rowKey="out_trade_no"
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
          { title: '订单号', dataIndex: 'out_trade_no', width: 220 },
          {
            title: '用户',
            dataIndex: 'user_nickname',
            width: 110,
            render: (v: string | null, r) => v ?? `#${r.user_id}`,
          },
          { title: '商品', dataIndex: 'sku_id', width: 130 },
          {
            title: '金额',
            dataIndex: 'goods_price',
            width: 90,
            render: (v: number) => `¥${(v / 100).toFixed(2)}`,
          },
          {
            title: '环境',
            dataIndex: 'env',
            width: 80,
            render: (v: number) => <Tag>{v === 1 ? '沙箱' : '现网'}</Tag>,
          },
          {
            title: '支付状态',
            dataIndex: 'status',
            width: 100,
            render: (v: VirtualPayOrderStatus) => (
              <Tag color={statusMeta[v]?.color ?? 'default'}>{statusMeta[v]?.text ?? v}</Tag>
            ),
          },
          {
            title: '会员身份',
            dataIndex: 'member_type',
            width: 100,
            render: (v: string | null, r) =>
              r.is_member ? <Tag color='gold'>{memberText[v ?? ''] ?? v ?? '-'}</Tag> : '-',
          },
          { title: '微信订单号', dataIndex: 'wx_order_id', width: 200, render: (v) => v ?? '-' },
          { title: '下单时间', dataIndex: 'created_at', width: 150, render: fmtTime },
          { title: '支付时间', dataIndex: 'paid_at', width: 150, render: fmtTime },
          { title: '发货时间', dataIndex: 'delivered_at', width: 150, render: fmtTime },
          {
            title: '操作',
            width: 110,
            fixed: 'right',
            render: (_, record) => (
              <Popconfirm
                title="向微信查单并同步状态？"
                description="若微信侧已支付将自动补发货并开通会员"
                onConfirm={() => onSync(record)}
              >
                <Button
                  size="small"
                  type="link"
                  loading={syncing === record.out_trade_no}
                  disabled={syncing !== '' && syncing !== record.out_trade_no}
                >
                  同步状态
                </Button>
              </Popconfirm>
            ),
          },
        ]}
        scroll={{ x: 1480 }}
      />
    </div>
  )
}
