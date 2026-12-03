// 模板预设：让每个模板的风格名实相符
// 每套预设 = 正面底色 + 生成艺术纹理（utils/bgArt）+ 文字配色 + 背面底色
// 列表页用它渲染预览，设计器用它初始化 artwork；真实模板 id 不在表内时按主题/分类兜底
// 动态同款模板（category='dynamic'，ADR-011）不在此表：预设由 dynamic/templates 色板实时派生
import { Template } from '@/api/types'
import { getTemplate } from '@/dynamic/templates'
import { GEN_PREFIX } from '@/utils/cardBg'

export interface TemplatePreset {
  /** 正面底色 */
  bgColor: string
  /** 正面生成艺术纹理 id（bgArt.ts 内置模板） */
  bgArt: string
  /** 姓名主色 */
  nameColor: string
  /** 职位/副标题色 */
  titleColor: string
  /** 背面底色（二维码面保持浅底保证可扫） */
  backBgColor: string
}

/** 内置模板预设（key = 模板 id，与 mock/运营配置一一对应） */
const PRESETS: Record<number, TemplatePreset> = {
  1: { bgColor: '#1B2A4A', bgArt: 'facets', nameColor: '#FFFFFF', titleColor: '#C9A96A', backBgColor: '#FFFFFF' }, // 商务经典·横版
  2: { bgColor: '#F2F4F7', bgArt: 'stripes', nameColor: '#1F2329', titleColor: '#1B2A4A', backBgColor: '#FFFFFF' }, // 商务简约·竖版
  3: { bgColor: '#101828', bgArt: 'circuit', nameColor: '#FFFFFF', titleColor: '#2DD4BF', backBgColor: '#FFFFFF' }, // 科技线条·深色
  4: { bgColor: '#E6FFFA', bgArt: 'aurora', nameColor: '#134E4A', titleColor: '#0E7C7B', backBgColor: '#FFFFFF' }, // 科技渐变·浅色
  5: { bgColor: '#C48B9F', bgArt: 'sakura', nameColor: '#FFFFFF', titleColor: '#FFE4EC', backBgColor: '#FFFFFF' }, // 樱吹雪
  6: { bgColor: '#3B2A5A', bgArt: 'pixel', nameColor: '#FFFFFF', titleColor: '#C9A96A', backBgColor: '#FFFFFF' }, // 像素勇者
  7: { bgColor: '#B23A48', bgArt: 'halftone', nameColor: '#FFFFFF', titleColor: '#FFE8C9', backBgColor: '#FFFFFF' }, // 复古波点
  8: { bgColor: '#181A3A', bgArt: 'starfield', nameColor: '#FFFFFF', titleColor: '#C9A96A', backBgColor: '#FFFFFF' }, // 星际漫画
}

/** 主题/分类兜底：真实环境模板 id 不同的时候退化为同风格预设 */
const FALLBACK: Record<string, TemplatePreset> = {
  business: PRESETS[1],
  tech: PRESETS[3],
  'minimal-tech': PRESETS[3],
  anime: PRESETS[5],
  comic: PRESETS[7],
}

export function getTemplatePreset(
  tpl: Pick<Template, 'template_id' | 'category' | 'theme_tag'>,
): TemplatePreset {
  // 动态同款（ADR-011）：theme_tag = 动态模板 id，预设从 dynamic/templates 色板派生，
  // bgArt 用 'gen:<id>' 标记走 genart 静态帧渲染（utils/cardBg 分发）
  if (tpl.category === 'dynamic') {
    const dyn = getTemplate(tpl.theme_tag)
    return {
      bgColor: dyn.palette[0],
      bgArt: GEN_PREFIX + dyn.id,
      nameColor: dyn.nameColor,
      titleColor: dyn.titleColor,
      backBgColor: '#FFFFFF',
    }
  }
  return PRESETS[tpl.template_id] || FALLBACK[tpl.theme_tag] || FALLBACK[tpl.category] || PRESETS[1]
}
