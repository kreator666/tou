import { useCallback, useEffect, useState } from 'react'
import {
  Button,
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
  Typography,
} from 'antd'
import { getPrecheckDetail, getPrechecks, reviewPrecheck } from '@/api'
import ArtworkPreview from '@/components/ArtworkPreview'
import type { Precheck, ProofStatus } from '@/types'

const statusColor: Record<ProofStatus, string> = {
  待预检: 'orange',
  通过: 'green',
  驳回: 'red',
}

/** 设计预检：待预检列表 + artwork 结构化预览 + 通过/驳回 */
export default function PrecheckPage() {
  const [list, setList] = useState<Precheck[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [loading, setLoading] = useState(false)
  const [filters, setFilters] = useState<Record<string, string>>({})

  const [detail, setDetail] = useState<Precheck | null>(null)
  const [rejectForm] = Form.useForm<{ reason: string }>()
  const [rejectOpen, setRejectOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getPrechecks({ ...filters, page, page_size: pageSize })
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
    const res = await getPrecheckDetail(id)
    setDetail(res)
  }

  const onApprove = async (id: string) => {
    await reviewPrecheck(id, { approve: true })
    message.success('预检已通过，订单进入制作')
    setDetail(null)
    load()
  }

  const onReject = async () => {
    const { reason } = await rejectForm.validateFields()
    if (!detail) return
    await reviewPrecheck(detail.design_id, { approve: false, reason })
    message.success('已驳回')
    setRejectOpen(false)
    rejectForm.resetFields()
    setDetail(null)
    load()
  }

  return (
    <div>
      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search
          placeholder="设计稿 ID"
          allowClear
          style={{ width: 180 }}
          onSearch={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, design_id: v }))
          }}
        />
        <Input.Search
          placeholder="订单号"
          allowClear
          style={{ width: 200 }}
          onSearch={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, order_id: v }))
          }}
        />
        <Select
          placeholder="预检状态"
          allowClear
          style={{ width: 130 }}
          options={(['待预检', '通过', '驳回'] as ProofStatus[]).map((s) => ({ value: s, label: s }))}
          onChange={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, proof_status: v ?? '' }))
          }}
        />
      </Space>

      <Table<Precheck>
        rowKey="design_id"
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
          { title: '设计稿 ID', dataIndex: 'design_id' },
          { title: '订单号', dataIndex: 'order_id' },
          { title: '模板', dataIndex: 'template_id' },
          { title: '用户', dataIndex: 'user_nickname' },
          {
            title: '预检状态',
            dataIndex: 'proof_status',
            width: 100,
            render: (v: ProofStatus) => <Tag color={statusColor[v]}>{v}</Tag>,
          },
          {
            title: '驳回原因',
            dataIndex: 'reject_reason',
            render: (v?: string) => v ?? '-',
          },
          { title: '提交时间', dataIndex: 'created_at', width: 170, render: (v: string) => v.slice(0, 16).replace('T', ' ') },
          {
            title: '操作',
            width: 100,
            render: (_, record) => (
              <Button size="small" type="link" onClick={() => openDetail(record.design_id)}>
                预检详情
              </Button>
            ),
          },
        ]}
      />

      {/* 预检详情抽屉 */}
      <Drawer
        title={
          detail ? (
            <Space>
              预检详情 {detail.design_id}
              <Tag color={statusColor[detail.proof_status]}>{detail.proof_status}</Tag>
            </Space>
          ) : (
            '预检详情'
          )
        }
        width={860}
        open={!!detail}
        onClose={() => setDetail(null)}
        footer={
          detail?.proof_status === '待预检' ? (
            <Space style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button danger onClick={() => setRejectOpen(true)}>
                驳回
              </Button>
              <Popconfirm title="确认预检通过？订单将进入制作" onConfirm={() => onApprove(detail.design_id)}>
                <Button type="primary">通过</Button>
              </Popconfirm>
            </Space>
          ) : null
        }
      >
        {detail && (
          <>
            <Typography.Paragraph type="secondary">
              订单号：{detail.order_id} ｜ 模板：{detail.template_id} ｜ 用户：{detail.user_nickname}
            </Typography.Paragraph>
            <ArtworkPreview artwork={detail.artwork} />
            <Typography.Title level={5} style={{ marginTop: 24 }}>
              artwork JSON
            </Typography.Title>
            <pre
              style={{
                background: '#f5f5f5',
                padding: 12,
                borderRadius: 6,
                maxHeight: 280,
                overflow: 'auto',
                fontSize: 12,
              }}
            >
              {JSON.stringify(detail.artwork, null, 2)}
            </pre>
          </>
        )}
      </Drawer>

      {/* 驳回原因弹窗 */}
      <Modal
        title="预检驳回"
        open={rejectOpen}
        onOk={onReject}
        onCancel={() => setRejectOpen(false)}
        okText="确认驳回"
        okButtonProps={{ danger: true }}
      >
        <Form form={rejectForm} layout="vertical">
          <Form.Item name="reason" label="驳回原因" rules={[{ required: true, message: '请填写驳回原因' }]}>
            <Input.TextArea rows={3} placeholder="例如：文字距安全区不足 3mm / 二维码对比度不足" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
