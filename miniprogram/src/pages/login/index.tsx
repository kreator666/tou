// 登录页：微信小程序一键登录 / 密码登录 / 注册（手机号或邮箱，ADR-010）
import { View, Text, Input, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { register, loginByPassword } from '@/api/auth'
import { getPublicConfig } from '@/api/order'
import { setToken } from '@/api/request'
import ThemeRoot from '@/components/ThemeRoot'
import { IS_WECHAT_MINIPROGRAM, wechatLogin } from '@/utils/wechatAuth'
import './index.scss'

type LoginMode = 'password' | 'register'

const MODES: { key: LoginMode; label: string }[] = [
  { key: 'password', label: '密码登录' },
  { key: 'register', label: '注册' },
]

/** 账号格式：手机号或邮箱（与后端 AccountService 校验同规则） */
const ACCOUNT_RE = /^1\d{10}$|^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/

export default function LoginPage() {
  const [mode, setMode] = useState<LoginMode>('password')
  const [registerEnabled, setRegisterEnabled] = useState(true)

  // 支持 ?mode=password|register 指定初始 tab（落地页注册 CTA 跳 ?mode=register）
  useDidShow(() => {
    let m = Taro.getCurrentInstance().router?.params?.mode
    if (!m && process.env.TARO_ENV === 'h5') {
      // H5 路由启动时会把入口 query 从 hash 里规范化掉：
      // 先尝试当前 hash，再兜底 index.html 里启动前暂存的原始 hash
      const pick = (h: string) =>
        new URLSearchParams(h.split('?')[1] || '').get('mode') || undefined
      m = pick(window.location.hash) || pick((window as any).__TOU_ENTRY_HASH__ || '')
    }
    getPublicConfig()
      .then((cfg) => {
        const regOn = cfg.passwordRegisterEnabled !== false
        setRegisterEnabled(regOn)
        if (m === 'register' && regOn) setMode('register')
        else setMode('password')
      })
      .catch(() => {})
  })
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [wechatLoading, setWechatLoading] = useState(false)

  const goAfterLogin = () => {
    const raw = Taro.getCurrentInstance().router?.params?.redirect
    const target = raw ? decodeURIComponent(raw) : ''
    if (target.startsWith('/pages/')) {
      Taro.redirectTo({
        url: target,
        fail: () => Taro.switchTab({ url: '/pages/profile/index' }),
      })
    } else {
      Taro.switchTab({ url: '/pages/profile/index' })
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
      goAfterLogin()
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
      goAfterLogin()
    } catch {
      // toast 已在 request 层处理
    } finally {
      setLoading(false)
    }
  }

  // 微信一键登录：Taro.login 获取 code 换 JWT，成功后按 redirect 回跳
  const handleWechatLogin = async () => {
    if (wechatLoading) return
    setWechatLoading(true)
    try {
      const ok = await wechatLogin()
      if (!ok) return
      Taro.showToast({ title: '登录成功', icon: 'success' })
      goAfterLogin()
    } finally {
      setWechatLoading(false)
    }
  }

  const isWeapp = IS_WECHAT_MINIPROGRAM
  const visibleModes = MODES.filter((m) => m.key !== 'register' || registerEnabled)
  const showOtherModes = !isWeapp || registerEnabled

  return (
    <ThemeRoot>
      <View className='login'>
        <View className='login__brand'>
          <Text className='login__logo'>碰头</Text>
          <Text className='login__slogan'>信息资产 × 多名片 × 碰头收卡</Text>
        </View>

        <View className='card pt-glass'>
          {isWeapp && (
            <Button
              className={`btn login__wechat ${wechatLoading ? 'btn--disabled' : ''}`}
              disabled={wechatLoading}
              loading={wechatLoading}
              onClick={handleWechatLogin}
            >
              {wechatLoading ? '登录中…' : '微信一键登录'}
            </Button>
          )}
          {isWeapp && showOtherModes && (
            <View className='login__divider'>
              <View className='login__divider-line' />
              <Text className='login__divider-text'>其他登录方式</Text>
              <View className='login__divider-line' />
            </View>
          )}

          {showOtherModes && (
            <View className='login__tabs'>
              {visibleModes.map((m) => (
                <View
                  key={m.key}
                  className={`login__tab ${mode === m.key ? 'login__tab--active' : ''}`}
                  onClick={() => setMode(m.key)}
                >
                  {m.label}
                </View>
              ))}
            </View>
          )}

          {showOtherModes && mode === 'password' && (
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

          {showOtherModes && mode === 'register' && registerEnabled && (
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
        </View>
        {!isWeapp && mode !== 'register' && (
          <Text className='login__h5-tip'>微信一键登录与 NFC 收卡请在微信小程序中使用</Text>
        )}
      </View>
    </ThemeRoot>
  )
}
