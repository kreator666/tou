// 纯 TS 真实二维码编码器（ISO/IEC 18004 字节模式，支持 Version 1-10 与 L/M/Q/H 纠错）
// 输出模块矩阵供 Canvas 2D 绘制，供分享页与实体工坊二维码图层共用

export type QrErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H'

export interface QrCodeMatrix {
  version: number
  size: number
  modules: Uint8Array
  isDark: (row: number, col: number) => boolean
}

const ECL_FORMAT_BITS: Record<QrErrorCorrectionLevel, number> = { L: 1, M: 0, Q: 3, H: 2 }

const ECC_CODEWORDS_PER_BLOCK: Record<QrErrorCorrectionLevel, number[]> = {
  L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
  M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
  Q: [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24],
  H: [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28],
}

const NUM_ERROR_CORRECTION_BLOCKS: Record<QrErrorCorrectionLevel, number[]> = {
  L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4],
  M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
  Q: [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8],
  H: [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8],
}

function getBit(x: number, i: number): boolean {
  return ((x >>> i) & 1) !== 0
}

function getNumRawDataModules(ver: number): number {
  let result = (16 * ver + 128) * ver + 64
  if (ver >= 2) {
    const numAlign = Math.floor(ver / 7) + 2
    result -= (25 * numAlign - 10) * numAlign - 55
    if (ver >= 7) result -= 36
  }
  return result
}

function getNumDataCodewords(ver: number, ecl: QrErrorCorrectionLevel): number {
  return (
    Math.floor(getNumRawDataModules(ver) / 8) -
    ECC_CODEWORDS_PER_BLOCK[ecl][ver] * NUM_ERROR_CORRECTION_BLOCKS[ecl][ver]
  )
}

function getAlignmentPositions(ver: number): number[] {
  if (ver === 1) return []
  const numAlign = Math.floor(ver / 7) + 2
  const step = Math.ceil((ver * 4 + 4) / (numAlign * 2 - 2)) * 2
  const result = [6]
  for (let pos = ver * 4 + 10; result.length < numAlign; pos -= step) {
    result.splice(1, 0, pos)
  }
  return result
}

function utf8Bytes(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text)
  const out: number[] = []
  for (let i = 0; i < text.length; i++) {
    let cp = text.charCodeAt(i)
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < text.length) {
      const low = text.charCodeAt(++i)
      cp = 0x10000 + ((cp - 0xd800) << 10) + (low - 0xdc00)
    }
    if (cp < 0x80) out.push(cp)
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f))
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f))
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f))
  }
  return new Uint8Array(out)
}

class BitBuffer {
  bits: number[] = []

  appendBits(val: number, len: number) {
    for (let i = len - 1; i >= 0; i--) {
      this.bits.push((val >>> i) & 1)
    }
  }
}

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
for (let i = 0, x = 1; i < 255; i++) {
  GF_EXP[i] = x
  GF_LOG[x] = i
  x <<= 1
  if (x >= 0x100) x ^= 0x11d
}
for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function rsGenerator(degree: number): Uint8Array {
  const poly = new Uint8Array(degree)
  poly[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      poly[j] = gfMul(poly[j], root)
      if (j + 1 < degree) poly[j] ^= poly[j + 1]
    }
    root = gfMul(root, 2)
  }
  return poly
}

function rsEncode(data: Uint8Array, degree: number): Uint8Array {
  const gen = rsGenerator(degree)
  const rem = new Uint8Array(degree)
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0]
    rem.copyWithin(0, 1)
    rem[degree - 1] = 0
    for (let j = 0; j < degree; j++) rem[j] ^= gfMul(gen[j], factor)
  }
  return rem
}

function addEccAndInterleave(data: Uint8Array, ver: number, ecl: QrErrorCorrectionLevel): Uint8Array {
  const rawCodewords = Math.floor(getNumRawDataModules(ver) / 8)
  const eccPerBlock = ECC_CODEWORDS_PER_BLOCK[ecl][ver]
  const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecl][ver]
  const numShortBlocks = numBlocks - (rawCodewords % numBlocks)
  const shortBlockLen = Math.floor(rawCodewords / numBlocks)

  const blocks: Uint8Array[] = []
  let k = 0
  for (let i = 0; i < numBlocks; i++) {
    const datLen = shortBlockLen - eccPerBlock + (i < numShortBlocks ? 0 : 1)
    const dat = data.slice(k, k + datLen)
    k += datLen
    const ecc = rsEncode(dat, eccPerBlock)
    blocks.push(i < numShortBlocks ? concatBytes(dat, new Uint8Array(1), ecc) : concatBytes(dat, ecc))
  }

  const out = new Uint8Array(rawCodewords)
  let idx = 0
  for (let i = 0; i <= shortBlockLen; i++) {
    for (let b = 0; b < blocks.length; b++) {
      if (i === shortBlockLen - eccPerBlock && b < numShortBlocks) continue
      out[idx++] = blocks[b][i]
    }
  }
  return out
}

function concatBytes(a: Uint8Array, b: Uint8Array, c?: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length + (c?.length || 0))
  out.set(a, 0)
  out.set(b, a.length)
  if (c) out.set(c, a.length + b.length)
  return out
}

function buildCodewords(text: string, ver: number, ecl: QrErrorCorrectionLevel): Uint8Array {
  const dataBytes = utf8Bytes(text)
  const capacity = getNumDataCodewords(ver, ecl)
  const bb = new BitBuffer()
  bb.appendBits(0x4, 4)
  bb.appendBits(dataBytes.length, ver < 10 ? 8 : 16)
  for (const b of dataBytes) bb.appendBits(b, 8)

  const capacityBits = capacity * 8
  const terminator = Math.min(4, capacityBits - bb.bits.length)
  bb.appendBits(0, terminator)
  bb.appendBits(0, (8 - (bb.bits.length % 8)) % 8)

  const data = new Uint8Array(capacity)
  for (let i = 0; i < bb.bits.length; i++) {
    data[i >>> 3] |= bb.bits[i] << (7 - (i & 7))
  }
  let padByte = 0xec
  for (let i = Math.ceil(bb.bits.length / 8); i < capacity; i++) {
    data[i] = padByte
    padByte ^= 0xec ^ 0x11
  }
  return addEccAndInterleave(data, ver, ecl)
}

function applyMask(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0: return (x + y) % 2 === 0
    case 1: return y % 2 === 0
    case 2: return x % 3 === 0
    case 3: return (x + y) % 3 === 0
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0
    case 5: return ((x * y) % 2 + (x * y) % 3) === 0
    case 6: return (((x * y) % 2 + (x * y) % 3) % 2) === 0
    default: return (((x + y) % 2 + (x * y) % 3) % 2) === 0
  }
}

class QrBuilder {
  readonly size: number
  modules: Uint8Array
  isFunction: Uint8Array

  constructor(readonly version: number, readonly ecl: QrErrorCorrectionLevel) {
    this.size = version * 4 + 17
    this.modules = new Uint8Array(this.size * this.size)
    this.isFunction = new Uint8Array(this.size * this.size)
  }

  idx(r: number, c: number) {
    return r * this.size + c
  }

  setFunction(r: number, c: number, dark: boolean) {
    if (r < 0 || c < 0 || r >= this.size || c >= this.size) return
    this.modules[this.idx(r, c)] = dark ? 1 : 0
    this.isFunction[this.idx(r, c)] = 1
  }

  drawFinder(r: number, c: number) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy))
        this.setFunction(r + dy, c + dx, dist !== 2 && dist !== 4)
      }
    }
  }

  drawAlignment(r: number, c: number) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        this.setFunction(r + dy, c + dx, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
      }
    }
  }

  drawFunctionPatterns() {
    for (let i = 0; i < this.size; i++) {
      this.setFunction(6, i, i % 2 === 0)
      this.setFunction(i, 6, i % 2 === 0)
    }
    this.drawFinder(3, 3)
    this.drawFinder(3, this.size - 4)
    this.drawFinder(this.size - 4, 3)

    const aligns = getAlignmentPositions(this.version)
    for (let i = 0; i < aligns.length; i++) {
      for (let j = 0; j < aligns.length; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === aligns.length - 1) || (i === aligns.length - 1 && j === 0)) continue
        this.drawAlignment(aligns[i], aligns[j])
      }
    }
    this.drawFormatBits(0)
    this.drawVersionInfo()
  }

  drawFormatBits(mask: number) {
    const data = (ECL_FORMAT_BITS[this.ecl] << 3) | mask
    let rem = data
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
    const bits = ((data << 10) | rem) ^ 0x5412
    for (let i = 0; i <= 5; i++) this.setFunction(i, 8, getBit(bits, i))
    this.setFunction(7, 8, getBit(bits, 6))
    this.setFunction(8, 8, getBit(bits, 7))
    this.setFunction(8, 7, getBit(bits, 8))
    for (let i = 9; i < 15; i++) this.setFunction(8, 14 - i, getBit(bits, i))

    for (let i = 0; i < 8; i++) this.setFunction(8, this.size - 1 - i, getBit(bits, i))
    for (let i = 8; i < 15; i++) this.setFunction(this.size - 15 + i, 8, getBit(bits, i))
    this.setFunction(this.size - 8, 8, true)
  }

  drawVersionInfo() {
    if (this.version < 7) return
    let rem = this.version
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
    const bits = (this.version << 12) | rem
    for (let i = 0; i < 18; i++) {
      const bit = getBit(bits, i)
      const a = this.size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      this.setFunction(b, a, bit)
      this.setFunction(a, b, bit)
    }
  }

  drawCodewords(codewords: Uint8Array) {
    let bitIdx = 0
    for (let right = this.size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5
      for (let vert = 0; vert < this.size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j
          const upward = ((right + 1) & 2) === 0
          const y = upward ? this.size - 1 - vert : vert
          const k = this.idx(y, x)
          if (!this.isFunction[k] && bitIdx < codewords.length * 8) {
            this.modules[k] = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1
            bitIdx++
          }
        }
      }
    }
  }

  applyMask(mask: number) {
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const k = this.idx(y, x)
        if (!this.isFunction[k] && applyMask(mask, x, y)) {
          this.modules[k] ^= 1
        }
      }
    }
  }

  penaltyScore(): number {
    let score = 0
    const n = this.size
    for (let y = 0; y < n; y++) {
      let runColor = 0
      let runLen = 0
      for (let x = 0; x < n; x++) {
        const v = this.modules[this.idx(y, x)]
        if (v === runColor) {
          runLen++
          if (runLen === 5) score += 3
          else if (runLen > 5) score++
        } else {
          runColor = v
          runLen = 1
        }
      }
    }
    for (let x = 0; x < n; x++) {
      let runColor = 0
      let runLen = 0
      for (let y = 0; y < n; y++) {
        const v = this.modules[this.idx(y, x)]
        if (v === runColor) {
          runLen++
          if (runLen === 5) score += 3
          else if (runLen > 5) score++
        } else {
          runColor = v
          runLen = 1
        }
      }
    }
    for (let y = 0; y < n - 1; y++) {
      for (let x = 0; x < n - 1; x++) {
        const v = this.modules[this.idx(y, x)]
        if (v === this.modules[this.idx(y, x + 1)] && v === this.modules[this.idx(y + 1, x)] && v === this.modules[this.idx(y + 1, x + 1)]) {
          score += 3
        }
      }
    }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x <= n - 11; x++) {
        let bits = 0
        for (let i = 0; i < 11; i++) bits = (bits << 1) | this.modules[this.idx(y, x + i)]
        if (bits === 0x05d || bits === 0x5d0) score += 40
      }
    }
    for (let x = 0; x < n; x++) {
      for (let y = 0; y <= n - 11; y++) {
        let bits = 0
        for (let i = 0; i < 11; i++) bits = (bits << 1) | this.modules[this.idx(y + i, x)]
        if (bits === 0x05d || bits === 0x5d0) score += 40
      }
    }
    let dark = 0
    for (let i = 0; i < n * n; i++) dark += this.modules[i]
    score += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10
    return score
  }
}

/** 将文本编码为 QR 矩阵（UTF-8 字节模式，自动选择最小可用版本与最低罚分掩码） */
export function encodeQrCode(text: string, ecl: QrErrorCorrectionLevel = 'M'): QrCodeMatrix {
  const value = text || ' '
  const byteLen = utf8Bytes(value).length
  let version = 1
  let capacity = 0
  while (version <= 10) {
    capacity = getNumDataCodewords(version, ecl)
    const countBits = version < 10 ? 8 : 16
    if (4 + countBits + byteLen * 8 <= capacity * 8) break
    version++
  }
  if (version > 10) throw new Error('二维码内容过长，请缩短分享链接')

  const builder = new QrBuilder(version, ecl)
  builder.drawFunctionPatterns()
  const codewords = buildCodewords(value, version, ecl)
  builder.drawCodewords(codewords)

  let bestMask = 0
  let bestScore = Infinity
  for (let mask = 0; mask < 8; mask++) {
    builder.applyMask(mask)
    builder.drawFormatBits(mask)
    const score = builder.penaltyScore()
    if (score < bestScore) {
      bestScore = score
      bestMask = mask
    }
    builder.applyMask(mask)
  }
  builder.applyMask(bestMask)
  builder.drawFormatBits(bestMask)

  const { size, modules } = builder
  return {
    version,
    size,
    modules,
    isDark: (row: number, col: number) =>
      row >= 0 && col >= 0 && row < size && col < size && modules[row * size + col] === 1,
  }
}

export interface QrCodeDrawOptions {
  x: number
  y: number
  size: number
  content: string
  dark?: string
  light?: string
  quietZone?: number
  ecl?: QrErrorCorrectionLevel
}

/** 在 Canvas 2D 上下文绘制真实可扫码二维码（含标准 4 模块静区） */
export function drawQrCode(ctx: any, opts: QrCodeDrawOptions): QrCodeMatrix {
  const { x, y, size, content, dark = '#000000', light = '#FFFFFF', quietZone = 4, ecl = 'M' } = opts
  const qr = encodeQrCode(content, ecl)
  const total = qr.size + quietZone * 2
  const cell = size / total
  ctx.fillStyle = light
  ctx.fillRect(x, y, size, size)
  ctx.fillStyle = dark
  const ox = x + quietZone * cell
  const oy = y + quietZone * cell
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r * qr.size + c]) {
        ctx.fillRect(ox + c * cell, oy + r * cell, Math.ceil(cell * 100) / 100 + 0.01, Math.ceil(cell * 100) / 100 + 0.01)
      }
    }
  }
  return qr
}
