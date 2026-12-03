// 透卡工坊 tab：模板库（分类 tab + 卡片网格）
// 预览图所见即所得（ADR-011）：
// - 普通模板 → utils/bgArt 生成纹理（utils/templatePresets 预设）
// - 动态同款（category='dynamic'）→ 名片动态区同算法同配色的静态定格（utils/cardBg 分发）
import { View, Text, ScrollView, Canvas } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getTemplates } from '@/api/design'
import { getMyProfile } from '@/api/profile'
import { Profile, Template } from '@/api/types'
import ThemeRoot from '@/components/ThemeRoot'
import { requireAuth } from '@/utils/auth'
import { initCanvas2d } from '@/utils/canvas'
import { drawCardBg } from '@/utils/cardBg'
import { getTemplatePreset } from '@/utils/templatePresets'
import { getTemplate } from '@/dynamic/templates'
import './index.scss'

// 分类：动态同款（ADR-011，与名片动态区一致的生成艺术模板）排在最前作主推
const CATEGORIES = [
  { key: '', label: '全部' },
  { key: 'dynamic', label: '动态同款' },
  { key: 'business', label: '商务' },
  { key: 'tech', label: '科技' },
  { key: 'anime', label: '动漫' },
  { key: 'comic', label: '美漫' },
]

export default function WorkshopPage() {
  const [category, setCategory] = useState('')
  const [templates, setTemplates] = useState<Template[]>([])
  /** 当前名片正在使用的动态模板 id（dynamic_config.mode='template' 时），用于「名片使用中」角标 */
  const [activeDynId, setActiveDynId] = useState('')

  useDidShow(() => {
    if (!requireAuth()) return
    // 名片动态区在用的模板：工坊里对应卡片打「名片使用中」角标，帮用户认出"我名片那款"
    getMyProfile().then((p: Profile | null) => {
      const dc = p?.dynamic_config
      setActiveDynId(dc?.mode === 'template' ? getTemplate(dc.template_id).id : '')
    })
    load(category)
  })

  const load = async (cat: string) => {
    const list = await getTemplates(cat || undefined)
    setTemplates(list)
    // 等预览画布挂载后按模板预设绘制（种子与模板 id 绑定，预览稳定）
    setTimeout(() => initPreviews(list), 100)
  }

  const initPreviews = (list: Template[]) => {
    list.forEach((tpl) => {
      const preset = getTemplatePreset(tpl)
      initCanvas2d(`tpl-preview-${tpl.template_id}`, ({ ctx, width, height }) => {
        drawCardBg(ctx, width, height, preset.bgArt, preset.bgColor, tpl.template_id * 97 + 7)
      })
    })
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

        {/* 动态同款说明（全部/动态同款分类下展示） */}
        {(category === '' || category === 'dynamic') && (
          <View className='workshop__banner'>
            <Text className='workshop__banner-title'>动态同款</Text>
            <Text className='workshop__banner-desc'>
              与名片动态区同款的生成艺术背景，卡面是它的静态定格——名片什么样，透卡就什么样
            </Text>
          </View>
        )}

        {/* 模板卡片网格 */}
        <View className='workshop__grid'>
          {templates.map((tpl) => (
            <View key={tpl.template_id} className='tpl-card' onClick={() => goDesigner(tpl)}>
              {/* 生成艺术预览：按模板预设（配色+纹理/静态帧）绘制，与设计器初始卡面一致 */}
              <Canvas type='2d' id={`tpl-preview-${tpl.template_id}`} className='tpl-card__preview' />
              {tpl.category === 'dynamic' && (
                <Text className='tpl-card__badge'>动态同款</Text>
              )}
              {tpl.category === 'dynamic' && activeDynId === getTemplate(tpl.theme_tag).id && (
                <Text className='tpl-card__badge tpl-card__badge--using'>名片使用中</Text>
              )}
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
