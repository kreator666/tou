import { CSSProperties, MouseEvent, useEffect, useMemo, useRef, useState } from 'react'
import type {
  CardData,
  CardLayoutPreset,
  CardOrientation,
  Contact,
  LayoutItem,
  Profile,
} from '../types'
import { applyTheme } from '../theme/themes'
import { fetchWeappScheme, reportEvent } from '../api/client'
import { copyText } from '../utils/clipboard'
import { isWeChatUA } from '../utils/ua'
import { resolveDataSaver, setDataSaverPref } from '../utils/network'
import { downloadVCard } from '../utils/vcard'
import V7CardBackground from './V7CardBackground'
import WeChatBanner from './WeChatBanner'
import WeappSaveSheet, { SaveSheetState } from './WeappSaveSheet'

// C 端应用入口（注册/登录页）：生产与落地页同源（/tou-app）；
// 本地 dev 默认 Taro H5 dev 端口 5180，均可用 VITE_APP_BASE 覆盖
const APP_BASE =
  import.meta.env.VITE_APP_BASE ?? (import.meta.env.DEV ? 'http://localhost:5180' : '/tou-app')

const TYPE_LABEL: Record<string, string> = {
  name: '姓名',
  role: '职位',
  org: '公司',
  bio: '简介',
  wechat: '微信',
  phone: '电话',
  email: '邮箱',
  douyin: '抖音',
  red: '小红书',
  website: '网站',
  address: '地址',
  link: '链接',
}

const LEGACY_FIELD: Record<string, string> = {
  display_name: 'name',
  title: 'role',
  company: 'org',
}

// 打码:visibility=click 的字段默认展示掩码,点击后显示完整值并上报
function maskValue(c: Contact): string {
  const v = c.value
  if (c.type === 'phone' && v.length >= 7) return `${v.slice(0, 3)}****${v.slice(-4)}`
  if (c.type === 'email') {
    const at = v.indexOf('@')
    const user = at > 0 ? v.slice(0, at) : v
    const domain = at > 0 ? v.slice(at) : ''
    return `${user.slice(0, 1)}***${domain}`
  }
  if (v.length <= 2) return `${v.slice(0, 1)}*`
  return `${v.slice(0, 1)}***${v.slice(-1)}`
}

function IconPhone() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" />
    </svg>
  )
}
function IconWechat() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9.5 4C5.91 4 3 6.46 3 9.5c0 1.73.94 3.28 2.42 4.3l-.6 1.95 2.22-1.18c.8.23 1.63.36 2.46.36.22 0 .43-.01.64-.03-.14-.42-.22-.87-.22-1.33 0-3.04 2.91-5.5 6.5-5.5.19 0 .37.01.55.02C15.95 5.6 13.02 4 9.5 4zM8 8.2c.5 0 .9.4.9.9s-.4.9-.9.9-.9-.4-.9-.9.4-.9.9-.9zm3.5 0c.5 0 .9.4.9.9s-.4.9-.9.9-.9-.4-.9-.9.4-.9.9-.9zM21 13.57c0-2.49-2.38-4.5-5.32-4.5s-5.32 2.01-5.32 4.5 2.38 4.5 5.32 4.5c.61 0 1.2-.08 1.75-.23l1.86.99-.5-1.64c1.09-.79 2.21-2.02 2.21-3.62zm-7.1-.8c-.42 0-.76-.34-.76-.76s.34-.76.76-.76.76.34.76.76-.34.76-.76.76zm3.55 0c-.42 0-.76-.34-.76-.76s.34-.76.76-.76.76.34.76.76-.34.76-.76.76z" />
    </svg>
  )
}
function IconVcard() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-9 13H8v-2H6v-4h2V8h2v8zm7 0h-5v-2h3v-1h-3v-2h3V9h-3V8h5v8z" />
    </svg>
  )
}
function IconLink() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.9 12a3.1 3.1 0 0 1 3.1-3.1h4V7H7a5 5 0 0 0 0 10h4v-1.9H7A3.1 3.1 0 0 1 3.9 12zM8 13h8v-2H8v2zm9-6h-4v1.9h4a3.1 3.1 0 0 1 0 6.2h-4V17h4a5 5 0 0 0 0-10z" />
    </svg>
  )
}

interface ResolvedField {
  text: string
  contactIndex?: number
  masked?: boolean
}

function resolveFieldValue(field: string | null, profile: Profile, contacts: Contact[], revealed: ReadonlySet<number>): ResolvedField {
  if (!field) return { text: '' }
  const key = LEGACY_FIELD[field] ?? field
  if (key === 'name') return { text: profile.displayName || profile.name || '' }
  if (key === 'role') return { text: profile.title || profile.role || '' }
  if (key === 'org') return { text: profile.company || profile.org || '' }
  if (key === 'bio') return { text: profile.bio || '' }
  const idx = contacts.findIndex((c) => (LEGACY_FIELD[c.type] ?? c.type) === key || (key === 'website' && c.type === 'link'))
  if (idx >= 0) {
    const c = contacts[idx]
    const masked = c.visibility === 'click' && !revealed.has(idx)
    return { text: masked ? maskValue(c) : c.value, contactIndex: idx, masked }
  }
  return { text: '' }
}

/** 无 layoutItems（或全部隐藏）时按母版生成默认字段块；旧名片回退姓名+职位+公司 */
function buildPresetItems(preset: CardLayoutPreset, landscape: boolean): LayoutItem[] {
  const y = (portraitY: number, landscapeY: number) => (landscape ? landscapeY : portraitY)
  const base: Record<CardLayoutPreset, Array<Partial<LayoutItem> & { field: string; size: number }>> = {
    oversized: [
      { field: 'name', x: 8, y: y(20, 24), w: 84, size: 34 },
      { field: 'role', x: 8, y: y(38, 44), w: 80, size: 15 },
      { field: 'org', x: 8, y: y(46, 55), w: 80, size: 14 },
    ],
    asymmetric: [
      { field: 'name', x: 8, y: y(18, 20), w: 72, size: 32 },
      { field: 'org', x: 34, y: y(40, 38), w: 58, size: 15 },
      { field: 'role', x: 8, y: y(66, 62), w: 50, size: 14 },
    ],
    modular: [
      { field: 'org', x: 8, y: y(14, 16), w: 80, size: 13 },
      { field: 'name', x: 8, y: y(42, 38), w: 80, size: 32 },
      { field: 'role', x: 8, y: y(58, 58), w: 80, size: 14 },
    ],
    minimal: [
      { field: 'name', x: 8, y: y(26, 30), w: 80, size: 30 },
      { field: 'role', x: 8, y: y(40, 48), w: 80, size: 14 },
    ],
    editorial: [
      { field: 'role', x: 8, y: y(18, 20), w: 80, size: 13 },
      { field: 'name', x: 8, y: y(30, 32), w: 80, size: 32 },
      { field: 'org', x: 8, y: y(46, 52), w: 80, size: 14 },
    ],
    centered: [
      { field: 'name', x: 10, y: y(32, 28), w: 80, size: 32 },
      { field: 'org', x: 10, y: y(46, 44), w: 80, size: 14 },
      { field: 'role', x: 10, y: y(54, 56), w: 80, size: 13 },
    ],
  }
  return (base[preset] || base.oversized).map((item) => ({
    id: item.field,
    field: item.field,
    x: item.x ?? 8,
    y: item.y ?? 10,
    w: item.w,
    size: item.size,
  }))
}

function AvatarMark({ url, name }: { url?: string; name: string }) {
  const [err, setErr] = useState(false)
  if (url && !err) {
    return <img className="v7-avatar-img" src={url} alt={name} onError={() => setErr(true)} />
  }
  return (
    <div className="v7-avatar-mark" aria-label={name}>
      {(name || '碰').slice(0, 1)}
    </div>
  )
}

interface CardPageProps {
  token: string
  data: CardData
}

export default function CardPage({ token, data }: CardPageProps) {
  const { profile } = data
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set())
  const [toast, setToast] = useState('')
  const [dataSaver, setDataSaver] = useState(resolveDataSaver)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const [orientation, setOrientation] = useState<CardOrientation>(data.orientation ?? 'portrait')
  const [savingScheme, setSavingScheme] = useState(false)
  const [saveSheet, setSaveSheet] = useState<SaveSheetState | null>(null)
  const tapTimesRef = useRef<number[]>([])
  const wechat = isWeChatUA()
  const landscape = orientation === 'landscape'

  useEffect(() => {
    applyTheme(data.themeToken)
  }, [data.themeToken])

  useEffect(() => {
    setOrientation(data.orientation ?? 'portrait')
  }, [data.orientation])

  useEffect(() => {
    reportEvent(token, 'enter')
  }, [token])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 1800)
    return () => clearTimeout(t)
  }, [toast])

  const contacts = useMemo(
    () => profile.contacts.filter((c) => c.visibility !== 'private'),
    [profile.contacts],
  )

  const reveal = (i: number) => {
    setRevealed((s) => {
      if (s.has(i)) return s
      const next = new Set(s)
      next.add(i)
      return next
    })
    reportEvent(token, 'contact_click')
  }

  const doCopy = async (c: Contact, i: number) => {
    if (c.visibility === 'click' && !revealed.has(i)) reveal(i)
    reportEvent(token, 'contact_click')
    const ok = await copyText(c.value)
    setToast(ok ? `${TYPE_LABEL[c.type] ?? '内容'}已复制` : '复制失败,请长按手动复制')
  }

  const saveContact = () => {
    downloadVCard(profile)
    reportEvent(token, 'save_contact')
    setToast('已生成联系人文件(.vcf)')
  }

  const toggleDataSaver = () => {
    const next = !dataSaver
    setDataSaver(next)
    setDataSaverPref(next ? 'on' : 'off')
  }

  const quick = (type: string) => {
    const i = contacts.findIndex((c) => c.type === type)
    return i >= 0 ? { c: contacts[i], i } : null
  }
  const phone = quick('phone')
  const wechatContact = quick('wechat')
  const email = quick('email')

  const copyWechat = async () => {
    if (!wechatContact) return
    if (wechatContact.c.visibility === 'click' && !revealed.has(wechatContact.i)) {
      reveal(wechatContact.i)
    }
    reportEvent(token, 'wechat_copy')
    const ok = await copyText(wechatContact.c.value)
    setToast(ok ? '微信号已复制' : '复制失败,请长按手动复制')
  }

  const copyLink = async () => {
    setSheetOpen(false)
    const ok = await copyText(window.location.href)
    setToast(ok ? '名片链接已复制' : '复制失败')
  }

  const handleSaveToHolderClick = async () => {
    if (savingScheme) return
    reportEvent(token, 'save_holder_click')
    setSavingScheme(true)
    try {
      const data = await fetchWeappScheme(token)
      if (!data.mock && data.scheme) {
        setSaveSheet({ mode: 'scheme', scheme: data.scheme })
        window.location.href = data.scheme
      } else {
        setSaveSheet({ mode: 'guide', data })
      }
    } catch (e) {
      setSaveSheet({
        mode: 'guide',
        data: {
          mock: true,
          scheme: '',
          path: '/pages/receive/index',
          query: `token=${encodeURIComponent(token)}`,
          env_version: 'develop',
        },
        error: e instanceof Error ? e.message : '接口请求失败',
      })
    } finally {
      setSavingScheme(false)
    }
  }

  const toggleFlip = (e?: MouseEvent) => {
    e?.stopPropagation()
    setFlipped((f) => !f)
  }

  // 连续点按卡面三次翻面（忽略按钮/链接等交互控件）
  const onCardTap = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, a, input, label')) return
    const now = Date.now()
    tapTimesRef.current = [...tapTimesRef.current.filter((t) => now - t < 650), now]
    if (tapTimesRef.current.length >= 3) {
      tapTimesRef.current = []
      setFlipped((f) => !f)
    }
  }

  const visibleItems = useMemo(() => {
    const custom = (data.layoutItems ?? []).filter((item) => !item.hidden)
    return custom.length > 0 ? custom : buildPresetItems(data.layoutPreset ?? 'oversized', landscape)
  }, [data.layoutItems, data.layoutPreset, landscape])

  const gridMode = data.layoutMode === 'grid'
  const avatarConfig = data.avatarConfig ?? { visible: true, position: 'tr' as const }
  const showPrefixes = Boolean(data.showPrefixes)
  const themeKey = data.themeKey ?? 'flow'
  const surfaceConfig = data.surfaceConfig ?? { style: 'frosted' as const, strength: 25 }

  const renderBlock = (item: LayoutItem) => {
    const { text, contactIndex, masked } = resolveFieldValue(item.field, profile, contacts, revealed)
    if (!text) return null
    const key = item.field ? (LEGACY_FIELD[item.field] ?? item.field) : null
    const prefix = showPrefixes && key && key !== 'name' ? `${TYPE_LABEL[key] ?? item.field}：` : ''
    const label = `${prefix}${text}`

    let posStyle: CSSProperties
    if (gridMode) {
      const cells = item.cells?.filter((c) => Number.isFinite(c) && c >= 0 && c < 20) ?? []
      let col = 0
      let row = 0
      if (cells.length > 0) {
        const first = Math.min(...cells)
        col = first % 4
        row = Math.floor(first / 4)
      } else {
        col = Math.min(3, Math.max(0, Math.floor(((item.x ?? 4) - 4) / 23)))
        row = Math.min(4, Math.max(0, Math.floor(((item.y ?? 8) - 8) / 17)))
      }
      const spanW = Math.min(4 - col, Math.max(1, item.grid_w ?? 1))
      const spanH = Math.min(5 - row, Math.max(1, item.grid_h ?? 1))
      posStyle = { gridColumn: `${col + 1} / span ${spanW}`, gridRow: `${row + 1} / span ${spanH}` }
    } else {
      const x = Math.min(96, Math.max(0, item.x ?? 8))
      const w = item.w ?? Math.max(12, 96 - x)
      posStyle = {
        left: `${x}%`,
        top: `${Math.min(94, Math.max(0, item.y ?? 10))}%`,
        width: `${Math.min(100 - x, w)}%`,
      }
    }

    const size = Math.min(40, Math.max(10, item.size || 14))
    const centered = data.layoutPreset === 'centered' && !item.field?.includes('custom') && (item.x ?? 0) <= 10 && (item.w ?? 0) >= 80
    const style = {
      ...posStyle,
      fontSize: size,
      '--block-size': `${(size / 3.4).toFixed(2)}cqw`,
      textAlign: centered ? 'center' : 'left',
    } as CSSProperties

    if (masked && contactIndex !== undefined) {
      return (
        <button
          key={item.id}
          type="button"
          className={`v7-block v7-block-${item.field ?? 'text'} v7-block-masked`}
          style={style}
          onClick={(e) => {
            e.stopPropagation()
            reveal(contactIndex)
          }}
        >
          {label}
        </button>
      )
    }
    return (
      <div key={item.id} className={`v7-block v7-block-${item.field ?? 'text'}`} style={style}>
        {label}
      </div>
    )
  }

  const avatarStyle: CSSProperties =
    avatarConfig.position === 'custom'
      ? {
          left: `${avatarConfig.x ?? 78}%`,
          top: `${avatarConfig.y ?? 6}%`,
          right: 'auto',
          bottom: 'auto',
        }
      : {}

  const backArtUrl = data.backArt?.mediaUrl || data.backArt?.media_url

  return (
    <div className="page v7-page">
      {wechat && <WeChatBanner />}

      <div className="topbar v7-topbar">
        <span className="topbar-brand">碰头</span>
        <span className="topbar-slogan">让每一次碰头都有记忆点</span>
      </div>

      <section className="v7-card-section">
        <div className="v7-card-scene" onClick={onCardTap}>
          <div
            className={`v7-card-rotor ${landscape ? 'landscape' : 'portrait'} ${flipped ? 'flipped' : ''}`}
          >
            {/* 正面：全卡 Canvas 2D 动态背景 + 表面层 + 字段块/头像 */}
            <div className="v7-card-face v7-card-front">
              <V7CardBackground
                themeKey={themeKey}
                surfaceConfig={surfaceConfig}
                staticFrame={dataSaver}
              />
              <div className="v7-card-content">
                {avatarConfig.visible && (
                  <div
                    className={`v7-face-avatar v7-avatar-${avatarConfig.position}`}
                    style={avatarStyle}
                  >
                    <AvatarMark url={profile.avatar} name={profile.displayName} />
                  </div>
                )}
                <div className={`v7-blocks ${gridMode ? 'v7-blocks-grid' : ''}`}>
                  {visibleItems.map(renderBlock)}
                </div>
                <div className="v7-card-signature">碰头 / DIGITAL ID</div>
              </div>
            </div>

            {/* 背面：作品/标志/形象照 + 联系方式快捷操作 */}
            <div className="v7-card-face v7-card-back">
              <V7CardBackground
                themeKey={themeKey}
                surfaceConfig={{ ...surfaceConfig, style: 'frosted', strength: Math.max(30, surfaceConfig.strength) }}
                staticFrame={dataSaver}
              />
              <div className="v7-card-back-content">
                {backArtUrl ? (
                  <figure className="v7-back-art">
                    <img
                      src={backArtUrl}
                      alt={data.backArt?.title || '背面作品'}
                      className={data.backArt?.type === 'logo' ? 'contain' : 'cover'}
                    />
                    {data.backArt?.title && <figcaption>{data.backArt.title}</figcaption>}
                  </figure>
                ) : (
                  <div className="v7-back-empty">
                    <span className="v7-back-brand">碰头</span>
                    <p className="v7-back-name">{profile.displayName}</p>
                    <p className="v7-back-role">{[profile.title, profile.company].filter(Boolean).join(' · ')}</p>
                  </div>
                )}
                <div className="v7-back-actions" onClick={(e) => e.stopPropagation()}>
                  {phone ? (
                    <a
                      className="v7-quick-btn"
                      href={`tel:${phone.c.value}`}
                      onClick={() => {
                        if (phone.c.visibility === 'click') reveal(phone.i)
                        reportEvent(token, 'contact_click')
                      }}
                    >
                      <IconPhone />
                      <span>拨打</span>
                    </a>
                  ) : (
                    <button className="v7-quick-btn" disabled>
                      <IconPhone />
                      <span>拨打</span>
                    </button>
                  )}
                  <button className="v7-quick-btn" onClick={copyWechat} disabled={!wechatContact}>
                    <IconWechat />
                    <span>复制微信</span>
                  </button>
                  <button className="v7-quick-btn" onClick={saveContact}>
                    <IconVcard />
                    <span>vCard</span>
                  </button>
                  <button className="v7-quick-btn" onClick={copyLink}>
                    <IconLink />
                    <span>复制链接</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 卡面工具栏：横竖版切换 / 翻面 / 省流模式 */}
        <div className="v7-card-toolbar">
          <button
            type="button"
            className="v7-tool-btn"
            onClick={() => setOrientation((o) => (o === 'portrait' ? 'landscape' : 'portrait'))}
          >
            {landscape ? '转为竖版 4:5' : '转为横版 85:54'}
          </button>
          <button type="button" className="v7-tool-btn" onClick={toggleFlip}>
            {flipped ? '查看正面' : '查看背面'}
          </button>
          <label className="v7-tool-toggle">
            省流
            <input type="checkbox" checked={dataSaver} onChange={toggleDataSaver} />
          </label>
        </div>
        <p className="v7-card-hint">连续点按卡面三次或点击「查看背面」可 3D 翻面</p>

        {/* 主操作区 */}
        <div className="v7-primary-actions">
          <button
            type="button"
            className="v7-cta-primary"
            disabled={savingScheme}
            onClick={handleSaveToHolderClick}
          >
            {savingScheme ? '正在唤起微信…' : '保存到名片夹'}
          </button>
          <div className="v7-secondary-actions">
            <button type="button" className="v7-cta-secondary" onClick={saveContact}>
              保存联系人 (.vcf)
            </button>
            <button type="button" className="v7-cta-secondary" onClick={() => setSheetOpen(true)}>
              更多分享
            </button>
          </div>
        </div>
      </section>

      {/* 关于我 */}
      {profile.bio && (
        <section className="v7-glass-card">
          <h2 className="v7-section-title">关于我</h2>
          <p className="about-bio">{profile.bio}</p>
        </section>
      )}

      {/* 联系方式列表:打码/点击查看/复制,埋点不变 */}
      <section className="v7-glass-card">
        <h2 className="v7-section-title">联系方式</h2>
        <ul className="contact-list">
          {contacts.map((c, i) => {
            const hidden = c.visibility === 'click' && !revealed.has(i)
            return (
              <li key={i} className="contact-row">
                <span className="contact-label">{TYPE_LABEL[c.type] ?? c.type}</span>
                <span className="contact-value">{hidden ? maskValue(c) : c.value}</span>
                {hidden ? (
                  <button className="link" onClick={() => reveal(i)}>
                    点击查看
                  </button>
                ) : c.type === 'phone' ? (
                  <a
                    className="link"
                    href={`tel:${c.value}`}
                    onClick={() => reportEvent(token, 'contact_click')}
                  >
                    拨打
                  </a>
                ) : (
                  <button className="link" onClick={() => doCopy(c, i)}>
                    复制
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <footer className="footer">
        <a className="cta-create" href={`${APP_BASE}/#/pages/login/index?mode=register`}>
          我也要创建碰头名片 →
        </a>
        <p className="brand">由 碰头 提供 · 碰一碰,认识我</p>
      </footer>

      {sheetOpen && (
        <div className="sheet-overlay" onClick={() => setSheetOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <button className="sheet-row" onClick={copyLink}>
              复制名片链接
            </button>
            {email ? (
              <button
                className="sheet-row"
                onClick={() => {
                  setSheetOpen(false)
                  doCopy(email.c, email.i)
                }}
              >
                复制邮箱
              </button>
            ) : (
              <button className="sheet-row" disabled>
                复制邮箱
              </button>
            )}
            <label className="sheet-row sheet-toggle">
              省流模式
              <input type="checkbox" checked={dataSaver} onChange={toggleDataSaver} />
            </label>
            <button className="sheet-cancel" onClick={() => setSheetOpen(false)}>
              取消
            </button>
          </div>
        </div>
      )}

      <WeappSaveSheet
        state={saveSheet}
        onClose={() => setSaveSheet(null)}
        onDownloadVCard={saveContact}
        onToast={setToast}
      />

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
