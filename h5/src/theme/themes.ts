import type { ThemeToken } from '../types'

// Atmospheric Glass V2.3 四主题（对齐 design-system/main-ui/atmospheric-glass/V2.3/tokens.css）
// 默认 Glass Day：#F2F5F6 背景 + 环境光、玻璃卡片、#254876 主按钮
// 同时映射旧版 --tou-* 变量，保证未改造区块与后端增量 vars 平滑过渡
export const FALLBACK_THEMES: Record<string, Record<string, string>> = {
  'glass-day': {
    '--background': '#F2F5F6',
    '--surface': '#FFFFFF',
    '--glass-tint': 'rgba(255,255,255,.62)',
    '--glass-tint-strong': 'rgba(255,255,255,.78)',
    '--border': '#D7E1E5',
    '--text': '#20333C',
    '--secondary': '#74858D',
    '--supporting': '#4D6570',
    '--active': '#267BFF',
    '--ambient': '#8BC5D4',
    '--cta': '#254876',
    '--on-cta': '#FFFFFF',
    '--shadow-float': '0 18px 48px rgba(32, 51, 60, 0.12)',
    '--shadow-card': '0 4px 16px rgba(32, 51, 60, 0.05)',

    '--tou-bg': '#F2F5F6',
    '--tou-surface': '#FFFFFF',
    '--tou-text': '#20333C',
    '--tou-text-secondary': '#4D6570',
    '--tou-primary': '#254876',
    '--tou-accent': '#267BFF',
    '--tou-border': '#D7E1E5',
    '--tou-header-from': '#254876',
    '--tou-header-to': '#1B3554',
    '--tou-page-from': '#E6EEF2',
    '--tou-page-to': '#F2F5F6',
    '--tou-shadow': '0 18px 48px rgba(32, 51, 60, 0.10)',
  },
  'glass-night': {
    '--background': '#111C24',
    '--surface': '#1C2C35',
    '--glass-tint': 'rgba(185,220,232,.08)',
    '--glass-tint-strong': 'rgba(28,44,53,.82)',
    '--border': '#405966',
    '--text': '#E9F0F2',
    '--secondary': '#9CAFB8',
    '--supporting': '#9CAFB8',
    '--active': '#A8D5EE',
    '--ambient': '#367D90',
    '--cta': '#A8D5EE',
    '--on-cta': '#112B3A',
    '--shadow-float': '0 18px 48px rgba(0, 0, 0, 0.36)',
    '--shadow-card': '0 4px 16px rgba(0, 0, 0, 0.24)',

    '--tou-bg': '#111C24',
    '--tou-surface': '#1C2C35',
    '--tou-text': '#E9F0F2',
    '--tou-text-secondary': '#9CAFB8',
    '--tou-primary': '#A8D5EE',
    '--tou-accent': '#8BC5D4',
    '--tou-border': '#405966',
    '--tou-header-from': '#1C2C35',
    '--tou-header-to': '#111C24',
    '--tou-page-from': '#0C151C',
    '--tou-page-to': '#111C24',
    '--tou-shadow': '0 18px 48px rgba(0, 0, 0, 0.36)',
  },
  'member-day': {
    '--background': '#F5F2EA',
    '--surface': '#FFFCF5',
    '--glass-tint': 'rgba(255,255,255,.45)',
    '--glass-tint-strong': 'rgba(255,252,245,.82)',
    '--border': '#DDD7C9',
    '--text': '#27343B',
    '--secondary': '#8B8172',
    '--supporting': '#625B4F',
    '--active': '#267BFF',
    '--ambient': '#C7AE84',
    '--cta': '#254876',
    '--on-cta': '#FFFFFF',
    '--shadow-float': '0 18px 48px rgba(98, 91, 79, 0.14)',
    '--shadow-card': '0 4px 16px rgba(98, 91, 79, 0.08)',

    '--tou-bg': '#F5F2EA',
    '--tou-surface': '#FFFCF5',
    '--tou-text': '#27343B',
    '--tou-text-secondary': '#625B4F',
    '--tou-primary': '#254876',
    '--tou-accent': '#B79A67',
    '--tou-border': '#DDD7C9',
    '--tou-header-from': '#254876',
    '--tou-header-to': '#1B3554',
    '--tou-page-from': '#EDE7DA',
    '--tou-page-to': '#F5F2EA',
    '--tou-shadow': '0 18px 48px rgba(98, 91, 79, 0.14)',
  },
  'member-night': {
    '--background': '#18211F',
    '--surface': '#26312D',
    '--glass-tint': 'rgba(229,213,178,.07)',
    '--glass-tint-strong': 'rgba(38,49,45,.85)',
    '--border': '#46564F',
    '--text': '#F0EEE6',
    '--secondary': '#AAA89E',
    '--supporting': '#BAC6BD',
    '--active': '#A8D5EE',
    '--ambient': '#8A724B',
    '--cta': '#A8D5EE',
    '--on-cta': '#112B3A',
    '--shadow-float': '0 18px 48px rgba(0, 0, 0, 0.38)',
    '--shadow-card': '0 4px 16px rgba(0, 0, 0, 0.24)',

    '--tou-bg': '#18211F',
    '--tou-surface': '#26312D',
    '--tou-text': '#F0EEE6',
    '--tou-text-secondary': '#BAC6BD',
    '--tou-primary': '#A8D5EE',
    '--tou-accent': '#B99B67',
    '--tou-border': '#46564F',
    '--tou-header-from': '#26312D',
    '--tou-header-to': '#18211F',
    '--tou-page-from': '#101715',
    '--tou-page-to': '#18211F',
    '--tou-shadow': '0 18px 48px rgba(0, 0, 0, 0.38)',
  },
}

const LEGACY_THEME_ALIAS: Record<string, string> = {
  business: 'glass-day',
  'minimal-tech': 'glass-day',
}

export const DEFAULT_THEME_NAME = 'glass-day'

/** 主题 token JSON → CSS variables 注入 :root;缺省字段回落到 Atmospheric Glass V2.3 默认主题 */
export function applyTheme(token: ThemeToken | null): void {
  const key = token?.name ? (LEGACY_THEME_ALIAS[token.name] ?? token.name) : DEFAULT_THEME_NAME
  const base = FALLBACK_THEMES[key] || FALLBACK_THEMES[DEFAULT_THEME_NAME]
  const vars = { ...base, ...(token?.vars ?? {}) }
  const root = document.documentElement
  root.dataset.theme = key
  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, v)
  }
}
