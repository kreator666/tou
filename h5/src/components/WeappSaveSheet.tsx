import type { WeappSchemeData } from '../types'
import { copyText } from '../utils/clipboard'

export type SaveSheetState =
  | { mode: 'scheme'; scheme: string }
  | { mode: 'guide'; data: WeappSchemeData; error?: string }

interface WeappSaveSheetProps {
  state: SaveSheetState | null
  onClose: () => void
  onDownloadVCard: () => void
  onToast: (msg: string) => void
}

export default function WeappSaveSheet({ state, onClose, onDownloadVCard, onToast }: WeappSaveSheetProps) {
  if (!state) return null

  const copy = async (text: string, okMsg: string) => {
    const ok = await copyText(text)
    onToast(ok ? okMsg : '复制失败，请长按参数手动复制')
  }

  if (state.mode === 'scheme') {
    return (
      <div className="sheet-overlay" onClick={onClose}>
        <div
          className="sheet v7-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="正在打开微信"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="v7-sheet-handle" />
          <div className="v7-sheet-header">
            <h2 className="v7-sheet-title">正在打开微信…</h2>
            <button type="button" className="v7-sheet-close" onClick={onClose} aria-label="关闭">
              ×
            </button>
          </div>
          <p className="v7-save-desc">正在打开微信…若未跳转，请确认已安装微信后重试</p>
          <div className="v7-save-actions">
            <button
              type="button"
              className="v7-cta-primary"
              onClick={() => {
                window.location.href = state.scheme
              }}
            >
              重试打开
            </button>
            <button type="button" className="v7-cta-secondary v7-save-block" onClick={onDownloadVCard}>
              下载联系人 .vcf
            </button>
          </div>
        </div>
      </div>
    )
  }

  const { data, error } = state
  const pagePath = data.path || '/pages/receive/index'
  const query = data.query || ''

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div
        className="sheet v7-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="前往小程序保存"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="v7-sheet-handle" />
        <div className="v7-sheet-header">
          <div>
            <h2 className="v7-sheet-title">前往小程序保存</h2>
            <p className="v7-save-env">版本：{data.env_version || 'develop'}</p>
          </div>
          <button type="button" className="v7-sheet-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>
        <p className="v7-save-desc">
          {data.no_scheme_permission
            ? '当前小程序主体暂未开放浏览器直接拉起权限（微信 URL Scheme 限非个人主体小程序）。请在微信中打开碰头小程序，进入收卡页完成保存；或先下载联系人 .vcf。'
            : '当前为本地开发模式（未配置真实小程序凭证），无法直接拉起微信。请在微信开发者工具中打开目标小程序，进入收卡页完成保存。'}
        </p>
        {error && <p className="v7-save-error">接口提示：{error}（已展示本地联调参数）</p>}
        <div className="v7-save-meta">
          <div className="v7-save-meta-row">
            <span className="v7-save-meta-label">小程序页面路径</span>
            <code className="v7-save-meta-value">{pagePath}</code>
          </div>
          <div className="v7-save-meta-row">
            <span className="v7-save-meta-label">收卡参数（query）</span>
            <code className="v7-save-meta-value">{query || '无'}</code>
          </div>
        </div>
        <div className="v7-save-actions">
          <button
            type="button"
            className="v7-cta-primary"
            disabled={!query}
            onClick={() => copy(query, '收卡参数已复制')}
          >
            复制收卡参数
          </button>
          <div className="v7-save-actions-row">
            <button
              type="button"
              className="v7-cta-secondary"
              onClick={() => copy(window.location.href, '名片链接已复制')}
            >
              复制名片链接
            </button>
            <button type="button" className="v7-cta-secondary" onClick={onDownloadVCard}>
              下载联系人 .vcf
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
