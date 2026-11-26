// 装饰叠加层数据(动态展示区最上层)
// ⚠️ 与 miniprogram 端(miniprogram/src/dynamic/decorations.ts)保持一致:
//    装饰图元、基准尺寸、定位规则任何一侧修改都必须同步另一侧。
// 图元为 24x24 viewBox 的 SVG 内部标记,颜色统一 currentColor,由调用方着色
// (template 模式取模板 accent,canvas/video 模式取主题主色)。
import type { DecorationSpec } from '../types'

export type { DecorationSpec }

export const DECORATION_BASE_SIZE = 28 // 基准尺寸 px,实际 = 基准 × scale

export const DECORATION_SHAPES: Record<string, string> = {
  // 四角星
  star: '<path fill="currentColor" d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/>',
  // 圆环
  ring: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.5"/>',
  // 三点
  dots: '<circle fill="currentColor" cx="5" cy="12" r="2.4"/><circle fill="currentColor" cx="12" cy="12" r="2.4"/><circle fill="currentColor" cx="19" cy="12" r="2.4"/>',
  // 闪光
  sparkle:
    '<path stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M12 3v18M3 12h18"/>' +
    '<path stroke="currentColor" stroke-width="1.4" stroke-linecap="round" d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  // 波浪线
  wave: '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M2 12c2.5-4 5-4 7.5 0s5 4 7.5 0 4-3 5-1.5"/>',
  // 闪电
  bolt: '<path fill="currentColor" d="M13 2L5 13.5h5L10 22l8-11.5h-5z"/>',
  // 心形
  heart: '<path fill="currentColor" d="M12 21C6 16 3 12.5 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 3.5-3 7-9 12z"/>',
  // 叶子
  leaf:
    '<path fill="currentColor" d="M20 4C10 4 4 10 4 20c10 0 16-6 16-16z"/>' +
    '<path fill="none" stroke="currentColor" stroke-width="1.6" d="M4 20C8 14 13 9 20 4"/>',
}

/** 按 id 取装饰图元;未知 id 返回 null(跳过不渲染) */
export function getDecorationShape(id: string): string | null {
  return DECORATION_SHAPES[id] ?? null
}
