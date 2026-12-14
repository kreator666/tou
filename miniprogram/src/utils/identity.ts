import type { IdentityAssets } from '@/api/types'

export type RecognizedIdentity = Partial<Record<keyof IdentityAssets, string>>

const ROLE_ALIASES = '身份或职位|职位|身份|头衔|岗位'
const ORG_ALIASES = '公司|就职于|任职于|所在单位|工作单位'

export function identifyAssets(raw: string): RecognizedIdentity {
  const text = (raw || '').trim()
  if (!text) return {}
  const values: RecognizedIdentity = {}
  const lineValue = (aliases: string) => {
    const match = text.match(new RegExp(`(?:^|[\\n，；;])\\s*(?:${aliases})\\s*[：:]\\s*([^\\n，；;]+)`))
    return match?.[1]?.trim()
  }

  values.name = lineValue('姓名|名字')
  values.role = lineValue(ROLE_ALIASES)
  values.org = lineValue(ORG_ALIASES)

  if (!values.name) {
    values.name = text.match(/(?:我叫|我是)\s*([\u4e00-\u9fff·]{2,5})(?=[，。；;、\s]|$)/)?.[1]
  }
  if (!values.role) {
    values.role = text.match(/(?:目前|现在|长期)?(?:从事|负责|担任)\s*([^\n，。；;]+)/)?.[1]?.trim()
  }
  if (!values.org) {
    values.org =
      text.match(/(?:就职于|任职于)\s*([^\n，。；;]+)/)?.[1]?.trim() ||
      text.match(/(?:在|加入)\s*([\u4e00-\u9fffA-Za-z0-9（）()·]{2,30}(?:公司|集团|科技|工作室|中心|大学|学院|医院|银行|事务所))/)?.[1]
  }
  values.email = text.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/)?.[0]
  values.phone = text.match(/(?:^|\D)(1[3-9]\d{9})(?!\d)/)?.[1]
  values.wechat = text.match(/(?:微信号?|WeChat|wechat|WX|wx)\s*[：:]\s*([A-Za-z][A-Za-z0-9_-]{4,19})/)?.[1]
  values.douyin = lineValue('抖音|抖音号')
  values.red = lineValue('小红书|小红书号')
  values.website = text.match(/https?:\/\/[^\s，。；;]+/i)?.[0]

  return Object.fromEntries(Object.entries(values).filter(([, v]) => !!v)) as RecognizedIdentity
}
