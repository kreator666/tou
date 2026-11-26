import { useCallback, useEffect, useState } from 'react'
import { Input, Select, Space, Table } from 'antd'
import { getAudits } from '@/api'
import type { AuditLog } from '@/types'

const actionOptions = ['登录', '订单审核', '发货', '写卡完成', '校验录入', '售后核验', '配置修改', '换卡', '订单取消', '设计预检', '批次填写']

/** 审计日志：只读列表，可按操作人 / 动作类型筛选 */
export default function AuditLogs() {
  const [list, setList] = useState<AuditLog[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [loading, setLoading] = useState(false)
  const [filters, setFilters] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getAudits({ ...filters, page, page_size: pageSize })
      setList(res.list)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [filters, page, pageSize])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div>
      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search
          placeholder="操作人"
          allowClear
          style={{ width: 160 }}
          onSearch={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, actor: v }))
          }}
        />
        <Select
          placeholder="动作类型"
          allowClear
          style={{ width: 150 }}
          options={actionOptions.map((s) => ({ value: s, label: s }))}
          onChange={(v) => {
            setPage(1)
            setFilters((f) => ({ ...f, action: v ?? '' }))
          }}
        />
      </Space>

      <Table<AuditLog>
        rowKey="id"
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
          { title: 'ID', dataIndex: 'id', width: 80 },
          { title: '操作人', dataIndex: 'actor', width: 110 },
          { title: '动作', dataIndex: 'action', width: 110 },
          { title: '对象', dataIndex: 'target', width: 180 },
          { title: '详情', dataIndex: 'detail', ellipsis: true },
          { title: '时间', dataIndex: 'ts', width: 170, render: (v: string) => v.slice(0, 16).replace('T', ' ') },
        ]}
      />
    </div>
  )
}
