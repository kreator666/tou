import { Text, View } from '@tarojs/components'
import type { Artwork } from '@/api/types'
import {
  artworkDisplayName,
  artworkInkColor,
  artworkPaperColor,
  defaultFontSize,
  isGridArtwork,
  PRINT_PALETTES,
} from '@/utils/printGrid'
import './index.scss'

interface ArtworkThumbProps {
  artwork?: Artwork | null
  portrait?: boolean
  className?: string
}

export default function ArtworkThumb({ artwork, portrait, className = '' }: ArtworkThumbProps) {
  const paper = artworkPaperColor(artwork)
  const ink = artworkInkColor(artwork)
  const isPortrait = portrait ?? (isGridArtwork(artwork) ? artwork.orientation === 'portrait' : false)
  const palette = isGridArtwork(artwork) ? PRINT_PALETTES[artwork.palette] || PRINT_PALETTES[0] : null
  const lines = isGridArtwork(artwork)
    ? artwork.front
        .filter((item) => !item.hidden && item.id !== 'qr' && item.id !== 'avatar' && item.id !== 'logo')
        .slice(0, 3)
    : []

  return (
    <View
      className={`artwork-thumb ${isPortrait ? 'artwork-thumb--portrait' : ''} ${className}`}
      style={{ background: paper, color: ink, borderColor: palette ? `${palette.accent}88` : 'rgba(0,0,0,0.08)' }}
    >
      {palette && artwork && isGridArtwork(artwork) && artwork.show_nfc_sticker && (
        <View className='artwork-thumb__nfc' style={{ background: palette.accent }} />
      )}
      <View className='artwork-thumb__body'>
        {lines.length > 0 ? (
          lines.map((item, idx) => (
            <Text
              key={item.id}
              className={`artwork-thumb__line ${idx === 0 || item.id === 'name' ? 'artwork-thumb__line--name' : ''}`}
              style={{ fontSize: Math.max(7, Math.round((item.size || defaultFontSize(item.id)) * 0.55)) }}
            >
              {item.text || (item.id === 'name' ? '碰头用户' : '···')}
            </Text>
          ))
        ) : (
          <Text className='artwork-thumb__line artwork-thumb__line--name'>
            {artworkDisplayName(artwork)}
          </Text>
        )}
      </View>
    </View>
  )
}
