// 伪二维码占位绘制（自绘，非真实可扫码）
// 正式版接入轻量 qrcode 生成库（如 uqrcode）替换本模块，绘制真实可扫码
// 结构模拟真实二维码：三个定位角 + 按内容 hash 伪随机填充数据区

/** 由字符串生成确定性伪随机序列（FNV-1a + LCG） */
function seededRandom(seedStr: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  let state = h >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

export interface QrDrawOptions {
  x: number
  y: number
  size: number // 边长 px
  content: string // 用于生成确定性图案（如短链）
  dark?: string
  light?: string
}

/** 在 canvas 2d 上下文上绘制伪二维码占位图 */
export function drawPseudoQr(ctx: any, opts: QrDrawOptions) {
  const { x, y, size, content, dark = '#000000', light = '#FFFFFF' } = opts
  const modules = 25 // 25x25 模块
  const cell = size / modules
  const rand = seededRandom(content || 'tou')

  ctx.fillStyle = light
  ctx.fillRect(x, y, size, size)

  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= modules - 7) || (r >= modules - 7 && c < 7)

  ctx.fillStyle = dark
  for (let r = 0; r < modules; r++) {
    for (let c = 0; c < modules; c++) {
      if (isFinder(r, c)) continue
      if (rand() > 0.52) {
        ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell))
      }
    }
  }

  // 三个定位角（回字形）
  const drawFinder = (fx: number, fy: number) => {
    ctx.fillStyle = dark
    ctx.fillRect(fx, fy, cell * 7, cell * 7)
    ctx.fillStyle = light
    ctx.fillRect(fx + cell, fy + cell, cell * 5, cell * 5)
    ctx.fillStyle = dark
    ctx.fillRect(fx + cell * 2, fy + cell * 2, cell * 3, cell * 3)
  }
  drawFinder(x, y)
  drawFinder(x + size - cell * 7, y)
  drawFinder(x, y + size - cell * 7)
}
