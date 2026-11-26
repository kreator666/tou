// 登录页：手机号 + 验证码（mock 固定 123456）；微信一键登录留 TODO（需真实小程序资质）
import { View, Text, Input, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useState } from 'react'
import { sendSmsCode, loginBySms } from '@/api/auth'
import { setToken } from '@/api/request'
import ThemeRoot from '@/components/ThemeRoot'
import './index.scss'

export default function LoginPage() {
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [loading, setLoading] = useState(false)

  // 发送验证码 + 60s 倒计时
  const handleSendCode = async () => {
    if (!/^1\d{10}$/.test(phone)) {
      Taro.showToast({ title: '请输入正确的手机号', icon: 'none' })
      return
    }
    try {
      await sendSmsCode(phone)
      Taro.showToast({ title: '验证码已发送', icon: 'success' })
      setCountdown(60)
      const timer = setInterval(() => {
        setCountdown((c) => {
          if (c <= 1) clearInterval(timer)
          return c - 1
        })
      }, 1000)
    } catch {
      // toast 已在 request 层处理
    }
  }

  const handleLogin = async () => {
    if (!/^1\d{10}$/.test(phone) || !code) {
      Taro.showToast({ title: '请输入手机号和验证码', icon: 'none' })
      return
    }
    setLoading(true)
    try {
      const { token } = await loginBySms(phone, code)
      setToken(token)
      Taro.showToast({ title: '登录成功', icon: 'success' })
      Taro.switchTab({ url: '/pages/profile/index' })
    } catch {
      // toast 已在 request 层处理
    } finally {
      setLoading(false)
    }
  }

  // TODO(微信一键登录)：需已认证小程序资质，接入 Taro.login 拿 code 换 openid 登录
  const handleWechatLogin = () => {
    Taro.showToast({ title: '微信一键登录待接入（需小程序资质）', icon: 'none' })
  }

  // 微信一键登录仅小程序端展示；H5 端隐藏（浏览器无微信授权环境）
  const isWeapp = process.env.TARO_ENV === 'weapp'

  return (
    <ThemeRoot>
      <View className='login'>
        <View className='login__brand'>
          <Text className='login__logo'>透</Text>
          <Text className='login__slogan'>电子名片 × NFC 透卡</Text>
        </View>

        <View className='card'>
          <View className='form-item'>
            <Text className='form-item__label'>手机号</Text>
            <Input
              className='form-item__input'
              type='number'
              maxlength={11}
              placeholder='请输入手机号'
              value={phone}
              onInput={(e) => setPhone(e.detail.value)}
            />
          </View>
          <View className='form-item'>
            <Text className='form-item__label'>验证码</Text>
            <View className='login__code-row'>
              <Input
                className='form-item__input login__code-input'
                type='number'
                maxlength={6}
                placeholder='验证码（mock 环境：123456）'
                value={code}
                onInput={(e) => setCode(e.detail.value)}
              />
              <Button
                className={`btn btn--ghost login__send-btn ${countdown > 0 ? 'btn--disabled' : ''}`}
                disabled={countdown > 0}
                onClick={handleSendCode}
              >
                {countdown > 0 ? `${countdown}s 后重发` : '获取验证码'}
              </Button>
            </View>
          </View>
          <Button
            className={`btn btn--primary ${loading ? 'btn--disabled' : ''}`}
            disabled={loading}
            onClick={handleLogin}
          >
            {loading ? '登录中…' : '登录'}
          </Button>
          {isWeapp && (
            <Button className='btn btn--ghost login__wechat' onClick={handleWechatLogin}>
              微信一键登录
            </Button>
          )}
        </View>
        {!isWeapp && (
          <Text className='login__h5-tip'>微信一键登录请在微信小程序中使用</Text>
        )}
      </View>
    </ThemeRoot>
  )
}
