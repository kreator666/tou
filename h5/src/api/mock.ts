import type { CardData } from '../types'

// 本地 mock 数据(VITE_USE_MOCK=true 时启用)
// token 约定:/c/lost → 挂失受限页,/c/inactive → 停用受限页,
// /c/minimal → 极简科技主题 + 带头像(验证像素化动画路径),
// 其余任意 token → 商务主题、无头像(验证随机像素小人兜底)
export function getMockCardData(token: string): Promise<CardData> {
  const data: CardData = {
    cardStatus: 'ACTIVE',
    profile: {
      displayName: '陈墨',
      title: '产品设计师',
      company: '透科技 TOU Tech',
      bio: '专注人与物之间的连接。一张透卡,碰一碰就认识我。',
      // 默认无头像:动态展示区与头部小头像均渲染随机像素小人
      contacts: [
        { type: 'phone', value: '13800138000', visibility: 'public' },
        { type: 'wechat', value: 'tou-chenmo', visibility: 'click' },
        { type: 'email', value: 'chenmo@tou.example.com', visibility: 'click' },
        { type: 'address', value: '上海市徐汇区漕河泾开发区', visibility: 'public' },
      ],
    },
    themeToken: { name: 'business' },
    animConfig: { pixelSize: 64, paletteColors: 32, breathe: true, confetti: true },
  }
  if (token === 'lost') data.cardStatus = 'LOST'
  if (token === 'inactive') data.cardStatus = 'INACTIVE'
  if (token === 'minimal') {
    data.themeToken = { name: 'minimal-tech' }
    data.profile.avatar = '/mock-avatar.svg' // 带头像,验证特征提取路径
    // 模板模式:暗夜霓虹 + 2 个装饰
    data.dynamicConfig = {
      mode: 'template',
      template_id: 'neon-night',
      decorations: [
        { id: 'star', x: 0.85, y: 0.2, scale: 1 },
        { id: 'sparkle', x: 0.15, y: 0.75, scale: 0.8 },
      ],
    }
  }
  if (token === 'noanim') {
    data.animConfig = null // 验证 animConfig 为空时用默认参数
    // 视频模式:假 URL 验证降级(poster + 播放按钮 + 重试)
    data.dynamicConfig = {
      mode: 'video',
      video_url: '/uploads/mock-not-exist.mp4',
      poster_url: '/mock-avatar.svg',
    }
  }
  // 模拟网络延迟,便于观察加载态
  return new Promise((resolve) => setTimeout(() => resolve(data), 200))
}
