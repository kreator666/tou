import { useState } from 'react'
import PixelPersonAnim from '../anim/PixelPersonAnim'

// 静态照片头像:名片头部小头像 / 省流模式下的动态区降级形态;
// 无头像或图片加载失败时回退为静态随机像素小人(同 seed)
interface StaticAvatarProps {
  url?: string
  name: string
  size?: number
  shape?: 'circle' | 'square' // square=圆角方形(名片头部,原型样式);circle=圆形
}

export default function StaticAvatar({ url, name, size = 160, shape = 'circle' }: StaticAvatarProps) {
  const [err, setErr] = useState(false)
  if (!url || err) {
    return <PixelPersonAnim seed={name} size={size} animate={false} tile={shape === 'square'} />
  }
  return (
    <img
      className="avatar-static"
      src={url}
      alt={name}
      width={size}
      height={size}
      style={{ borderRadius: shape === 'square' ? Math.round(size * 0.24) : '50%' }}
      onError={() => setErr(true)}
    />
  )
}
