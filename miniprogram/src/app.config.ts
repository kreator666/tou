// 小程序全局配置：页面注册 + tabBar（V7 信息架构：名片/名片夹/名片工坊/我的）
export default defineAppConfig({
  pages: [
    'pages/profile/index', // 名片（tab）
    'pages/holder/index', // 名片夹（tab）
    'pages/workshop/index', // 名片工坊（tab）
    'pages/mine/index', // 我的（tab）
    'pages/orders/index', // 我的订单（普通页面）
    'pages/login/index', // 登录
    'pages/profile-edit/index', // 公共信息资产编辑（粘贴识别）
    'pages/profile-share/index', // 分享名片
    'pages/receive/index', // 小程序内收卡页（分享范围过滤 + 保存到名片夹 + 导出 vCard）
    'pages/card-editor/index', // V7 动态名片编辑器（母版/自由与网格排版）
    'pages/card-detail/index', // 名片详情
    'pages/dynamic-edit/index', // 旧动态展示区编辑入口（重定向到 card-editor）
    'pages/workshop-designer/index', // 名片设计器
    'pages/order-confirm/index', // 确认订单
    'pages/order-detail/index', // 订单详情
    'pages/cards/index', // 我的卡片
    'pages/card-activate/index', // 卡片激活
    'pages/membership/index', // 会员定稿 UI（白金/黑金、B2 折冠动效）
    'pages/settings/index', // 设置
  ],
  window: {
    backgroundTextStyle: 'dark',
    navigationBarBackgroundColor: '#F2F5F6',
    navigationBarTitleText: '碰头',
    navigationBarTextStyle: 'black',
    backgroundColor: '#F2F5F6',
  },
  tabBar: {
    custom: true,
    color: '#4D6570',
    selectedColor: '#24495D',
    backgroundColor: '#F2F5F6',
    borderStyle: 'white',
    list: [
      { pagePath: 'pages/profile/index', text: '名片' },
      { pagePath: 'pages/holder/index', text: '名片夹' },
      { pagePath: 'pages/workshop/index', text: '名片工坊' },
      { pagePath: 'pages/mine/index', text: '我的' },
    ],
  },
})
