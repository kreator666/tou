import { useEffect, useMemo, useState } from 'react'
import type { CardData, Contact } from '../types'
import { applyTheme } from '../theme/themes'
import { reportEvent } from '../api/client'
import { isWeChatUA } from '../utils/ua'
import { resolveDataSaver, setDataSaverPref } from '../utils/network'
import { downloadVCard } from '../utils/vcard'
import { extractPortraitFeatures } from '../anim/portraitFeatures'
import type { PortraitFeatures } from '../anim/portraitFeatures'
import { getTemplate, templateAccent } from '../dynamic/templates'
import TemplateStage from '../dynamic/TemplateStage'
import VideoStage from '../dynamic/VideoStage'
import DecorationsLayer from '../dynamic/DecorationsLayer'
import StaticAvatar from './StaticAvatar'
import WeChatBanner from './WeChatBanner'

// C 端应用入口（注册/登录页）：生产与落地页同源（/tou-app）；
// 本地 dev 默认 Taro H5 dev 端口 5180，均可用 VITE_APP_BASE 覆盖
const APP_BASE =
  import.meta.env.VITE_APP_BASE ?? (import.meta.env.DEV ? 'http://localhost:5180' : '/tou-app')

// 名片页(对照 PRD 原型第 7 屏「访客看到的完整名片页」):
// 品牌顶栏 → 横向名片头部(圆角方形头像) → 16:9 动态展示区(动画/视频槽位)
// → 4 个图标联系按钮 → 关于我 → 联系方式列表
// 全部颜色/圆角/阴影走 --tou-* CSS 变量,主题 token 注入即换肤

const TYPE_LABEL: Record<string, string> = {
  wechat: '微信号',
  phone: '电话',
  email: '邮箱',
  address: '地址',
  link: '链接',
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

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // 降级:旧 WebView 无 clipboard API
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    ta.remove()
    return ok
  }
}

// 内联 SVG 简笔画图标(不引图标库)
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
function IconSave() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm0 2c-3.33 0-7 1.67-7 4v1.5h14V17c0-2.33-3.67-4-7-4z" />
      <path d="M18 8h2v2h2v2h-2v2h-2v-2h-2v-2h2z" />
    </svg>
  )
}
function IconMore() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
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
  const wechat = isWeChatUA()

  // 主题 token JSON → CSS variables 注入 :root
  useEffect(() => {
    applyTheme(data.themeToken)
  }, [data.themeToken])

  // 埋点:进入页面
  useEffect(() => {
    reportEvent(token, 'enter')
  }, [token])

  // toast 自动消失
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 1800)
    return () => clearTimeout(t)
  }, [toast])

  // 私密字段不下发展示
  const contacts = useMemo(
    () => profile.contacts.filter((c) => c.visibility !== 'private'),
    [profile.contacts],
  )

  // 人物特征:有头像 → 异步提取(发色/肤色/衣色/发型)供模板小人生成
  // "像本人"的形象,提取完成前/失败时用随机像素小人(seed=displayName)
  const [features, setFeatures] = useState<PortraitFeatures | null>(null)

  useEffect(() => {
    setFeatures(null)
    if (!profile.avatar) return
    let alive = true
    extractPortraitFeatures(profile.avatar).then((f) => {
      if (alive) setFeatures(f)
    })
    return () => {
      alive = false
    }
  }, [profile.avatar])

  // 动态展示区配置:null=未配置按 canvas 渲染(默认 flow-ink 模板);
  // template 模式经 getTemplate 自动映射旧 id(biz-navy→flow-ink 等)
  const dyn = data.dynamicConfig ?? null
  const mode = dyn?.mode ?? 'canvas'
  const template = mode === 'video' ? null : getTemplate(mode === 'template' ? dyn?.template_id : null)
  // 装饰叠加层着色:模板模式取模板色板强调色,视频模式取主题主色
  const decoColor = template ? templateAccent(template) : 'var(--tou-primary)'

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
    setToast('已生成联系人文件')
  }

  const toggleDataSaver = () => {
    const next = !dataSaver
    setDataSaver(next)
    setDataSaverPref(next ? 'on' : 'off')
  }

  // 快捷联系:每类联系方式取第一条
  const quick = (type: string) => {
    const i = contacts.findIndex((c) => c.type === type)
    return i >= 0 ? { c: contacts[i], i } : null
  }
  const phone = quick('phone')
  const wechatContact = quick('wechat')
  const email = quick('email')

  // 加微信:复制第一个 wechat contact 并上报 wechat_copy
  const copyWechat = async () => {
    if (!wechatContact) return
    if (wechatContact.c.visibility === 'click' && !revealed.has(wechatContact.i)) {
      reveal(wechatContact.i)
    }
    reportEvent(token, 'wechat_copy')
    const ok = await copyText(wechatContact.c.value)
    setToast(ok ? '微信号已复制' : '复制失败,请长按手动复制')
  }

  // 更多弹层:复制名片链接
  const copyLink = async () => {
    const ok = await copyText(window.location.href)
    setToast(ok ? '名片链接已复制' : '复制失败')
  }

  return (
    <div className="page">
      {wechat && <WeChatBanner />}

      {/* 品牌顶栏 */}
      <div className="topbar">
        <span className="topbar-brand">透 TOU</span>
        <span className="topbar-slogan">碰一碰认识我</span>
      </div>

      {/* 名片头部:横向布局,圆角方形头像 + 姓名/职位公司/简介
          有头像 → 照片直显(加载失败回退静态随机像素小人);无头像 → 静态随机像素小人 */}
      <header className="card-header">
        <StaticAvatar url={profile.avatar} name={profile.displayName} size={72} shape="square" />
        <div className="head-meta">
          <h1 className="name">{profile.displayName}</h1>
          <p className="headline">{[profile.title, profile.company].filter(Boolean).join(' · ')}</p>
          {profile.bio && <p className="bio-line">{profile.bio}</p>}
        </div>
      </header>

      {/* 动态展示区(16:9):按 dynamicConfig.mode 渲染
          canvas/null → 默认 flow-ink 模板;template → 对应模板(旧 id 自动映射);
          video → 视频(省流/失败降级 poster+播放按钮)。
          模板 = genart 动态背景 + 特征卡通小人 + 名字头衔;
          装饰叠加层渲染在最上层。视频槽位原为 ADR-006 预留,现由 dynamicConfig 驱动 */}
      <section className="stage">
        {mode === 'video' && dyn?.video_url ? (
          <VideoStage
            videoUrl={dyn.video_url}
            posterUrl={dyn.poster_url}
            dataSaver={dataSaver}
            onFirstPlay={() => reportEvent(token, 'video_play')}
          />
        ) : template ? (
          <TemplateStage
            template={template}
            seed={profile.displayName}
            features={features}
            name={profile.displayName}
            titleLine={[profile.title, profile.company].filter(Boolean).join(' · ')}
            customTextPos={dyn?.text_pos ?? null}
            customPersonPos={dyn?.person_pos ?? null}
            showPerson={dyn?.show_person !== false}
            dataSaver={dataSaver}
          />
        ) : null}
        <DecorationsLayer decorations={dyn?.decorations} color={decoColor} />
      </section>

      {/* 联系按钮行:拨打电话 / 加微信 / 保存名片 / 更多 */}
      <section className="actions">
        {phone ? (
          <a
            className="action-btn"
            href={`tel:${phone.c.value}`}
            onClick={() => {
              if (phone.c.visibility === 'click') reveal(phone.i)
              reportEvent(token, 'contact_click')
            }}
          >
            <IconPhone />
            <span>拨打电话</span>
          </a>
        ) : (
          <button className="action-btn" disabled>
            <IconPhone />
            <span>拨打电话</span>
          </button>
        )}
        {wechatContact ? (
          <button className="action-btn" onClick={copyWechat}>
            <IconWechat />
            <span>加微信</span>
          </button>
        ) : (
          <button className="action-btn" disabled>
            <IconWechat />
            <span>加微信</span>
          </button>
        )}
        <button className="action-btn" onClick={saveContact}>
          <IconSave />
          <span>保存名片</span>
        </button>
        <button className="action-btn" onClick={() => setSheetOpen(true)}>
          <IconMore />
          <span>更多</span>
        </button>
      </section>

      {/* 关于我 */}
      {profile.bio && (
        <section className="card about">
          <h2 className="section-title">关于我</h2>
          <p className="about-bio">{profile.bio}</p>
          {/* TODO(M2): 原型中的「业务介绍 / 合作案例」多 tab 区块,M2 内容模型就绪后实现 */}
        </section>
      )}

      {/* 联系方式列表:打码/点击查看/复制,埋点不变 */}
      <section className="card contacts">
        <h2 className="section-title">联系方式</h2>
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
          我也要创建透 TOU 名片 →
        </a>
        <p className="brand">由 透 TOU 提供 · 碰一碰,认识我</p>
      </footer>

      {/* 更多:底部弹层(复制名片链接 / 复制邮箱 / 省流模式开关) */}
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

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
