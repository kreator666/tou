// 登录页：验证码登录（mock 固定 123456）/ 密码登录 / 注册（手机号或邮箱，ADR-010）；
// 微信一键登录与绑定留 TODO（需真实小程序资质，openid 槽位已留）
import { View, Text, Input, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { sendSmsCode, loginBySms, register, loginByPassword } from '@/api/auth'
import { setToken } from '@/api/request'
import ThemeRoot from '@/components/ThemeRoot'
import './index.scss'

type LoginMode = 'sms' | 'password' | 'register'

const MODES: { key: LoginMode; label: string }[] = [
  { key: 'sms', label: '验证码登录' },
  { key: 'password', label: '密码登录' },
  { key: 'register', label: '注册' },
]

/** 账号格式：手机号或邮箱（与后端 AccountService 校验同规则） */
const ACCOUNT_RE = /^1\d{10}$|^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/

export default function LoginPage() {
  const [mode, setMode] = useState<LoginMode>('sms')

  // 支持 ?mode=sms|password|register 指定初始 tab（落地页注册 CTA 跳 ?mode=register）
  useDidShow(() => {
    let m = Taro.getCurrentInstance().router?.params?.mode
    if (!m && process.env.TARO_ENV === 'h5') {
      // H5 路由启动时会把入口 query 从 hash 里规范化掉：
      // 先尝试当前 hash，再兜底 index.html 里启动前暂存的原始 hash
      const pick = (h: string) =>
        new URLSearchParams(h.split('?')[1] || '').get('mode') || undefined
      m = pick(window.location.hash) || pick((window as any).__TOU_ENTRY_HASH__ || '')
    }
    if (m === 'password' || m === 'register') setMode(m)
  })
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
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

  // 手机号/邮箱 + 密码登录
  const handlePasswordLogin = async () => {
    if (!ACCOUNT_RE.test(account) || !password) {
      Taro.showToast({ title: '请输入账号和密码', icon: 'none' })
      return
    }
    setLoading(true)
    try {
      const { token } = await loginByPassword(account, password)
      setToken(token)
      Taro.showToast({ title: '登录成功', icon: 'success' })
      Taro.switchTab({ url: '/pages/profile/index' })
    } catch {
      // toast 已在 request 层处理
    } finally {
      setLoading(false)
    }
  }

  // 手机号/邮箱注册（注册即登录）
  const handleRegister = async () => {
    if (!ACCOUNT_RE.test(account)) {
      Taro.showToast({ title: '账号需为手机号或邮箱', icon: 'none' })
      return
    }
    if (password.length < 8) {
      Taro.showToast({ title: '密码至少 8 位', icon: 'none' })
      return
    }
    if (password !== confirmPassword) {
      Taro.showToast({ title: '两次输入的密码不一致', icon: 'none' })
      return
    }
    setLoading(true)
    try {
      const { token } = await register(account, password)
      setToken(token)
      Taro.showToast({ title: '注册成功', icon: 'success' })
      Taro.switchTab({ url: '/pages/profile/index' })
    } catch {
      // toast 已在 request 层处理
    } finally {
      setLoading(false)
    }
  }

  // TODO(微信一键登录)：需已认证小程序资质，接入 Taro.login 拿 code 换 openid 登录；
  // 绑定已有密码账号一并实现（wechat_openid 槽位已留）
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
          <View className='login__tabs'>
            {MODES.map((m) => (
              <View
                key={m.key}
                className={`login__tab ${mode === m.key ? 'login__tab--active' : ''}`}
                onClick={() => setMode(m.key)}
              >
                {m.label}
              </View>
            ))}
          </View>

          {mode === 'sms' && (
            <View>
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
            </View>
          )}

          {mode === 'password' && (
            <View>
              <View className='form-item'>
                <Text className='form-item__label'>账号</Text>
                <Input
                  className='form-item__input'
                  type='text'
                  placeholder='手机号或邮箱'
                  value={account}
                  onInput={(e) => setAccount(e.detail.value)}
                />
              </View>
              <View className='form-item'>
                <Text className='form-item__label'>密码</Text>
                <Input
                  className='form-item__input'
                  type='text'
                  password
                  placeholder='请输入密码'
                  value={password}
                  onInput={(e) => setPassword(e.detail.value)}
                />
              </View>
              <Button
                className={`btn btn--primary ${loading ? 'btn--disabled' : ''}`}
                disabled={loading}
                onClick={handlePasswordLogin}
              >
                {loading ? '登录中…' : '登录'}
              </Button>
            </View>
          )}

          {mode === 'register' && (
            <View>
              <View className='form-item'>
                <Text className='form-item__label'>账号</Text>
                <Input
                  className='form-item__input'
                  type='text'
                  placeholder='手机号或邮箱'
                  value={account}
                  onInput={(e) => setAccount(e.detail.value)}
                />
              </View>
              <View className='form-item'>
                <Text className='form-item__label'>密码</Text>
                <Input
                  className='form-item__input'
                  type='text'
                  password
                  placeholder='设置密码（8-64 位）'
                  value={password}
                  onInput={(e) => setPassword(e.detail.value)}
                />
              </View>
              <View className='form-item'>
                <Text className='form-item__label'>确认密码</Text>
                <Input
                  className='form-item__input'
                  type='text'
                  password
                  placeholder='再次输入密码'
                  value={confirmPassword}
                  onInput={(e) => setConfirmPassword(e.detail.value)}
                />
              </View>
              <Button
                className={`btn btn--primary ${loading ? 'btn--disabled' : ''}`}
                disabled={loading}
                onClick={handleRegister}
              >
                {loading ? '注册中…' : '注册'}
              </Button>
              <Text className='login__h5-tip'>注册即登录；微信绑定将在小程序上线后开放</Text>
            </View>
          )}

          {isWeapp && (
            <Button className='btn btn--ghost login__wechat' onClick={handleWechatLogin}>
              微信一键登录
            </Button>
          )}
        </View>
        {!isWeapp && mode !== 'register' && (
          <Text className='login__h5-tip'>微信一键登录请在微信小程序中使用</Text>
        )}
      </View>
    </ThemeRoot>
  )
}
