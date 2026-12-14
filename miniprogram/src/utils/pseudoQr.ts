import { drawQrCode, QrCodeDrawOptions, QrErrorCorrectionLevel } from './qrCode'

export interface QrDrawOptions {
  x: number
  y: number
  size: number
  content: string
  dark?: string
  light?: string
  quietZone?: number
  ecl?: QrErrorCorrectionLevel
}

/** 真实可扫码二维码绘制（保留原函数签名，供分享页与实体工坊图层复用） */
export function drawPseudoQr(ctx: any, opts: QrDrawOptions) {
  const options: QrCodeDrawOptions = opts
  drawQrCode(ctx, options)
}
