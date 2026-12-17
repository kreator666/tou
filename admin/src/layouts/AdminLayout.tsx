import { useEffect } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Button, Dropdown, Layout, Menu, Space, Tag } from 'antd'
import {
  AppstoreOutlined,
  AuditOutlined,
  CreditCardOutlined,
  CrownOutlined,
  DashboardOutlined,
  FileProtectOutlined,
  LogoutOutlined,
  SettingOutlined,
  ShoppingOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { useAuthStore } from '@/store/auth'

const { Sider, Header, Content } = Layout

const menuItems = [
  { key: '/dashboard', icon: <DashboardOutlined />, label: '仪表盘' },
  { key: '/orders', icon: <ShoppingOutlined />, label: '订单管理' },
  { key: '/member-orders', icon: <CrownOutlined />, label: '会员订单' },
  { key: '/precheck', icon: <FileProtectOutlined />, label: '设计预检' },
  { key: '/write-tasks', icon: <CreditCardOutlined />, label: '写卡任务' },
  { key: '/aftersale', icon: <AuditOutlined />, label: '售后管理' },
  { key: '/skus', icon: <AppstoreOutlined />, label: '商品管理' },
  { key: '/configs', icon: <SettingOutlined />, label: '系统配置' },
  { key: '/audits', icon: <FileProtectOutlined />, label: '审计日志' },
]

/** 后台整体布局：左侧菜单 + 顶栏（用户名 / 退出） */
export default function AdminLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const { token, username, logout } = useAuthStore()

  // 路由守卫：未登录跳登录页
  useEffect(() => {
    if (!token) navigate('/login', { replace: true })
  }, [token, navigate])

  if (!token) return null

  const useMock = import.meta.env.VITE_USE_MOCK !== 'false'

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider theme="dark" width={220}>
        <div style={{ color: '#fff', fontSize: 18, fontWeight: 600, padding: '18px 24px' }}>
          碰头管理后台
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            background: '#fff',
            padding: '0 24px',
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            borderBottom: '1px solid #f0f0f0',
          }}
        >
          <Space>
            {useMock && <Tag color="orange">Mock 模式</Tag>}
            <Dropdown
              menu={{
                items: [
                  {
                    key: 'logout',
                    icon: <LogoutOutlined />,
                    label: '退出登录',
                    onClick: () => {
                      logout()
                      navigate('/login', { replace: true })
                    },
                  },
                ],
              }}
            >
              <Button type="text" icon={<UserOutlined />}>
                {username || 'admin'}
              </Button>
            </Dropdown>
          </Space>
        </Header>
        <Content style={{ padding: 24 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}
