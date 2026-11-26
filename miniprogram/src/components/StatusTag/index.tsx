// 状态标签（订单/卡片通用）
import { Text } from '@tarojs/components'
import './index.scss'

export default function StatusTag({ text, cls }: { text: string; cls: string }) {
  return <Text className={`tag ${cls}`}>{text}</Text>
}
