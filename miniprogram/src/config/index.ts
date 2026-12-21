// 运行时配置：API 地址与 mock 开关
// 可通过环境变量 TARO_APP_API_BASE / TARO_APP_MOCK 覆盖（TARO_APP_ 前缀变量由 Taro CLI 自动注入）

/**
 * 后端 API 基础地址。
 * - 小程序端：直连后端，dev 默认 http://localhost:8080/api
 * - H5 端：默认走相对路径 /api，dev 下由 devServer 代理到 8080（免跨域），
 *   生产部署时与后端同源反代即可；均可用 TARO_APP_API_BASE 覆盖
 */
export const API_BASE =
  process.env.TARO_APP_API_BASE ||
  (process.env.TARO_ENV === 'h5' ? '/api' : 'http://localhost:8080/api')

/**
 * mock 开关：默认 false 直连真实后端；仅在显式设 TARO_APP_MOCK=true 时走 src/mock/ 本地 UI 预览数据。
 */
export const MOCK_ENABLED = process.env.TARO_APP_MOCK === 'true'

/**
 * 支付 mock 开关：默认 false 走真实微信支付（后端 v3 JSAPI 下单 + wx.requestPayment）；
 * 仅在显式设 TARO_APP_PAY_MOCK=true 时下单页走 /mock-pay 模拟支付，便于无商户号环境开发。
 */
export const PAY_MOCK_ENABLED = process.env.TARO_APP_PAY_MOCK === 'true'

/**
 * 分享短链前缀（名片公开落地页，NFC 卡写入的亦是此链接，ADR-008）。
 * - 生产构建：默认当前 ECS 部署地址（见 deploy/aliyun-ecs.md）
 * - 本地 dev：默认 h5 落地页 dev 端口（h5/ vite 默认 5173）
 * - 均可用 TARO_APP_SHARE_BASE 覆盖；自有短域名 t.* 上线后统一切换
 */
export const SHORT_LINK_BASE =
  process.env.TARO_APP_SHARE_BASE ||
  (process.env.NODE_ENV === 'development'
    ? 'http://localhost:5173/c'
    : 'https://comedyclaw.cn/tou/c')

/** 后端源站（从 API_BASE 推导）：/uploads/** 静态资源拼接用 */
const API_ORIGIN = API_BASE.startsWith('http') ? API_BASE.replace(/\/api\/?$/, '') : ''

/**
 * 解析媒体资源 URL（头像等 /uploads/** 相对路径）。
 * - H5 dev：保持相对路径，由 devServer 代理 /uploads → 8080（免跨域）
 * - weapp：拼后端源站（dev 为 http://localhost:8080）
 * - 完整 URL / dataURL / blob / 小程序临时路径原样返回
 */
export function resolveMediaUrl(url?: string | null): string {
  if (!url) return ''
  if (/^(https?:|data:|blob:|wxfile:|file:)/.test(url)) return url
  return `${API_ORIGIN}${url}`
}
