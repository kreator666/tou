import { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import {
  Alert,
  AutoComplete,
  Button,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Radio,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { createSku, deleteSku, getSkus, updateSku } from '@/api'
import type {
  ProductSku,
  ProductSkuCategory,
  ProductSkuPayload,
  ProductSkuStatus,
} from '@/types'

const categoryMeta: Record<ProductSkuCategory, { label: string; color: string }> = {
  physical_card: { label: '实体碰头卡', color: 'blue' },
  membership: { label: '会员套餐', color: 'purple' },
  virtual_goods: { label: '虚拟商品', color: 'cyan' },
}

type CategoryFilter = 'all' | ProductSkuCategory

interface SkuFormValues {
  sku_id: string
  name: string
  category: ProductSkuCategory
  unit_price?: number
  spec?: string
  description?: string
  chip_type?: string
  virtual_product_id?: string
  sort: number
  status: ProductSkuStatus
}

function toFormValues(record: ProductSku | null): SkuFormValues {
  return {
    sku_id: record?.sku_id ?? '',
    name: record?.name ?? '',
    category: record?.category ?? 'physical_card',
    unit_price: record ? Number(record.unit_price) : undefined,
    spec: record?.spec ?? '',
    description: record?.description ?? '',
    chip_type: record?.chip_type ?? '',
    virtual_product_id: record?.virtual_product_id ?? '',
    sort: record?.sort ?? 0,
    status: record?.status ?? 'ENABLED',
  }
}

/** 商品管理：维护实体卡材质、会员套餐与虚拟商品 SKU */
export default function Skus() {
  const [list, setList] = useState<ProductSku[]>([])
  const [loading, setLoading] = useState(false)
  const [category, setCategory] = useState<CategoryFilter>('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ProductSku | null>(null)
  const [saving, setSaving] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const [form] = Form.useForm<SkuFormValues>()
  const watchedCategory = Form.useWatch('category', form)
  const formCategory = watchedCategory ?? editing?.category ?? 'physical_card'

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setList(await getSkus())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const dataSource = useMemo(
    () => (category === 'all' ? list : list.filter((item) => item.category === category)),
    [list, category],
  )

  const openCreate = () => {
    setEditing(null)
    form.setFieldsValue(toFormValues(null))
    setModalOpen(true)
  }

  const openEdit = (record: ProductSku) => {
    setEditing(record)
    form.setFieldsValue(toFormValues(record))
    setModalOpen(true)
  }

  const onSubmit = async () => {
    const values = await form.validateFields().catch(() => null)
    if (!values) return
    setSaving(true)
    try {
      const payload: ProductSkuPayload = {
        sku_id: values.sku_id.trim(),
        name: values.name.trim(),
        category: values.category,
        unit_price: Number(values.unit_price),
        sort: values.sort ?? 0,
        status: values.status,
        spec: values.spec?.trim() || undefined,
        description: values.description?.trim() || undefined,
        chip_type: values.category === 'physical_card' ? values.chip_type?.trim() || undefined : undefined,
        virtual_product_id:
          values.category === 'physical_card' ? undefined : values.virtual_product_id?.trim() || undefined,
      }
      if (editing) {
        await updateSku(editing.sku_id, payload)
      } else {
        await createSku(payload)
      }
      message.success('保存成功，实时生效')
      setModalOpen(false)
      await load()
    } catch {
      // 接口错误已由响应拦截器统一提示，保留弹窗供修改
    } finally {
      setSaving(false)
    }
  }

  const onToggleStatus = async (record: ProductSku, checked: boolean) => {
    setTogglingId(record.sku_id)
    try {
      await updateSku(record.sku_id, {
        sku_id: record.sku_id,
        name: record.name,
        category: record.category,
        description: record.description,
        spec: record.spec,
        unit_price: Number(record.unit_price),
        chip_type: record.chip_type,
        virtual_product_id: record.virtual_product_id,
        sort: record.sort,
        status: checked ? 'ENABLED' : 'DISABLED',
      })
      message.success(checked ? '已上架，实时生效' : '已下架，实时生效')
      await load()
    } catch {
      // 接口错误已由响应拦截器统一提示
    } finally {
      setTogglingId(null)
    }
  }

  const onDelete = async (record: ProductSku) => {
    setDeletingId(record.sku_id)
    try {
      await deleteSku(record.sku_id)
      message.success('删除成功')
      await load()
    } catch (err) {
      const msg = axios.isAxiosError<{ message?: string }>(err)
        ? err.response?.data?.message || err.message
        : err instanceof Error
          ? err.message
          : ''
      if (msg.includes('订单引用')) {
        message.warning(msg || '该商品已有订单引用，建议改为下架')
      } else {
        message.error(msg || '删除失败')
      }
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="维护实体卡材质、会员套餐与虚拟商品；下单金额以服务端按 SKU 实时计价为准"
      />

      <Tabs
        activeKey={category}
        onChange={(key) => setCategory(key as CategoryFilter)}
        tabBarExtraContent={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新增商品
          </Button>
        }
        items={[
          { key: 'all', label: '全部' },
          { key: 'physical_card', label: '实体碰头卡' },
          { key: 'membership', label: '会员套餐' },
          { key: 'virtual_goods', label: '虚拟商品' },
        ]}
      />

      <Table<ProductSku>
        rowKey="sku_id"
        loading={loading}
        dataSource={dataSource}
        scroll={{ x: 1180 }}
        pagination={{ pageSize: 20, showTotal: (t) => `共 ${t} 条` }}
        columns={[
          {
            title: '商品 ID',
            dataIndex: 'sku_id',
            width: 140,
            render: (v: string) => <Typography.Text code style={{ whiteSpace: 'nowrap' }}>{v}</Typography.Text>,
          },
          { title: '名称', dataIndex: 'name', width: 140, ellipsis: true },
          {
            title: '分类',
            dataIndex: 'category',
            width: 110,
            render: (v: ProductSkuCategory) => <Tag color={categoryMeta[v]?.color}>{categoryMeta[v]?.label ?? v}</Tag>,
          },
          {
            title: '规格说明',
            dataIndex: 'spec',
            ellipsis: true,
            render: (v?: string) => v || '-',
          },
          {
            title: '单价',
            dataIndex: 'unit_price',
            width: 100,
            align: 'right',
            render: (v: number | string) => `¥${Number(v ?? 0).toFixed(2)}`,
          },
          {
            title: '芯片类型',
            dataIndex: 'chip_type',
            width: 100,
            render: (v?: string) => v || '-',
          },
          {
            title: '米大师道具 ID',
            dataIndex: 'virtual_product_id',
            width: 150,
            ellipsis: true,
            render: (v?: string) => v || '-',
          },
          { title: '排序', dataIndex: 'sort', width: 70, align: 'right' },
          {
            title: '状态',
            dataIndex: 'status',
            width: 100,
            render: (v: ProductSkuStatus, record) => (
              <Switch
                checked={v === 'ENABLED'}
                checkedChildren="上架"
                unCheckedChildren="下架"
                loading={togglingId === record.sku_id}
                onChange={(checked) => onToggleStatus(record, checked)}
              />
            ),
          },
          {
            title: '操作',
            width: 120,
            fixed: 'right',
            render: (_, record) => (
              <Space size={0}>
                <Button size="small" type="link" onClick={() => openEdit(record)}>
                  编辑
                </Button>
                <Popconfirm
                  title="确认删除该商品？"
                  description={`删除后不可恢复：${record.name}`}
                  okText="确认删除"
                  cancelText="取消"
                  okButtonProps={{ danger: true, loading: deletingId === record.sku_id }}
                  onConfirm={() => onDelete(record)}
                >
                  <Button size="small" type="link" danger>
                    删除
                  </Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title={editing ? `编辑商品 - ${editing.sku_id}` : '新增商品'}
        open={modalOpen}
        onOk={onSubmit}
        onCancel={() => setModalOpen(false)}
        okText="保存"
        cancelText="取消"
        confirmLoading={saving}
        maskClosable={false}
        destroyOnHidden
      >
        {modalOpen && (
          <Form<SkuFormValues>
            form={form}
            layout="vertical"
            preserve={false}
            initialValues={toFormValues(editing)}
          >
            <Form.Item
              name="sku_id"
              label="商品 ID"
              extra={editing ? '商品 ID 创建后不可修改' : '仅支持字母、数字和中划线，创建后不可修改'}
              rules={[
                { required: true, message: '请输入商品 ID' },
                { pattern: /^[A-Za-z0-9-]+$/, message: '商品 ID 仅支持字母、数字和中划线' },
              ]}
            >
              <Input placeholder="例如 pvc-clear" disabled={!!editing} maxLength={64} />
            </Form.Item>

            <Form.Item
              name="name"
              label="名称"
              rules={[
                { required: true, message: '请输入商品名称' },
                { whitespace: true, message: '商品名称不能为空' },
              ]}
            >
              <Input placeholder="例如 透卡·标准版" maxLength={100} />
            </Form.Item>

            <Form.Item name="category" label="分类" rules={[{ required: true, message: '请选择商品分类' }]}>
              <Select
                placeholder="请选择分类"
                options={(Object.keys(categoryMeta) as ProductSkuCategory[]).map((key) => ({
                  value: key,
                  label: categoryMeta[key].label,
                }))}
                onChange={(value: ProductSkuCategory) => {
                  if (value === 'physical_card') {
                    form.setFieldValue('virtual_product_id', undefined)
                  } else {
                    form.setFieldValue('chip_type', undefined)
                  }
                }}
              />
            </Form.Item>

            <Form.Item
              name="unit_price"
              label="单价"
              rules={[{ required: true, message: '请输入单价' }]}
            >
              <InputNumber min={0} precision={2} style={{ width: '100%' }} addonBefore="¥" placeholder="0.00" />
            </Form.Item>

            <Form.Item name="spec" label="规格说明">
              <Input placeholder="例如 85.6 × 54 mm / 透明 PVC" maxLength={200} />
            </Form.Item>

            <Form.Item name="description" label="描述">
              <Input.TextArea rows={3} placeholder="商品描述（可选）" maxLength={500} />
            </Form.Item>

            {formCategory === 'physical_card' && (
              <Form.Item name="chip_type" label="芯片类型">
                <AutoComplete
                  allowClear
                  placeholder="例如 NTAG213 / NTAG216"
                  options={['NTAG213', 'NTAG215', 'NTAG216'].map((v) => ({ value: v }))}
                  filterOption={(input, option) =>
                    String(option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                  }
                />
              </Form.Item>
            )}

            {(formCategory === 'membership' || formCategory === 'virtual_goods') && (
              <Form.Item name="virtual_product_id" label="米大师道具 ID">
                <Input placeholder="微信虚拟支付（米大师）道具 ID" maxLength={100} />
              </Form.Item>
            )}

            <Form.Item name="sort" label="排序" rules={[{ required: true, message: '请输入排序值' }]}>
              <InputNumber min={0} precision={0} step={1} style={{ width: '100%' }} placeholder="0" />
            </Form.Item>

            <Form.Item name="status" label="状态" rules={[{ required: true, message: '请选择状态' }]}>
              <Radio.Group
                options={[
                  { value: 'ENABLED', label: '上架' },
                  { value: 'DISABLED', label: '下架' },
                ]}
              />
            </Form.Item>
          </Form>
        )}
      </Modal>
    </div>
  )
}
