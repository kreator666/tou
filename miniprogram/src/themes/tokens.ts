// Atmospheric Glass V2.3 四主题 tokens（对齐 design-system/main-ui/atmospheric-glass/V2.3/tokens.css）
// 同时映射旧页面消费的 --color-* / --font-* / --radius-* / --shadow-* 变量，保证存量页面平滑过渡

export type ThemeId = 'glass-day' | 'glass-night' | 'member-day' | 'member-night'
export type ThemeScheme = 'light' | 'dark'
export type AppearanceMode = 'system' | 'light' | 'dark'
export type AmbientKey = ThemeId

export interface ThemeToken {
  id: ThemeId
  name: string
  scheme: ThemeScheme
  member: boolean
  ambient: AmbientKey
  vars: Record<string, string>
}

const TYPOGRAPHY_VARS: Record<string, string> = {
  '--font-xs': '11px',
  '--font-sm': '13px',
  '--font-md': '15px',
  '--font-lg': '18px',
  '--font-xl': '22px',
}

const RADIUS_VARS: Record<string, string> = {
  '--radius-sm': '6px',
  '--radius-md': '10px',
  '--radius-lg': '14px',
}

function buildVars(
  base: Record<string, string>,
  legacy: Record<string, string>
): Record<string, string> {
  return {
    ...base,
    ...legacy,
    ...TYPOGRAPHY_VARS,
    ...RADIUS_VARS,
  }
}

/** 清透白昼 Glass Day */
export const glassDayTheme: ThemeToken = {
  id: 'glass-day',
  name: '清透白昼',
  scheme: 'light',
  member: false,
  ambient: 'glass-day',
  vars: buildVars(
    {
      '--background': '#F2F5F6',
      '--surface': '#FFF',
      '--glass-tint': 'rgba(255,255,255,.18)',
      '--border': '#D7E1E5',
      '--text': '#20333C',
      '--secondary': '#74858D',
      '--supporting': '#4D6570',
      '--active': '#267BFF',
      '--ambient': '#8BC5D4',
      '--cta': '#245778',
      '--on-cta': '#FFF',
      '--gold': '#B79A67',
      '--tab-top': '#E8F2F7',
      '--tab-bottom': '#CEDFEA',
      '--tab-edge': '#A8C2D1',
      '--tab-ink': '#24495D',
    },
    {
      '--color-primary': '#245778',
      '--color-primary-light': '#3B6E96',
      '--color-secondary': '#74858D',
      '--color-accent': '#267BFF',
      '--color-bg': '#F2F5F6',
      '--color-card-bg': '#FFFFFF',
      '--color-text': '#20333C',
      '--color-text-secondary': '#4D6570',
      '--color-text-inverse': '#FFFFFF',
      '--color-border': '#D7E1E5',
      '--color-success': '#2F9E6E',
      '--color-warning': '#D97706',
      '--color-danger': '#DC2626',
      '--shadow-card': '0 2px 12px rgba(32, 51, 60, 0.06)',
      '--shadow-float': '0 8px 24px rgba(32, 51, 60, 0.14)',
    }
  ),
}

/** 深邃夜幕 Glass Night */
export const glassNightTheme: ThemeToken = {
  id: 'glass-night',
  name: '深邃夜幕',
  scheme: 'dark',
  member: false,
  ambient: 'glass-night',
  vars: buildVars(
    {
      '--background': '#111C24',
      '--surface': '#1C2C35',
      '--glass-tint': 'rgba(185,220,232,.08)',
      '--border': '#405966',
      '--text': '#E9F0F2',
      '--secondary': '#9CAFB8',
      '--supporting': '#9CAFB8',
      '--active': '#A8D5EE',
      '--ambient': '#367D90',
      '--cta': '#A8D5EE',
      '--on-cta': '#112B3A',
      '--gold': '#B79A67',
      '--tab-top': '#365061',
      '--tab-bottom': '#283D49',
      '--tab-edge': '#577789',
      '--tab-ink': '#E1EFF6',
    },
    {
      '--color-primary': '#A8D5EE',
      '--color-primary-light': '#C6E4F5',
      '--color-secondary': '#9CAFB8',
      '--color-accent': '#8BC5D4',
      '--color-bg': '#111C24',
      '--color-card-bg': '#1C2C35',
      '--color-text': '#E9F0F2',
      '--color-text-secondary': '#9CAFB8',
      '--color-text-inverse': '#112B3A',
      '--color-border': '#405966',
      '--color-success': '#4CC38A',
      '--color-warning': '#F59E0B',
      '--color-danger': '#F87171',
      '--shadow-card': '0 2px 12px rgba(0, 0, 0, 0.24)',
      '--shadow-float': '0 8px 24px rgba(0, 0, 0, 0.38)',
    }
  ),
}

/** 珍珠会员 Member Day */
export const memberDayTheme: ThemeToken = {
  id: 'member-day',
  name: '珍珠会员',
  scheme: 'light',
  member: true,
  ambient: 'member-day',
  vars: buildVars(
    {
      '--background': '#F5F2EA',
      '--surface': '#FFFCF5',
      '--glass-tint': 'rgba(255,255,255,.45)',
      '--border': '#DDD7C9',
      '--text': '#27343B',
      '--secondary': '#8B8172',
      '--supporting': '#625B4F',
      '--active': '#267BFF',
      '--ambient': '#C7AE84',
      '--gold': '#B79A67',
      '--cta': '#245778',
      '--on-cta': '#FFF',
      '--tab-top': '#E8F2F7',
      '--tab-bottom': '#CEDFEA',
      '--tab-edge': '#A8C2D1',
      '--tab-ink': '#24495D',
      '--member-surface': '#FFFCF5',
      '--member-edge': '#C7AE84',
      '--member-ink': '#8C6D3F',
    },
    {
      '--color-primary': '#245778',
      '--color-primary-light': '#3B6E96',
      '--color-secondary': '#8B8172',
      '--color-accent': '#B79A67',
      '--color-bg': '#F5F2EA',
      '--color-card-bg': '#FFFCF5',
      '--color-text': '#27343B',
      '--color-text-secondary': '#625B4F',
      '--color-text-inverse': '#FFFFFF',
      '--color-border': '#DDD7C9',
      '--color-success': '#2F9E6E',
      '--color-warning': '#B4690E',
      '--color-danger': '#DC2626',
      '--shadow-card': '0 2px 12px rgba(98, 91, 79, 0.08)',
      '--shadow-float': '0 8px 24px rgba(98, 91, 79, 0.16)',
    }
  ),
}

/** 烟晶会员 Member Night */
export const memberNightTheme: ThemeToken = {
  id: 'member-night',
  name: '烟晶会员',
  scheme: 'dark',
  member: true,
  ambient: 'member-night',
  vars: buildVars(
    {
      '--background': '#18211F',
      '--surface': '#26312D',
      '--glass-tint': 'rgba(229,213,178,.07)',
      '--border': '#46564F',
      '--text': '#F0EEE6',
      '--secondary': '#AAA89E',
      '--supporting': '#BAC6BD',
      '--active': '#A8D5EE',
      '--ambient': '#8A724B',
      '--gold': '#B99B67',
      '--cta': '#A8D5EE',
      '--on-cta': '#112B3A',
      '--tab-top': '#40564E',
      '--tab-bottom': '#2E403B',
      '--tab-edge': '#60796D',
      '--tab-ink': '#EEF4EF',
      '--member-surface': '#333127',
      '--member-edge': '#817252',
      '--member-ink': '#E3C894',
    },
    {
      '--color-primary': '#E3C894',
      '--color-primary-light': '#EEDDB8',
      '--color-secondary': '#AAA89E',
      '--color-accent': '#B99B67',
      '--color-bg': '#18211F',
      '--color-card-bg': '#26312D',
      '--color-text': '#F0EEE6',
      '--color-text-secondary': '#BAC6BD',
      '--color-text-inverse': '#112B3A',
      '--color-border': '#46564F',
      '--color-success': '#4CC38A',
      '--color-warning': '#F59E0B',
      '--color-danger': '#F87171',
      '--shadow-card': '0 2px 12px rgba(0, 0, 0, 0.24)',
      '--shadow-float': '0 8px 24px rgba(0, 0, 0, 0.38)',
    }
  ),
}

export const themes: ThemeToken[] = [
  glassDayTheme,
  glassNightTheme,
  memberDayTheme,
  memberNightTheme,
]

export const DEFAULT_THEME_ID: ThemeId = 'glass-day'

const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  business: 'glass-day',
  'minimal-tech': 'glass-day',
}

export function normalizeThemeId(id?: string | null): ThemeId | null {
  if (!id) return null
  if (themes.some((t) => t.id === id)) return id as ThemeId
  return LEGACY_THEME_MAP[id] || null
}

export function getThemeById(id?: string | null): ThemeToken {
  const normalized = normalizeThemeId(id)
  return themes.find((t) => t.id === normalized) || glassDayTheme
}

export function isDarkTheme(id?: string | null): boolean {
  return getThemeById(id).scheme === 'dark'
}
