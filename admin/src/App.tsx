import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AdminLayout from '@/layouts/AdminLayout'
import Login from '@/pages/Login'
import Dashboard from '@/pages/Dashboard'
import Orders from '@/pages/Orders'
import Precheck from '@/pages/Precheck'
import WriteTasks from '@/pages/WriteTasks'
import AfterSale from '@/pages/AfterSale'
import Skus from '@/pages/Skus'
import Configs from '@/pages/Configs'
import AuditLogs from '@/pages/AuditLogs'
import MemberOrders from '@/pages/MemberOrders'

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<AdminLayout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/member-orders" element={<MemberOrders />} />
          <Route path="/precheck" element={<Precheck />} />
          <Route path="/write-tasks" element={<WriteTasks />} />
          <Route path="/aftersale" element={<AfterSale />} />
          <Route path="/skus" element={<Skus />} />
          <Route path="/configs" element={<Configs />} />
          <Route path="/audits" element={<AuditLogs />} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
