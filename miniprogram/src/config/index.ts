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
 * mock 开关：true 时所有接口走 src/mock/ 本地数据，后端未启动也可全功能演示。
 * 联调时置 false（或设环境变量 TARO_APP_MOCK=false）。
 */
export const MOCK_ENABLED = process.env.TARO_APP_MOCK !== 'false'

/** 短链域名（NFC 卡 URI 前缀），对应架构文档 t.* 短域名 */
export const SHORT_LINK_BASE = 'https://t.tou.example/c'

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
