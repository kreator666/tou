// 小程序全局配置：页面注册 + tabBar（PRD 信息架构：名片/透卡工坊/订单/我的）
export default defineAppConfig({
  pages: [
    'pages/profile/index', // 名片（tab）
    'pages/workshop/index', // 透卡工坊（tab）
    'pages/orders/index', // 订单（tab）
    'pages/mine/index', // 我的（tab）
    'pages/login/index', // 登录
    'pages/profile-edit/index', // 编辑资料
    'pages/profile-share/index', // 分享名片
    'pages/dynamic-edit/index', // 动态展示区编辑（ADR-009）
    'pages/workshop-designer/index', // 透卡设计器
    'pages/order-confirm/index', // 确认订单
    'pages/order-detail/index', // 订单详情
    'pages/cards/index', // 我的卡片
    'pages/card-activate/index', // 卡片激活
    'pages/settings/index', // 设置
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#1B2A4A',
    navigationBarTitleText: '透 TOU',
    navigationBarTextStyle: 'white',
    backgroundColor: '#F5F6F8',
  },
  tabBar: {
    color: '#6B7280',
    selectedColor: '#1B2A4A',
    backgroundColor: '#FFFFFF',
    borderStyle: 'black',
    list: [
      // 占位：纯文字 tabBar，正式版替换为图标（iconPath/selectedIconPath）
      { pagePath: 'pages/profile/index', text: '名片' },
      { pagePath: 'pages/workshop/index', text: '透卡工坊' },
      { pagePath: 'pages/orders/index', text: '订单' },
      { pagePath: 'pages/mine/index', text: '我的' },
    ],
  },
})
