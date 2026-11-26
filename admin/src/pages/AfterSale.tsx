import { useCallback, useEffect, useState } from 'react'
import {
  Button,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import { getAfterSales, replaceAfterSaleCard, reviewAfterSale } from '@/api'
import type { AfterSale, AfterSaleType } from '@/types'

const typeColor: Record<AfterSaleType, string> = {
  错印: 'orange',
  破损: 'volcano',
  芯片故障: 'red',
}

const statusColor: Record<AfterSale['status'], string> = {
  待核验: 'orange',
  已通过: 'blue',
  已驳回: 'default',
  已换卡: 'green',
}

/** 售后管理：核验 → 换卡（新 token，旧卡停用）/ 驳回 */
export default function AfterSalePage() {
  const [list, setList] = useState<AfterSale[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [loading, setLoading] = useState(false)
  const [filters, setFilters] = useState<Record<string, string>>({})

  const [rejectTarget, setRejectTarget] = useState<AfterSale | null>(null)
  const [rejectForm] = Form.useForm<{ reason: string }>()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getAfterSales({ ...filters, page, page_size: pageSize })
      setList(res.list)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [filters, page, pageSize])

  useEffect(() => {
    load()
  }, [load])

  const onApprove = async (item: AfterSale) => {
    await reviewAfterSale(item.aftersale_id, { approve: true })
    message.success('核验通过，可执行换卡')
    load()
  }

  const onReject = async () => {
    const { reason } = await rejectForm.validateFields()
    if (!rejectTarget) return
    await reviewAfterSale(rejectTarget.aftersale_id, { approve: false, reason })
    message.success('已驳回')
    setRejectTarget(null)
    rejectForm.resetFields()
    load()
  }

  const onReplace = async (item: AfterSale) => {
    const res = await replaceAfterSaleCard(item.aftersale_id)
    Modal.success({
      title: '换卡完成',
      content: (
        <div>
          <p>旧卡 {item.card_id} 已停用（token 挂失）。</p>
          <p>
            新卡 public_token：
            <Typography.Text code copyable={{ text: res.new_token }}>
              {res.new_token}
            </Typography.Text>
          </p>
          <p>新卡写卡任务已生成，请转交产线写卡。</p>
        </div>
      ),
    })
    load()
  }

  return (
    <div>
      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search
          placeholder="售后单号"
          allowClear
          style={{ width: 180 }}
          onSearch={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, aftersale_id: v }))
          }}
        />
        <Select
          placeholder="售后类型"
          allowClear
          style={{ width: 130 }}
          options={(['错印', '破损', '芯片故障'] as AfterSaleType[]).map((s) => ({ value: s, label: s }))}
          onChange={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, type: v ?? '' }))
          }}
        />
        <Select
          placeholder="状态"
          allowClear
          style={{ width: 130 }}
          options={(['待核验', '已通过', '已驳回', '已换卡'] as AfterSale['status'][]).map((s) => ({ value: s, label: s }))}
          onChange={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, status: v ?? '' }))
          }}
        />
      </Space>

      <Table<AfterSale>
        rowKey="aftersale_id"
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
          { title: '售后单号', dataIndex: 'aftersale_id', width: 120 },
          { title: '订单号', dataIndex: 'order_id' },
          { title: 'card_id', dataIndex: 'card_id', width: 110 },
          {
            title: '类型',
            dataIndex: 'type',
            width: 100,
            render: (v: AfterSaleType) => <Tag color={typeColor[v]}>{v}</Tag>,
          },
          { title: '申请原因', dataIndex: 'reason', ellipsis: true },
          {
            title: '状态',
            dataIndex: 'status',
            width: 90,
            render: (v: AfterSale['status']) => <Tag color={statusColor[v]}>{v}</Tag>,
          },
          {
            title: '新 token',
            dataIndex: 'new_token',
            width: 140,
            render: (v?: string) =>
              v ? (
                <Typography.Text code copyable={{ text: v }}>
                  {v.slice(0, 10)}…
                </Typography.Text>
              ) : (
                '-'
              ),
          },
          { title: '申请时间', dataIndex: 'created_at', width: 150, render: (v: string) => v.slice(0, 16).replace('T', ' ') },
          {
            title: '操作',
            width: 180,
            render: (_, record) => (
              <Space>
                {record.status === '待核验' && (
                  <>
                    <Popconfirm title="确认核验通过？" onConfirm={() => onApprove(record)}>
                      <Button size="small" type="link">
                        通过
                      </Button>
                    </Popconfirm>
                    <Button size="small" type="link" danger onClick={() => setRejectTarget(record)}>
                      驳回
                    </Button>
                  </>
                )}
                {record.status === '已通过' && (
                  <Popconfirm
                    title="确认换卡？"
                    description="旧卡将停用（token 挂失），系统自动生成新 token 并创建写卡任务"
                    onConfirm={() => onReplace(record)}
                  >
                    <Button size="small" type="link">
                      换卡
                    </Button>
                  </Popconfirm>
                )}
              </Space>
            ),
          },
        ]}
      />

      {/* 驳回原因弹窗 */}
      <Modal
        title={`驳回售后 - ${rejectTarget?.aftersale_id ?? ''}`}
        open={!!rejectTarget}
        onOk={onReject}
        onCancel={() => setRejectTarget(null)}
        okText="确认驳回"
        okButtonProps={{ danger: true }}
      >
        <Form form={rejectForm} layout="vertical">
          <Form.Item name="reason" label="驳回原因" rules={[{ required: true, message: '请填写驳回原因' }]}>
            <Input.TextArea rows={3} placeholder="例如：凭证照片无法确认芯片故障" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
