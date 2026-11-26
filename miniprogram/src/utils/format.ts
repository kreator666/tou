// 展示格式化工具
import { CardStatus, ContactVisibility, Order } from '@/api/types'

/** 金额格式化（元 -> 保留两位小数字符串；兼容字符串金额） */
export function formatYuan(yuan: number | string | null | undefined): string {
  const n = typeof yuan === 'string' ? parseFloat(yuan) : yuan
  return (n || 0).toFixed(2)
}

/** 订单展示状态：待支付优先看 payment_status，其余看 fulfillment_status（server 中文枚举） */
export function orderStatusText(o: Order): string {
  return o.payment_status === '待支付' ? '待支付' : o.fulfillment_status
}

/** 状态对应标签样式类名（scss 中定义颜色） */
export function orderStatusClass(o: Order): string {
  const map: Record<string, string> = {
    待支付: 'tag--warning',
    待审核: 'tag--info',
    制作中: 'tag--primary',
    已发货: 'tag--primary',
    已签收: 'tag--success',
    售后中: 'tag--danger',
    已取消: 'tag--muted',
  }
  return map[orderStatusText(o)] || 'tag--muted'
}

/** 履约进度步骤（订单详情时间线用） */
export const FULFILL_STEPS = ['待支付', '待审核', '制作中', '已发货', '已签收']

export const CARD_STATUS_TEXT: Record<CardStatus, string> = {
  inactive: '未绑定', // ADR-008：出厂卡自动绑定，inactive 仅剩早期空白卡
  active: '使用中',
  lost: '已挂失',
  disabled: '已停用',
}

export const CARD_STATUS_CLASS: Record<CardStatus, string> = {
  inactive: 'tag--muted', // 不再强调"待激活"
  active: 'tag--success',
  lost: 'tag--danger',
  disabled: 'tag--muted',
}

/** 联系方式条目可见性文案（server contacts JSON：public|click|private） */
export const CONTACT_VISIBILITY_TEXT: Record<ContactVisibility, string> = {
  public: '公开',
  click: '点击可见',
  private: '私密',
}

/** 联系方式类型文案 */
export const CONTACT_TYPE_TEXT: Record<string, string> = {
  phone: '手机',
  email: '邮箱',
  wechat: '微信',
}

/**
 * 模板预览兜底色：server template 表的 preview_url 为占位路径（M1 无静态资源），
 * 列表/设计器暂按 theme_tag 渲染纯色占位，待 preview_url 可用后替换为图片。
 */
export function templateColor(themeTag: string): string {
  const map: Record<string, string> = {
    business: '#1B2A4A',
    'minimal-tech': '#0E7C7B',
    anime: '#C48B9F',
    comic: '#B23A48',
  }
  return map[themeTag] || '#1B2A4A'
}

/** ISO 时间 -> 本地可读格式 */
export function formatTime(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
