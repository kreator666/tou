// 微信内置浏览器检测(架构 4.2 环境分流:微信内展示小程序引导条)
export function isWeChatUA(): boolean {
  return /MicroMessenger/i.test(navigator.userAgent)
}
