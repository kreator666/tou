// 动态展示区装饰库（ADR-009，SVG 实现）
// ⚠️ 与 h5 端（h5/src/dynamic/decorations.ts）保持逐行一致：
//    装饰 id/路径/默认色规则任何一侧修改都必须同步另一侧。
// 颜色由调用方注入（当前模板 accent 或主题主色）。

export interface DecorationSpec {
  id: string
  name: string
  /** SVG 内容（viewBox 0 0 24 24），`currentColor` 由外层注入颜色 */
  svg: string
}

/** viewBox 统一 24x24；stroke 类装饰 fill=none */
export const DECORATIONS: DecorationSpec[] = [
  {
    id: 'star', name: '四角星',
    svg: '<path d="M12 2 L14.5 9.5 L22 12 L14.5 14.5 L12 22 L9.5 14.5 L2 12 L9.5 9.5 Z" fill="currentColor"/>',
  },
  {
    id: 'ring', name: '圆环',
    svg: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="3"/>',
  },
  {
    id: 'dots', name: '三点',
    svg: '<circle cx="5" cy="12" r="2.5" fill="currentColor"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><circle cx="19" cy="12" r="2.5" fill="currentColor"/>',
  },
  {
    id: 'sparkle', name: '闪光',
    svg: '<path d="M10 3 L11.6 8.4 L17 10 L11.6 11.6 L10 17 L8.4 11.6 L3 10 L8.4 8.4 Z" fill="currentColor"/><path d="M18 13 L18.9 15.6 L21.5 16.5 L18.9 17.4 L18 20 L17.1 17.4 L14.5 16.5 L17.1 15.6 Z" fill="currentColor"/>',
  },
  {
    id: 'wave', name: '波浪线',
    svg: '<path d="M2 12 Q7 5 12 12 T22 12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>',
  },
  {
    id: 'bolt', name: '闪电',
    svg: '<path d="M13 2 L5 14 H11 L10 22 L19 9 H12.5 Z" fill="currentColor"/>',
  },
  {
    id: 'heart', name: '心形',
    svg: '<path d="M12 21 C7 16.5 3 13 3 9 C3 6 5.5 4 8 4 C9.8 4 11.2 5 12 6.2 C12.8 5 14.2 4 16 4 C18.5 4 21 6 21 9 C21 13 17 16.5 12 21 Z" fill="currentColor"/>',
  },
  {
    id: 'leaf', name: '叶子',
    svg: '<path d="M20 4 C10 4 4 10 4 20 C14 20 20 14 20 4 Z" fill="currentColor"/><path d="M6 18 Q10 10 18 6" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.2"/>',
  },
]

export function getDecoration(id: string): DecorationSpec | undefined {
  return DECORATIONS.find((d) => d.id === id)
}

/**
 * 装饰 SVG → data URI（作 background-image 使用，双端通用）。
 * color 注入 currentColor（stroke/fill 均引用 currentColor）。
 */
export function decorationDataUri(id: string, color: string): string {
  const spec = getDecoration(id)
  if (!spec) return ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" style="color:${color}">${spec.svg}</svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}
