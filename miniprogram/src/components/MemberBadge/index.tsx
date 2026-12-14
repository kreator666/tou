import { Image, View } from '@tarojs/components'
import { CSSProperties, useMemo } from 'react'
import './index.scss'

const CROWN_PATHS = [
  'M24.0238 19.6674L20.0962 34.5899L28.7095 33.8497L32.4962 19.1337L24.0238 19.6674Z',
  'M29.5557 33.9716L38.0526 33.2152L41.8786 18.3736L33.4833 19.0491L29.5557 33.9716Z',
  'M5.45752 41.8875L9.27122 50.9804L16.1295 46.5976L38.3406 40.3499L50.9807 32.9191L38.7545 34.1308L19.5881 35.972L14.2802 36.9897L5.45752 41.8875Z',
  'M17.0612 22.0111L13.6664 28.9032L12.5335 22.0982L8.16749 20.1065L5.70586 29.3884L0 32.6193L4.79101 40.8102L13.6872 35.7655L15.6932 29.3884L20.7684 26.3828L22.4585 19.8216L17.0612 22.0111Z',
  'M13.8072 16.8582L17.7936 9.73351L18.3349 16.7699L22.7279 18.7753L25.4884 8.06647L11.0051 9.41254L8.4541 19.0291L13.8072 16.8582Z',
  'M24.5 18.5L28 6L33 9L39 2.5L43 7L51 0L47 13L42.3 17.4Z',
]

const ENCLOSURE_PATH =
  'M16 6H50Q52 6 54 8L58 12V50Q58 52 56 54L50 58H12Q10 58 8 56L6 52V16Q6 14 8 12L14 7Q15 6 16 6Z'

const SHEEN_PATH = 'M29 17L44 15L48 12L45 22'

const PIECE_MOTIONS = [
  { delay: 0, dx: -12, dy: 7 },
  { delay: 45, dx: 11, dy: 5 },
  { delay: 90, dx: 4, dy: 13 },
  { delay: 135, dx: -13, dy: 3 },
  { delay: 180, dx: -6, dy: -8 },
  { delay: 225, dx: 10, dy: -12 },
]

const uriCache = new Map<string, string>()

function svgUri(svg: string): string {
  const cached = uriCache.get(svg)
  if (cached) return cached
  const uri = toBase64(svg)
  uriCache.set(svg, uri)
  return uri
}

function toBase64(input: string): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const bytes: number[] = []
  const encoded = encodeURIComponent(input)
  for (let i = 0; i < encoded.length; i++) {
    if (encoded[i] === '%') {
      bytes.push(parseInt(encoded.slice(i + 1, i + 3), 16))
      i += 2
    } else {
      bytes.push(encoded.charCodeAt(i))
    }
  }
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0
    const triplet = (b0 << 16) | (b1 << 8) | b2
    out += chars[(triplet >> 18) & 63] + chars[(triplet >> 12) & 63]
    out += i + 1 < bytes.length ? chars[(triplet >> 6) & 63] : '='
    out += i + 2 < bytes.length ? chars[triplet & 63] : '='
  }
  return `data:image/svg+xml;base64,${out}`
}

function crownPieceUri(path: string, variant: 'platinum' | 'black-gold'): string {
  const gradient =
    variant === 'platinum'
      ? '<stop offset="0" stop-color="#7D694C"/><stop offset="1" stop-color="#58452D"/>'
      : '<stop offset="0" stop-color="#F5E5BE"/><stop offset="0.5" stop-color="#C9A96E"/><stop offset="1" stop-color="#A98B52"/>'
  return svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">${gradient}</linearGradient></defs><g transform="translate(13 13) scale(.75)"><path d="${path}" fill="url(#g)"/></g></svg>`
  )
}

function enclosureUri(variant: 'platinum' | 'black-gold'): string {
  const base =
    variant === 'platinum'
      ? '<stop offset="0" stop-color="#FBF8EF"/><stop offset="1" stop-color="#E8E1D2"/>'
      : '<stop offset="0" stop-color="#313027"/><stop offset="1" stop-color="#151817"/>'
  const stroke = variant === 'platinum' ? '#947C58' : '#C9A96E'
  return svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="b" x1="0%" y1="0%" x2="100%" y2="100%">${base}</linearGradient></defs><path d="${ENCLOSURE_PATH}" fill="url(#b)" stroke="${stroke}" stroke-width="1.7"/></svg>`
  )
}

function sheenUri(variant: 'platinum' | 'black-gold'): string {
  return svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="${SHEEN_PATH}" fill="none" stroke="${variant === 'platinum' ? '#FFF4D7' : '#F6E3B9'}" stroke-width="1.1" stroke-linecap="round"/></svg>`
  )
}

const GRAIN_URI = svgUri(
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><filter id="g" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".73" numOctaves="3" seed="12" stitchTiles="stitch"/><feColorMatrix type="matrix" values="0 0 0 0 .37 0 0 0 0 .26 0 0 0 0 .12 .72 0 0 0 0"/></filter><path filter="url(#g)" d="M0 0h96v96H0z"/></svg>'
)

export interface MemberBadgeProps {
  variant?: 'platinum' | 'black-gold'
  size?: number
  playKey?: number
  className?: string
}

/** B2 融合折冠：6 片独立 SVG 碎片拼合入场（约 1.3s）+ 扫光 + 白金细颗粒 */
export default function MemberBadge({
  variant = 'platinum',
  size = 156,
  playKey = 0,
  className = '',
}: MemberBadgeProps) {
  const pieces = useMemo(() => CROWN_PATHS.map((p) => crownPieceUri(p, variant)), [variant])
  const enclosure = useMemo(() => enclosureUri(variant), [variant])
  const sheen = useMemo(() => sheenUri(variant), [variant])
  const dimension = `${size}rpx`

  return (
    <View
      className={`b2-badge b2-badge--${variant} ${className}`}
      style={{ width: dimension, height: dimension }}
    >
      <View key={`${variant}-${playKey}`} className='b2-badge__stage b2-badge--play'>
        <Image className='b2-badge__layer b2-enclosure' src={enclosure} mode='aspectFit' />
        {variant === 'platinum' && (
          <View className='b2-grain' style={{ backgroundImage: `url("${GRAIN_URI}")` }} />
        )}
        {pieces.map((src, idx) => {
          const m = PIECE_MOTIONS[idx]
          const style: CSSProperties = {
            ['--delay' as string]: `${m.delay}ms`,
            ['--dx' as string]: `${m.dx}px`,
            ['--dy' as string]: `${m.dy}px`,
          }
          return (
            <Image
              key={idx}
              className='b2-badge__layer b2-piece'
              style={style}
              src={src}
              mode='aspectFit'
            />
          )
        })}
        <Image className='b2-badge__layer b2-sheen' src={sheen} mode='aspectFit' />
        <View className='b2-sweep' />
      </View>
    </View>
  )
}
