import type { CardData, WeappSchemeData } from '../types'
import { V7_THEME_LIST } from '../dynamic/v7'

// 本地 mock 数据(VITE_USE_MOCK=true 时启用)
// token 约定:/c/lost → 挂失受限页,/c/inactive → 停用受限页,
// /c/grid → 横版 85:54 + 网格模式 + 远山主题,
// /c/scheme → 模拟返回真实微信 URL Scheme(预览「正在打开微信」兜底抽屉),
// /c/<themeKey>(如 /c/spectrum、/c/plasma) → 预览对应 V7 动态主题,
// 其余任意 token → 竖版 4:5 流体渐变 + 自由版式 V7 名片(保存时走 mock 引导抽屉)
export function getMockCardData(token: string): Promise<CardData> {
  const data: CardData = {
    cardStatus: 'ACTIVE',
    profile: {
      displayName: '林澈',
      title: '产品设计师',
      company: '碰头科技',
      bio: '专注信息资产与多名片设计，让每一次碰头都有记忆点。',
      contacts: [
        { type: 'phone', value: '13800138000', visibility: 'public' },
        { type: 'wechat', value: 'pengtou-linche', visibility: 'click' },
        { type: 'email', value: 'linche@pengtou.example.com', visibility: 'click' },
        { type: 'address', value: '上海市徐汇区漕河泾开发区', visibility: 'public' },
      ],
    },
    themeToken: { name: 'glass-day' },
    animConfig: null,
    orientation: 'portrait',
    layoutMode: 'free',
    layoutPreset: 'editorial',
    themeKey: 'flow',
    surfaceConfig: { style: 'frosted', strength: 32 },
    layoutItems: [
      { id: 'role', field: 'role', x: 8, y: 20, w: 72, h: 8, size: 13 },
      { id: 'name', field: 'name', x: 8, y: 31, w: 72, h: 12, size: 32 },
      { id: 'org', field: 'org', x: 8, y: 46, w: 72, h: 8, size: 14 },
      { id: 'phone', field: 'phone', x: 8, y: 68, w: 80, h: 7, size: 12 },
      { id: 'wechat', field: 'wechat', x: 8, y: 76, w: 80, h: 7, size: 12 },
    ],
    avatarConfig: { visible: true, position: 'tr' },
    showPrefixes: true,
    backArt: {
      type: 'portfolio',
      mediaUrl: '/mock-avatar.svg',
      title: '近期作品 · 城市信息导视系统',
    },
    ownerUserToken: 'MockUserToken9Ab3Cd4Ef',
    shareFields: ['name', 'role', 'org', 'phone', 'wechat', 'email'],
  }

  if (token === 'lost') data.cardStatus = 'LOST'
  if (token === 'inactive') data.cardStatus = 'INACTIVE'

  if (token === 'minimal') {
    data.profile.avatar = '/mock-avatar.svg'
    data.layoutPreset = 'centered'
    data.layoutItems = null
    data.backArt = null
  }

  if (token === 'grid') {
    data.orientation = 'landscape'
    data.layoutMode = 'grid'
    data.themeKey = 'mountain'
    data.layoutPreset = 'modular'
    data.showPrefixes = false
    data.layoutItems = [
      { id: 'org', field: 'org', x: 4, y: 8, size: 12, cells: [0], grid_w: 2, grid_h: 1 },
      { id: 'name', field: 'name', x: 4, y: 25, size: 30, cells: [8], grid_w: 2, grid_h: 1 },
      { id: 'role', field: 'role', x: 4, y: 42, size: 14, cells: [12], grid_w: 2, grid_h: 1 },
      { id: 'email', field: 'email', x: 4, y: 76, size: 11, cells: [16], grid_w: 3, grid_h: 1 },
    ]
  }

  const themeHit = V7_THEME_LIST.find((t) => t.key === token)
  if (themeHit) {
    data.themeKey = themeHit.key
    data.layoutItems = null
    data.backArt = null
  }

  // 模拟网络延迟,便于观察加载态
  return new Promise((resolve) => setTimeout(() => resolve(data), 200))
}

export function mockFetchWeappScheme(token: string): Promise<WeappSchemeData> {
  const data: WeappSchemeData =
    token === 'scheme'
      ? {
          mock: false,
          scheme: 'weixin://dl/business/?t=mock-scheme',
          path: '/pages/receive/index',
          query: `token=${encodeURIComponent(token)}`,
          env_version: 'develop',
        }
      : {
          mock: true,
          scheme: '',
          path: '/pages/receive/index',
          query: `token=${encodeURIComponent(token)}`,
          env_version: 'develop',
        }
  return new Promise((resolve) => setTimeout(() => resolve(data), 300))
}
