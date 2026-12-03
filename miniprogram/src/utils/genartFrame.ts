// 动态模板静态帧（ADR-011）：把名片动态区的生成艺术背景定格为一帧，
// 供透卡工坊模板预览 / 设计器卡面背景使用。
// 预热约定与 TemplateStage staticFrame 完全一致（30 帧 × 1/30s 后绘制一次），
// 同一 seed 下卡面静态帧 == 动态区省流静态帧，保证"所见即所得"。
import { getTemplate } from '@/dynamic/templates'
import { createArt } from '@/dynamic/genart/engine'

/**
 * 绘制动态模板的静态帧。
 * @param dynamicTemplateId 动态模板 id（flow-ink / aurora-wave / star-web / lava-neon，旧 id 自动映射）
 * @param seed 生成种子：模板级预览传稳定标识（如 tpl-9）；个人卡面传 displayName，
 *             与名片动态区 seed 一致时卡面即动态区背景的定格
 */
export function drawGenartFrame(
  ctx: any,
  w: number,
  h: number,
  dynamicTemplateId: string,
  seed: string,
) {
  const tpl = getTemplate(dynamicTemplateId)
  const art = createArt(tpl.art, seed || 'TOU', tpl.palette, w, h)
  for (let i = 0; i < 30; i++) art.step(1 / 30)
  art.draw(ctx)
}

/** 动态模板的卡面基色（palette[0]，供文字反色/底色字段使用） */
export function genartBaseColor(dynamicTemplateId: string): string {
  return getTemplate(dynamicTemplateId).palette[0]
}
