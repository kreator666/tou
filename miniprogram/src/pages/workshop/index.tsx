// 透卡工坊 tab：模板库（分类 tab + 卡片网格）
import { View, Text, ScrollView } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getTemplates } from '@/api/design'
import { Template } from '@/api/types'
import ThemeRoot from '@/components/ThemeRoot'
import { requireAuth } from '@/utils/auth'
import { templateColor } from '@/utils/format'
import './index.scss'

const CATEGORIES = [
  { key: '', label: '全部' },
  { key: 'business', label: '商务' },
  { key: 'tech', label: '科技' },
  { key: 'anime', label: '动漫' },
  { key: 'comic', label: '美漫' },
]

export default function WorkshopPage() {
  const [category, setCategory] = useState('')
  const [templates, setTemplates] = useState<Template[]>([])

  useDidShow(() => {
    if (!requireAuth()) return
    load(category)
  })

  const load = async (cat: string) => {
    setTemplates(await getTemplates(cat || undefined))
  }

  const switchCategory = (cat: string) => {
    setCategory(cat)
    load(cat)
  }

  const goDesigner = (tpl: Template) => {
    Taro.navigateTo({ url: `/pages/workshop-designer/index?templateId=${tpl.template_id}` })
  }

  return (
    <ThemeRoot>
      <View className='workshop'>
        {/* 分类 tab */}
        <ScrollView scrollX className='workshop__tabs'>
          {CATEGORIES.map((c) => (
            <Text
              key={c.key}
              className={`workshop__tab ${category === c.key ? 'workshop__tab--active' : ''}`}
              onClick={() => switchCategory(c.key)}
            >
              {c.label}
            </Text>
          ))}
        </ScrollView>

        {/* 模板卡片网格 */}
        <View className='workshop__grid'>
          {templates.map((tpl) => (
            <View key={tpl.template_id} className='tpl-card' onClick={() => goDesigner(tpl)}>
              {/* 预览占位：preview_url 为占位路径时用主题色兜底，正式版替换为 preview_url 图片 */}
              <View className='tpl-card__preview' style={{ background: templateColor(tpl.theme_tag) }}>
                <Text className='tpl-card__preview-text'>透</Text>
              </View>
              <View className='tpl-card__info'>
                <Text className='tpl-card__name'>{tpl.name}</Text>
                <Text className='tpl-card__cat'>
                  {CATEGORIES.find((c) => c.key === tpl.category)?.label}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {templates.length === 0 && (
          <View className='workshop__empty text-secondary'>该分类下暂无模板</View>
        )}
      </View>
    </ThemeRoot>
  )
}
