import { Canvas, View } from '@tarojs/components'
import { useCallback, useEffect, useId } from 'react'
import { initCanvas2d } from '@/utils/canvas'
import { drawQrCode, QrErrorCorrectionLevel } from '@/utils/qrCode'
import './index.scss'

export interface QrCodeCanvasProps {
  value: string
  caption?: string
  subCaption?: string
  ecl?: QrErrorCorrectionLevel
  className?: string
}

export default function QrCodeCanvas({
  value,
  caption,
  subCaption,
  ecl = 'M',
  className = '',
}: QrCodeCanvasProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '')
  const canvasId = `qr-canvas-${reactId}`

  const render = useCallback(() => {
    if (!value) return
    initCanvas2d(canvasId, ({ ctx, width, height }) => {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, width, height)
      const hasCaption = Boolean(caption || subCaption)
      const footer = hasCaption ? (subCaption ? 48 : 30) : 0
      const qrSize = Math.min(width, height - footer) - 8
      drawQrCode(ctx, {
        x: (width - qrSize) / 2,
        y: 4,
        size: qrSize,
        content: value,
        quietZone: 4,
        ecl,
      })
      if (caption) {
        ctx.fillStyle = '#1F2329'
        ctx.font = '600 13px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(caption, width / 2, height - (subCaption ? 24 : 10))
      }
      if (subCaption) {
        ctx.fillStyle = '#6B7280'
        ctx.font = '10px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(subCaption, width / 2, height - 8)
      }
    })
  }, [canvasId, value, caption, subCaption, ecl])

  useEffect(() => {
    const timer = setTimeout(render, 60)
    return () => clearTimeout(timer)
  }, [render])

  return (
    <View className={`qr-code-canvas ${className}`}>
      <Canvas type='2d' id={canvasId} className='qr-code-canvas__canvas' />
    </View>
  )
}
