import type { CardStatus } from '../types'

// 卡片受限提示页(架构 4.2):token 挂失/停用时展示,不泄露名片内容
export default function RestrictedPage({ status }: { status: CardStatus }) {
  const lost = status === 'LOST'
  return (
    <div className="page center-page">
      <div className="restricted-card">
        <div className="restricted-badge">{lost ? '已挂失' : '未激活'}</div>
        <h1 className="restricted-title">{lost ? '该名片已挂失' : '该名片暂不可用'}</h1>
        <p className="restricted-desc">
          {lost
            ? '持卡人已挂失这张透卡,名片信息不再对外展示。'
            : '这张透卡尚未激活或已停用,暂时无法查看名片。'}
        </p>
        <p className="restricted-tip">如果你是持卡人,请在小程序中处理卡片状态。</p>
      </div>
    </div>
  )
}
