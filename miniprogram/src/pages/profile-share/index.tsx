// 分享名片页：短链文案 + 复制 + canvas 绘制二维码占位
// ADR-008：短链 token 用名片级 public_token（创建即有），编辑保存后立即可分享，
// 不再依赖已激活的实体卡
import { View, Text, Button, Canvas } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getMyProfile } from '@/api/profile'
import { Profile } from '@/api/types'
import { SHORT_LINK_BASE } from '@/config'
import ThemeRoot from '@/components/ThemeRoot'
import { requireAuth } from '@/utils/auth'
import { initCanvas2d } from '@/utils/canvas'
import { drawPseudoQr } from '@/utils/pseudoQr'
import './index.scss'

export default function ProfileSharePage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [shareUrl, setShareUrl] = useState('')

  useDidShow(async () => {
    if (!requireAuth()) return
    const p = await getMyProfile()
    if (!p) {
      Taro.showToast({ title: '请先创建名片', icon: 'none' })
      setTimeout(() => Taro.navigateBack(), 600)
      return
    }
    setProfile(p)
    // 名片级 public_token 生成短链（名片 token 永远按 ACTIVE 返回）
    const url = `${SHORT_LINK_BASE}/${p.public_token}`
    setShareUrl(url)
    drawQr(url, p.display_name)
  })

  /** canvas 绘制分享卡（伪二维码占位，正式版换真实 qrcode 库；初始化走平台抽象层） */
  const drawQr = (url: string, name: string) => {
    initCanvas2d('share-qr-canvas', ({ ctx, width, height }) => {
      // 白底 + 伪二维码 + 名称
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, width, height)
      const qrSize = Math.min(width, height) * 0.72
      drawPseudoQr(ctx, {
        x: (width - qrSize) / 2,
        y: 12,
        size: qrSize,
        content: url,
      })
      ctx.fillStyle = '#1F2329'
      ctx.font = '13px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(`${name} 的透 TOU 名片`, width / 2, height - 30)
      ctx.fillStyle = '#6B7280'
      ctx.font = '10px sans-serif'
      ctx.fillText('扫码或碰一碰查看名片', width / 2, height - 12)
    })
  }

  const handleCopy = () => {
    Taro.setClipboardData({
      data: `这是我的透 TOU 电子名片：${shareUrl}`,
    })
  }

  return (
    <ThemeRoot>
      <View className='share-page'>
        <View className='card share-page__qr-card'>
          <Canvas type='2d' id='share-qr-canvas' className='share-page__canvas' />
        </View>

        <View className='card'>
          <Text className='form-item__label'>名片短链</Text>
          <View className='share-page__link-box'>
            <Text className='share-page__link'>{shareUrl}</Text>
          </View>
          <Button className='btn btn--primary' onClick={handleCopy}>
            复制分享文案
          </Button>
          <Text className='text-secondary share-page__tip'>
            二维码为 canvas 占位图，正式版将生成真实可扫码；电子名片即时可分享，NFC 透卡写入的亦是名片短链
          </Text>
        </View>
      </View>
    </ThemeRoot>
  )
}
