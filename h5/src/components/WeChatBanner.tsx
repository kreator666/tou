import { useState } from 'react'

// 微信环境引导条(架构 4.2):微信内提示打开小程序体验完整功能
// TODO: 拿到已认证小程序资质后,替换为 <wx-open-launch-weapp> 开放标签
// (需微信开放平台「开放标签」权限 + 真实小程序 appid/path,目前为占位实现)
export default function WeChatBanner() {
  const [closed, setClosed] = useState(false)
  if (closed) return null
  return (
    <div className="wechat-banner">
      <span className="wechat-banner-text">在微信中打开小程序,体验完整功能</span>
      <button className="wechat-banner-btn" onClick={() => setClosed(true)}>
        知道了
      </button>
    </div>
  )
}
