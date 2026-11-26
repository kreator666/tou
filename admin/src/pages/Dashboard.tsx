import { useEffect, useState } from 'react'
import { Card, Col, Row, Statistic, Typography } from 'antd'
import { getDashboard } from '@/api'
import type { DashboardData } from '@/types'

/** 仪表盘：今日订单 / 待预检 / 待发货 / 售后中 + 近 7 日趋势占位 */
export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getDashboard()
      .then(setData)
      .finally(() => setLoading(false))
  }, [])

  const max = Math.max(1, ...(data?.trend.map((t) => t.orders) ?? [1]))

  return (
    <div>
      <Row gutter={16}>
        <Col span={6}>
          <Card loading={loading}>
            <Statistic title="今日订单数" value={data?.today_orders ?? 0} />
          </Card>
        </Col>
        <Col span={6}>
          <Card loading={loading}>
            <Statistic title="待预检数" value={data?.pending_precheck ?? 0} valueStyle={{ color: '#fa8c16' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card loading={loading}>
            <Statistic title="待发货数" value={data?.pending_shipment ?? 0} valueStyle={{ color: '#1677ff' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card loading={loading}>
            <Statistic title="售后中数量" value={data?.in_aftersale ?? 0} valueStyle={{ color: '#cf1322' }} />
          </Card>
        </Col>
      </Row>
      <Card title="近 7 日订单趋势" style={{ marginTop: 16 }} loading={loading}>
        {/* 趋势占位：简单柱状图，后续可换图表库 */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 24, height: 180, padding: '0 8px' }}>
          {data?.trend.map((t) => (
            <div key={t.date} style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ marginBottom: 4, color: '#1677ff', fontWeight: 600 }}>{t.orders}</div>
              <div
                style={{
                  height: Math.max(4, (t.orders / max) * 120),
                  background: '#1677ff',
                  borderRadius: '4px 4px 0 0',
                  opacity: 0.75,
                }}
              />
              <div style={{ marginTop: 8, color: '#888', fontSize: 12 }}>{t.date.slice(5)}</div>
            </div>
          ))}
        </div>
        <Typography.Text type="secondary" style={{ display: 'block', marginTop: 12 }}>
          占位图表：后续接入 ECharts 等图表库替换。
        </Typography.Text>
      </Card>
    </div>
  )
}
