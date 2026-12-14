import { useEffect, useState } from 'react'
import type { CardData } from './types'
import { fetchCardData } from './api/client'
import { applyTheme } from './theme/themes'
import CardPage from './components/CardPage'
import RestrictedPage from './components/RestrictedPage'

// 路由:/u/:token(用户唯一主页)、/c/:token(NFC 短链落地页)与 /p/:token(预览)均渲染名片页;
// 未引入路由库,首屏体积优先
// 部署在子路径时(如 /tou/,vite --base),pathname 带前缀,故不锚定开头
function parseToken(pathname: string): string | null {
  const m = pathname.match(/\/(?:u|c|p)\/([A-Za-z0-9_-]+)\/?$/)
  return m ? m[1] : null
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: CardData }

function CardLoader({ token }: { token: string }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    let alive = true
    setState({ status: 'loading' })
    fetchCardData(token)
      .then((data) => {
        if (alive) setState({ status: 'ready', data })
      })
      .catch((e: Error) => {
        if (alive) setState({ status: 'error', message: e.message })
      })
    return () => {
      alive = false
    }
  }, [token])

  if (state.status === 'loading') {
    return (
      <div className="page center-page">
        <p className="loading">名片加载中…</p>
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <div className="page center-page">
        <p className="error-text">名片加载失败:{state.message}</p>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>
          重新加载
        </button>
      </div>
    )
  }
  const { data } = state
  // LOST/INACTIVE → 受限提示页(架构 4.2)
  if (data.cardStatus !== 'ACTIVE') return <RestrictedPage status={data.cardStatus} />
  return <CardPage token={token} data={data} />
}

// 根路径品牌引导页:无 token 时展示品牌视觉 + 产品说明 + 演示名片入口
function BrandHome() {
  const [token, setToken] = useState('')

  // 引导页固定使用 business 主题
  useEffect(() => {
    applyTheme({ name: 'business' })
  }, [])

  const go = () => {
    const t = token.trim()
    // BASE_URL 由 vite --base 注入(默认 /,子路径部署时为 /tou/ 等)
    if (t) window.location.assign(`${import.meta.env.BASE_URL}c/${encodeURIComponent(t)}`)
  }

  return (
    <div className="home">
      <div className="home-hero">
        <div className="home-logo">碰头</div>
        <p className="home-tagline">碰一下,不只是交换联系方式,而是认识一个人</p>
      </div>
      <div className="home-body">
        <p className="home-desc">
          碰头动态电子名片:碰一碰 NFC 透卡,或扫描卡面二维码,即可打开对方的动态名片。
        </p>
        <div className="home-demo">
          <input
            className="home-input"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') go()
            }}
            placeholder="输入名片 token"
            aria-label="名片 token"
          />
          <button className="btn btn-primary" onClick={go}>
            查看演示名片
          </button>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const token = parseToken(window.location.pathname)
  if (!token) return <BrandHome />
  return <CardLoader token={token} />
}
