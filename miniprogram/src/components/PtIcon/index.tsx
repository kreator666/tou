import { Image } from '@tarojs/components'
import { CSSProperties, useMemo } from 'react'
import { useTheme } from '@/themes'
import { ICON_SVGS, IconName } from './svg-data'
import './index.scss'

export type { IconName } from './svg-data'

interface PtIconProps {
  name: IconName
  /** 尺寸，数字按 rpx 处理（默认 40rpx），也支持 '20px' 等字符串 */
  size?: number | string
  /** 线条/填充色（替换 SVG 中的 currentColor），支持色值或 var(--主题变量)，缺省跟随主题 --supporting */
  color?: string
  className?: string
  style?: CSSProperties
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const dataUriCache = new Map<string, string>()

function svgToDataUri(svg: string): string {
  const encoded = encodeURIComponent(svg)
  let binary = ''
  for (let i = 0; i < encoded.length; i++) {
    const ch = encoded[i]
    if (ch === '%') {
      binary += String.fromCharCode(parseInt(encoded.slice(i + 1, i + 3), 16))
      i += 2
    } else {
      binary += ch
    }
  }
  let base64 = ''
  for (let i = 0; i < binary.length; i += 3) {
    const b0 = binary.charCodeAt(i)
    const b1 = i + 1 < binary.length ? binary.charCodeAt(i + 1) : 0
    const b2 = i + 2 < binary.length ? binary.charCodeAt(i + 2) : 0
    const triplet = (b0 << 16) | (b1 << 8) | b2
    base64 += BASE64_CHARS[(triplet >> 18) & 63] + BASE64_CHARS[(triplet >> 12) & 63]
    base64 += i + 1 < binary.length ? BASE64_CHARS[(triplet >> 6) & 63] : '='
    base64 += i + 2 < binary.length ? BASE64_CHARS[triplet & 63] : '='
  }
  return `data:image/svg+xml;base64,${base64}`
}

export function getIconDataUri(name: IconName, color = '#4D6570'): string {
  const key = `${name}|${color}`
  const cached = dataUriCache.get(key)
  if (cached) return cached
  const raw = ICON_SVGS[name] || ICON_SVGS['more']
  const uri = svgToDataUri(raw.replace(/currentColor/g, color))
  dataUriCache.set(key, uri)
  return uri
}

/** <img> 中的 SVG 无法访问宿主 CSS 变量，需将 var(--token) 预先解析为主题实色 */
function resolveIconColor(color: string | undefined, vars: Record<string, string>): string {
  const fallback = vars['--supporting'] || '#4D6570'
  if (!color) return fallback
  const match = color.trim().match(/^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)$/)
  if (!match) return color
  const [, token, cssFallback] = match
  if (vars[token]) return vars[token]
  if (process.env.TARO_ENV === 'h5' && typeof window !== 'undefined') {
    const computed = window.getComputedStyle(document.documentElement).getPropertyValue(token).trim()
    if (computed) return computed
  }
  return cssFallback?.trim() || fallback
}

/** V1.9 SVG 图标：通过 <Image> + base64 data-uri 渲染，兼容 weapp 与 H5 */
export default function PtIcon({
  name,
  size = 40,
  color,
  className = '',
  style,
}: PtIconProps) {
  const { theme } = useTheme()
  const resolvedColor = useMemo(
    () => resolveIconColor(color, theme.vars),
    [color, theme]
  )
  const src = useMemo(() => getIconDataUri(name, resolvedColor), [name, resolvedColor])
  // H5 浏览器不识别内联 rpx 字符串（会让 taro-image-core 回退到 320×240 默认占位），
  // 按 Taro H5 的 SCSS 编译口径（designWidth 750 -> 1rem = 40rpx）换算为 rem。
  const dimension =
    typeof size === 'number'
      ? process.env.TARO_ENV === 'h5'
        ? `${size / 40}rem`
        : `${size}rpx`
      : size

  return (
    <Image
      className={`pt-icon ${className}`}
      src={src}
      mode='aspectFit'
      disableDefaultSize
      style={{ width: dimension, height: dimension, ...style }}
    />
  )
}
