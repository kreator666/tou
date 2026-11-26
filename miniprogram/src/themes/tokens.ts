// 主题 token 定义（ADR/PRD 第七章 + 架构 4.6）
// design token 三层：color / typography / radius-shadow（motion、art-assets M2 预留）
// token JSON 后续由服务端 theme 表下发，M1 前端内置两套

export interface ThemeToken {
  /** 主题 ID，与后端 theme 表一致 */
  id: string
  /** 主题中文名 */
  name: string
  /** CSS 变量表（变量名 -> 值），运行时注入根节点 */
  vars: Record<string, string>
}

/** 商务主题：海军蓝 / 深灰 / 香槟金 */
export const businessTheme: ThemeToken = {
  id: 'business',
  name: '商务',
  vars: {
    // 颜色
    '--color-primary': '#1B2A4A', // 海军蓝
    '--color-primary-light': '#2E4370',
    '--color-secondary': '#3A3F4B', // 深灰
    '--color-accent': '#C9A96A', // 香槟金
    '--color-bg': '#F5F6F8',
    '--color-card-bg': '#FFFFFF',
    '--color-text': '#1F2329',
    '--color-text-secondary': '#6B7280',
    '--color-text-inverse': '#FFFFFF',
    '--color-border': '#E5E7EB',
    '--color-success': '#2F9E6E',
    '--color-warning': '#D97706',
    '--color-danger': '#DC2626',
    // 字号层级
    '--font-xs': '11px',
    '--font-sm': '13px',
    '--font-md': '15px',
    '--font-lg': '18px',
    '--font-xl': '22px',
    // 圆角
    '--radius-sm': '4px',
    '--radius-md': '8px',
    '--radius-lg': '14px',
    // 阴影
    '--shadow-card': '0 2px 10px rgba(27, 42, 74, 0.08)',
    '--shadow-float': '0 6px 20px rgba(27, 42, 74, 0.16)',
  },
}

/** 极简科技主题：冰白 / 钛灰 / 青绿 */
export const minimalTechTheme: ThemeToken = {
  id: 'minimal-tech',
  name: '极简科技',
  vars: {
    '--color-primary': '#0E7C7B', // 青绿
    '--color-primary-light': '#17A2A0',
    '--color-secondary': '#8A9199', // 钛灰
    '--color-accent': '#35C4B5',
    '--color-bg': '#F4F7F7', // 冰白
    '--color-card-bg': '#FFFFFF',
    '--color-text': '#21272B',
    '--color-text-secondary': '#7A848C',
    '--color-text-inverse': '#FFFFFF',
    '--color-border': '#DFE5E6',
    '--color-success': '#0E7C7B',
    '--color-warning': '#D97706',
    '--color-danger': '#DC2626',
    '--font-xs': '11px',
    '--font-sm': '13px',
    '--font-md': '15px',
    '--font-lg': '18px',
    '--font-xl': '22px',
    '--radius-sm': '6px',
    '--radius-md': '10px',
    '--radius-lg': '18px',
    '--shadow-card': '0 2px 8px rgba(14, 124, 123, 0.07)',
    '--shadow-float': '0 6px 18px rgba(14, 124, 123, 0.14)',
  },
}

export const themes: ThemeToken[] = [businessTheme, minimalTechTheme]

export const DEFAULT_THEME_ID = 'business'
