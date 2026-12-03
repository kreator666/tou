// 动态展示区模板定义（ADR-010：生成式艺术背景 + 特征卡通小人 + 名字头衔）
// ⚠️ 与 h5 端（h5/src/dynamic/templates.ts）保持逐行一致：
//    模板 id/算法/色板/版式/旧 id 映射任何一侧修改都必须同步另一侧。
// 背景由 genart 引擎按 seed=displayName 生成：同一个人永远同一个背景。

export interface DynamicTemplate {
  id: string
  name: string
  /** genart 算法 id（见 genart/engine.ts createArt） */
  art: string
  /** 算法色板：[底色, 主色..., 强调色(palette[2] 兼作装饰色)] */
  palette: string[]
  /** 小人在动态区中的位置：left=左 1/4、center=水平居中、right=右 1/4（均垂直居中偏下） */
  personPos: 'left' | 'center' | 'right'
  /** 名字头衔位置：left/right=对应侧垂直居中，bottom=底部居中 */
  textPos: 'left' | 'right' | 'bottom'
  nameColor: string
  titleColor: string
  /** 暗底（文字加轻微 text-shadow） */
  dark: boolean
}

export const TEMPLATES: DynamicTemplate[] = [
  {
    id: 'flow-ink', name: '流墨', art: 'flow-ink',
    palette: ['#0b2440', '#0f4c81', '#c9a86a', '#e8d5a8'],
    personPos: 'right', textPos: 'left',
    nameColor: '#ffffff', titleColor: '#c9a86a', dark: true,
  },
  {
    id: 'aurora-wave', name: '极光', art: 'aurora-wave',
    palette: ['#eaf4f4', '#7fd8c8', '#12805c', '#a8c8f0'],
    personPos: 'center', textPos: 'bottom',
    nameColor: '#22303c', titleColor: '#12805c', dark: false,
  },
  {
    id: 'star-web', name: '星网', art: 'star-web',
    palette: ['#0d1b2e', '#37e2c8', '#c9a86a', '#ffffff'],
    personPos: 'left', textPos: 'right',
    nameColor: '#ffffff', titleColor: '#9be8dd', dark: true,
  },
  {
    id: 'lava-neon', name: '霓虹熔岩', art: 'lava-neon',
    palette: ['#14161c', '#7b2ff7', '#37e2c8', '#f72f8b'],
    personPos: 'left', textPos: 'right',
    nameColor: '#ffffff', titleColor: '#37e2c8', dark: true,
  },
  {
    id: 'silk-flow', name: '流丝', art: 'silk-flow',
    palette: ['#151a38', '#8ea7f0', '#c9a86a', '#f0a6b8'],
    personPos: 'right', textPos: 'left',
    nameColor: '#ffffff', titleColor: '#c9a86a', dark: true,
  },
  {
    id: 'far-mountain', name: '远山', art: 'far-mountain',
    palette: ['#f5f1e8', '#b8c8d4', '#c96f4a', '#3d5a76'],
    personPos: 'right', textPos: 'left',
    nameColor: '#2b3a4a', titleColor: '#c96f4a', dark: false,
  },
  {
    id: 'star-trail', name: '星轨', art: 'star-trail',
    palette: ['#0a1626', '#67e8f9', '#c9a86a', '#818cf8'],
    personPos: 'left', textPos: 'right',
    nameColor: '#ffffff', titleColor: '#67e8f9', dark: true,
  },
  {
    id: 'sea-wave', name: '青海波', art: 'sea-wave',
    palette: ['#f6f4ec', '#5b7ea6', '#c0564f', '#9db8d2'],
    personPos: 'center', textPos: 'bottom',
    nameColor: '#2f4a6b', titleColor: '#c0564f', dark: false,
  },
]

/** 旧模板 id → 新模板 id 兼容映射（历史 dynamic_config 数据不白屏） */
const LEGACY_ID_MAP: Record<string, string> = {
  'biz-navy': 'flow-ink',
  'aurora-mint': 'aurora-wave',
  'neon-night': 'lava-neon',
  'sunset-mag': 'star-web',
}

/** 按 id 取模板（自动映射旧 id），缺省/未知 id 回退第一款（flow-ink） */
export function getTemplate(id?: string | null): DynamicTemplate {
  const mapped = (id && LEGACY_ID_MAP[id]) || id
  return TEMPLATES.find((t) => t.id === mapped) || TEMPLATES[0]
}

/** 装饰颜色：取模板色板的强调色（palette[2]），供 DecorationLayer/编辑器使用 */
export function templateAccent(tpl: DynamicTemplate): string {
  return tpl.palette[2] || tpl.palette[1] || '#0E7C7B'
}
