import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Input, message, Space, Table, Typography } from 'antd'
import { getConfigs, updateConfig } from '@/api'
import type { SysConfig } from '@/types'

/** 系统配置（ADR-005 商业参数配置化）：键值列表 + 行内编辑 */
export default function Configs() {
  const [list, setList] = useState<SysConfig[]>([])
  const [loading, setLoading] = useState(false)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [editRemark, setEditRemark] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setList(await getConfigs())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const startEdit = (record: SysConfig) => {
    setEditingKey(record.key)
    setEditValue(record.value)
    setEditRemark(record.remark)
  }

  const onSave = async (key: string) => {
    if (editValue.trim() === '') {
      message.warning('配置值不能为空')
      return
    }
    setSaving(true)
    try {
      await updateConfig(key, { value: editValue, remark: editRemark })
      message.success('配置已保存，实时生效')
      setEditingKey(null)
      load()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message="配置实时生效，下单金额以服务端计算为准"
        description="定价、运费、制作时效、AI 额度、视频开关等商业参数均从此处读取（DB 覆盖 > 配置文件默认，ADR-005）。前端展示价格仅作参考，下单金额由服务端按当前配置计算并快照。"
      />
      <Table<SysConfig>
        rowKey="key"
        loading={loading}
        dataSource={list}
        pagination={{ pageSize: 20, showTotal: (t) => `共 ${t} 条` }}
        columns={[
          {
            title: '配置键',
            dataIndex: 'key',
            width: 240,
            render: (v: string) => <Typography.Text code>{v}</Typography.Text>,
          },
          {
            title: '配置值',
            dataIndex: 'value',
            width: 220,
            render: (v: string, record) =>
              editingKey === record.key ? (
                <Input value={editValue} onChange={(e) => setEditValue(e.target.value)} />
              ) : (
                <Typography.Text strong>{v}</Typography.Text>
              ),
          },
          {
            title: '备注',
            dataIndex: 'remark',
            render: (v: string, record) =>
              editingKey === record.key ? (
                <Input value={editRemark} onChange={(e) => setEditRemark(e.target.value)} placeholder="备注" />
              ) : (
                v
              ),
          },
          { title: '修改人', dataIndex: 'updated_by', width: 100 },
          { title: '修改时间', dataIndex: 'updated_at', width: 160, render: (v: string) => v.slice(0, 16).replace('T', ' ') },
          {
            title: '操作',
            width: 140,
            render: (_, record) =>
              editingKey === record.key ? (
                <Space>
                  <Button size="small" type="primary" loading={saving} onClick={() => onSave(record.key)}>
                    保存
                  </Button>
                  <Button size="small" onClick={() => setEditingKey(null)}>
                    取消
                  </Button>
                </Space>
              ) : (
                <Button size="small" type="link" onClick={() => startEdit(record)}>
                  编辑
                </Button>
              ),
          },
        ]}
      />
    </div>
  )
}
