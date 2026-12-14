// V7 动态背景主题参数（移植自 docs/v7 原型 card-renderer.js）
// ⚠️ 与 h5 端（h5/src/dynamic/v7/themes.ts）逐行同步维护，修改请同步双端。
export type V7ThemeKey =
  | 'flow'
  | 'spectrum'
  | 'plasma'
  | 'mountain'
  | 'sunset'
  | 'sinkingTide'
  | 'tide'
  | 'blueArc'
  | 'coralGlow'
  | 'redCurrent'

export type V7Direction = 'horizontal' | 'diagonal' | 'vertical'

export interface V7ThemePreset {
  key: V7ThemeKey
  name: string
  caption: string
  mode: number
  colors: [string, string, string]
  motion: boolean
  speed: number
  direction: V7Direction
  fallback: string
  blur?: number
  noise?: number
  travel?: number
  sweep?: number
  flowContrast?: number
  flowAccent?: number
}

export const V7_THEME_LIST: V7ThemePreset[] = [
  {
    key: 'flow',
    name: '流体渐变',
    caption: '宽幅色场缓慢漂移',
    mode: 0,
    colors: ['#07182E', '#087BCB', '#6B75C9'],
    motion: true,
    speed: 1.45,
    direction: 'diagonal',
    fallback: 'radial-gradient(ellipse at 32% 42%,#087bcb,transparent 65%),linear-gradient(155deg,#273d9d,#07182e)',
    blur: 23,
    noise: 0.04,
    travel: 0.42,
    sweep: 0.35,
    flowContrast: 0.78,
    flowAccent: 0.5,
  },
  {
    key: 'spectrum',
    name: '光谱构成',
    caption: '斜向上慢入、快铺满卡、快退',
    mode: 1,
    colors: ['#0B0A1A', '#9364CB', '#3D5AFE'],
    motion: true,
    speed: 1.48,
    direction: 'horizontal',
    fallback: 'conic-gradient(from 262deg at 24% 52%,#10112a,#4644bb 10%,#a976d3 15%,#163194 22%,#111123 39%)',
    blur: 12,
    noise: 0.06,
  },
  {
    key: 'plasma',
    name: '等离子',
    caption: '曲线触边，颜色铺开后换角',
    mode: 2,
    colors: ['#0A0612', '#8A2BE2', '#00E0B8'],
    motion: true,
    speed: 0.97,
    direction: 'diagonal',
    fallback: 'radial-gradient(ellipse at 51% 46%,#6a49a9,transparent 25%),linear-gradient(105deg,#0a0612 37%,#30114e 49%,#09594e 53%,#0a0612 62%)',
    blur: 26,
    noise: 0.05,
  },
  {
    key: 'mountain',
    name: '远山',
    caption: '三层山脊和横向雾带慢移',
    mode: 5,
    colors: ['#C6DDFC', '#184C77', '#84FAFA'],
    motion: true,
    speed: 1.3,
    direction: 'horizontal',
    fallback: 'linear-gradient(165deg,#183252 28%,#678395 47%,#354e69 48%,#354e69 63%,#203c56 64%,#142c4a)',
  },
  {
    key: 'sunset',
    name: '日照弥散',
    caption: '云层让出太阳，环境光渐入晚霞',
    mode: 6,
    colors: ['#B8E0FF', '#FF621F', '#FFCD80'],
    motion: true,
    speed: 1.45,
    direction: 'horizontal',
    fallback: 'radial-gradient(ellipse at 60% 50%,#ffcd80,transparent 55%),linear-gradient(150deg,#57788f,#a85039,#33394f)',
  },
  {
    key: 'sinkingTide',
    name: '潮汐下沉',
    caption: '两道蓝灰浪带错相下沉，细浪花沿折弯消散',
    mode: 11,
    colors: ['#10243C', '#496D98', '#ADC6DA'],
    motion: true,
    speed: 1.24,
    direction: 'diagonal',
    fallback: 'radial-gradient(ellipse at 64% 34%,#adc6da,transparent 55%),linear-gradient(160deg,#496d98,#10243c)',
  },
  {
    key: 'tide',
    name: '潮汐晕染',
    caption: '两层浪沿浅沙岸推进',
    mode: 7,
    colors: ['#024F7F', '#2CB5FF', '#FFF8C0'],
    motion: true,
    speed: 1.5,
    direction: 'diagonal',
    fallback: 'linear-gradient(160deg,#fff8c0,#4df9eb 38%,#2cb5ff 67%,#024f7f)',
  },
  {
    key: 'blueArc',
    name: '蓝弧',
    caption: '暖光滑至边框，转蓝铺满再渐浅',
    mode: 8,
    colors: ['#050713', '#002FA7', '#37C6FF'],
    motion: true,
    speed: 1.35,
    direction: 'horizontal',
    fallback: 'linear-gradient(158deg,#050713 53%,#37c6ff 63%,#002fa7 68%)',
  },
  {
    key: 'coralGlow',
    name: '珊瑚流光',
    caption: '珊瑚橙与亮青聚散，交汇时浮出淡紫',
    mode: 9,
    colors: ['#255A81', '#F28464', '#4CFFEB'],
    motion: true,
    speed: 1.25,
    direction: 'diagonal',
    fallback: 'radial-gradient(ellipse at 78% 75%,#4cffeb,transparent 58%),linear-gradient(110deg,#f28464,#255a81)',
  },
  {
    key: 'redCurrent',
    name: '绯青流',
    caption: '绯红换边，青光聚拢后化开',
    mode: 10,
    colors: ['#175775', '#C51F28', '#48DDDB'],
    motion: true,
    speed: 1.3,
    direction: 'diagonal',
    fallback: 'radial-gradient(ellipse at 65% 55%,#48dddb,transparent 53%),linear-gradient(130deg,#c51f28,#175775 72%)',
  },
]

export const V7_THEMES: Record<V7ThemeKey, V7ThemePreset> = V7_THEME_LIST.reduce(
  (acc, item) => {
    acc[item.key] = item
    return acc
  },
  {} as Record<V7ThemeKey, V7ThemePreset>
)

export function normalizeV7ThemeKey(key?: string | null): V7ThemeKey {
  if (key === 'goldenTide') return 'sinkingTide'
  return key && Object.prototype.hasOwnProperty.call(V7_THEMES, key)
    ? (key as V7ThemeKey)
    : 'flow'
}

export function getV7Theme(key?: string | null): V7ThemePreset {
  return V7_THEMES[normalizeV7ThemeKey(key)]
}

export const V7_DIRECTIONS: Record<V7Direction, [number, number]> = {
  horizontal: [1, 0],
  diagonal: [0.7071, 0.7071],
  vertical: [0, 1],
}
