import type { ThemeToken } from '../types'

// 内置兜底主题(架构 4.6:MVP 上线商务、极简科技两套)
// 后端 themeToken.vars 可在此基础上增量覆盖任意 CSS 变量
export const FALLBACK_THEMES: Record<string, Record<string, string>> = {
  // 商务:海军蓝 / 深灰 / 香槟金
  business: {
    '--tou-bg': '#f6f4ee',
    '--tou-surface': '#ffffff',
    '--tou-text': '#2b2f36',
    '--tou-text-secondary': '#71767f',
    '--tou-primary': '#17365f',
    '--tou-accent': '#c9a15c',
    '--tou-border': '#e6e1d4',
    '--tou-header-from': '#1d4173',
    '--tou-header-to': '#0f2544',
    '--tou-page-from': '#e9eef5',
    '--tou-page-to': '#f4eee1',
    '--tou-shadow': '0 16px 48px rgba(15, 37, 68, 0.14)',
  },
  // 极简科技:冰白 / 钛灰 / 青绿
  'minimal-tech': {
    '--tou-bg': '#f2f6f8',
    '--tou-surface': '#ffffff',
    '--tou-text': '#39434d',
    '--tou-text-secondary': '#7a8791',
    '--tou-primary': '#46545f',
    '--tou-accent': '#0bb5a3',
    '--tou-border': '#dfe7ec',
    '--tou-header-from': '#4b5a67',
    '--tou-header-to': '#2e3a44',
    '--tou-page-from': '#e6f2f0',
    '--tou-page-to': '#eceff3',
    '--tou-shadow': '0 16px 48px rgba(46, 58, 68, 0.14)',
  },
}

/** 主题 token JSON → CSS variables 注入 :root;缺省字段回落到内置兜底主题 */
export function applyTheme(token: ThemeToken | null): void {
  const base = (token?.name && FALLBACK_THEMES[token.name]) || FALLBACK_THEMES.business
  const vars = { ...base, ...(token?.vars ?? {}) }
  const root = document.documentElement
  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, v)
  }
}
