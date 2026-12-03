// 卡面背景统一分发（ADR-011）：
// - bgArt = 'gen:<动态模板id>' → genart 静态帧（与名片动态区同源同款）
// - 其余 → bgArt.ts 生成纹理（纯色/流光/斜纹…）
// 工坊列表预览、设计器画布、背景选择条共用本入口，保证三处渲染一致。
import { drawBgArt } from '@/utils/bgArt'
import { drawGenartFrame } from '@/utils/genartFrame'

/** 动态同款背景 id 前缀（DesignSide.bgArt 取值 'gen:flow-ink' 等） */
export const GEN_PREFIX = 'gen:'

export function isGenBg(bgArt?: string | null): boolean {
  return !!bgArt && bgArt.startsWith(GEN_PREFIX)
}

/** 从 bgArt 值取动态模板 id（非 gen 背景返回空串） */
export function genBgTemplateId(bgArt?: string | null): string {
  return isGenBg(bgArt) ? (bgArt as string).slice(GEN_PREFIX.length) : ''
}

/**
 * 绘制卡面背景。
 * @param seed 数值种子（bgArt 纹理复现用）
 * @param seedText 字符串种子（gen 背景用；传 displayName 时与名片动态区背景一致）
 */
export function drawCardBg(
  ctx: any,
  w: number,
  h: number,
  bgArt: string | undefined,
  bgColor: string,
  seed?: number,
  seedText?: string,
) {
  if (isGenBg(bgArt)) {
    drawGenartFrame(ctx, w, h, genBgTemplateId(bgArt), seedText || String(seed ?? 42))
    return
  }
  drawBgArt(ctx, w, h, bgArt || 'none', bgColor, seed)
}
