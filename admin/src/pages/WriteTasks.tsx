import { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Radio,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import { completeWriteTask, getWriteTasks, setWriteTaskBatch, verifyWriteTask } from '@/api'
import type { WriteTask, WriteTaskStatus } from '@/types'

const statusColor: Record<WriteTaskStatus, string> = {
  待写入: 'default',
  已写入: 'blue',
  校验通过: 'green',
  校验失败: 'red',
}

const statusOptions: WriteTaskStatus[] = ['待写入', '已写入', '校验通过', '校验失败']

/** 写卡任务（ADR-003 出厂前写卡）：写卡 → 读写校验 → 批次 → 发货 */
export default function WriteTasks() {
  const [list, setList] = useState<WriteTask[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [loading, setLoading] = useState(false)
  const [filters, setFilters] = useState<Record<string, string>>({})

  const [verifyTarget, setVerifyTarget] = useState<WriteTask | null>(null)
  const [batchTarget, setBatchTarget] = useState<WriteTask | null>(null)
  const [verifyForm] = Form.useForm<{ result: '通过' | '失败'; remark?: string }>()
  const [batchForm] = Form.useForm<{ batch_no: string }>()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getWriteTasks({ ...filters, page, page_size: pageSize })
      setList(res.list)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [filters, page, pageSize])

  useEffect(() => {
    load()
  }, [load])

  const onComplete = async (task: WriteTask) => {
    await completeWriteTask(task.task_id)
    message.success('已标记写入完成')
    load()
  }

  const onVerify = async () => {
    const values = await verifyForm.validateFields()
    if (!verifyTarget) return
    await verifyWriteTask(verifyTarget.task_id, values)
    message.success('校验结果已录入')
    setVerifyTarget(null)
    verifyForm.resetFields()
    load()
  }

  const onBatch = async () => {
    const { batch_no } = await batchForm.validateFields()
    if (!batchTarget) return
    await setWriteTaskBatch(batchTarget.task_id, { batch_no })
    message.success('批次号已保存')
    setBatchTarget(null)
    batchForm.resetFields()
    load()
  }

  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="出厂前写卡流程（ADR-003）"
        description="下单支付后生成 public_token 与写卡数据 → 产线写卡（URI + 可选 Text 记录）→ 读写校验（逐张记录）→ 锁定 URI 区 → 发货。用户在小程序内激活后卡生效。"
      />
      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search
          placeholder="任务号"
          allowClear
          style={{ width: 160 }}
          onSearch={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, task_id: v }))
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
        <Input.Search
          placeholder="card_id / token"
          allowClear
          style={{ width: 180 }}
          onSearch={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, card_id: v }))
          }}
        />
        <Select
          placeholder="状态"
          allowClear
          style={{ width: 130 }}
          options={statusOptions.map((s) => ({ value: s, label: s }))}
          onChange={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, status: v ?? '' }))
          }}
        />
      </Space>

      <Table<WriteTask>
        rowKey="task_id"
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
          { title: '任务号', dataIndex: 'task_id', width: 110 },
          { title: '订单号', dataIndex: 'order_id' },
          { title: 'card_id', dataIndex: 'card_id', width: 110 },
          {
            title: 'public_token',
            dataIndex: 'public_token',
            width: 150,
            render: (v: string) => (
              <Typography.Text code copyable={{ text: v }}>
                {v.slice(0, 10)}…
              </Typography.Text>
            ),
          },
          {
            title: '写入内容',
            dataIndex: 'write_payload',
            ellipsis: { showTitle: false },
            render: (v: string) => (
              <Typography.Text type="secondary" style={{ fontSize: 12 }} title={v}>
                {v}
              </Typography.Text>
            ),
          },
          {
            title: '状态',
            dataIndex: 'status',
            width: 100,
            render: (v: WriteTaskStatus) => <Tag color={statusColor[v]}>{v}</Tag>,
          },
          {
            title: '校验结果',
            width: 150,
            render: (_, r) =>
              r.verify_result ? (
                <>
                  <Tag color={r.verify_result === '通过' ? 'green' : 'red'}>{r.verify_result}</Tag>
                  {r.verify_remark && (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {r.verify_remark}
                    </Typography.Text>
                  )}
                </>
              ) : (
                '-'
              ),
          },
          { title: '批次号', dataIndex: 'batch_no', width: 110, render: (v?: string) => v ?? '-' },
          { title: '操作员', dataIndex: 'operator', width: 90, render: (v?: string) => v ?? '-' },
          { title: '更新时间', dataIndex: 'updated_at', width: 150, render: (v: string) => v.slice(0, 16).replace('T', ' ') },
          {
            title: '操作',
            width: 220,
            render: (_, record) => (
              <Space wrap>
                {record.status === '待写入' && (
                  <Popconfirm title="确认已完成写卡？" onConfirm={() => onComplete(record)}>
                    <Button size="small" type="link">
                      标记写入完成
                    </Button>
                  </Popconfirm>
                )}
                {record.status === '已写入' && (
                  <Button size="small" type="link" onClick={() => setVerifyTarget(record)}>
                    录入校验结果
                  </Button>
                )}
                {(record.status === '已写入' || record.status === '校验通过') && !record.batch_no && (
                  <Button size="small" type="link" onClick={() => setBatchTarget(record)}>
                    填批次号
                  </Button>
                )}
                {record.status === '校验失败' && (
                  <Button size="small" type="link" onClick={() => setVerifyTarget(record)}>
                    复测录入
                  </Button>
                )}
              </Space>
            ),
          },
        ]}
      />

      {/* 校验结果弹窗 */}
      <Modal
        title={`录入读写校验结果 - ${verifyTarget?.task_id ?? ''}`}
        open={!!verifyTarget}
        onOk={onVerify}
        onCancel={() => setVerifyTarget(null)}
        okText="保存"
      >
        <Form form={verifyForm} layout="vertical" initialValues={{ result: '通过' }}>
          <Form.Item name="result" label="校验结果" rules={[{ required: true }]}>
            <Radio.Group>
              <Radio value="通过">通过</Radio>
              <Radio value="失败">失败</Radio>
            </Radio.Group>
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={2} placeholder="例如：UID 读取超时 / 复测通过" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 批次号弹窗 */}
      <Modal
        title={`填写批次号 - ${batchTarget?.task_id ?? ''}`}
        open={!!batchTarget}
        onOk={onBatch}
        onCancel={() => setBatchTarget(null)}
        okText="保存"
      >
        <Form form={batchForm} layout="vertical">
          <Form.Item name="batch_no" label="批次号" rules={[{ required: true, message: '请填写批次号' }]}>
            <Input placeholder="例如 B20261125" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
