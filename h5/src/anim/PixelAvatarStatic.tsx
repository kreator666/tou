import { useEffect, useRef, useState } from 'react'
import { getPixelAvatar } from './pixelate'
import StaticAvatar from '../components/StaticAvatar'

// 头部静态像素头像:复用 pixelate 的像素画离屏缓存一次性绘制(圆角方形);
// 像素化失败(头像跨域/加载错误)降级为照片直显
// ⚠️ ADR-007 备选方案,当前未使用:头部头像已改为照片直显
//    (StaticAvatar,失败回退静态随机像素小人)。文件保留备查。
interface PixelAvatarStaticProps {
  url: string
  name: string
  size?: number
}

export default function PixelAvatarStatic({ url, name, size = 72 }: PixelAvatarStaticProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    getPixelAvatar(url).then((sprite) => {
      if (!alive) return
      if (!sprite) {
        setFailed(true)
        return
      }
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(size * dpr)
      canvas.height = Math.round(size * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.imageSmoothingEnabled = false // 关闭平滑保持像素风
      ctx.clearRect(0, 0, size, size)
      ctx.drawImage(sprite, 0, 0, size, size)
    })
    return () => {
      alive = false
    }
  }, [url, size])

  if (failed) return <StaticAvatar url={url} name={name} size={size} shape="square" />
  return (
    <canvas
      ref={canvasRef}
      className="pixel-avatar-static"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.24) }}
    />
  )
}
