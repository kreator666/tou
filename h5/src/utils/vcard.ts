import type { Profile } from '../types'

// 前端生成 vCard 3.0 文本并下载 .vcf(保存联系人)

const TYPE_LABEL: Record<string, string> = {
  wechat: '微信',
  phone: '电话',
  email: '邮箱',
  address: '地址',
  link: '链接',
}

function esc(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
}

export function buildVCard(profile: Profile): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${esc(profile.displayName)}`]
  if (profile.title) lines.push(`TITLE:${esc(profile.title)}`)
  if (profile.company) lines.push(`ORG:${esc(profile.company)}`)
  for (const c of profile.contacts) {
    if (c.visibility === 'private') continue // 私密字段不进入 vCard
    if (c.type === 'phone') lines.push(`TEL;TYPE=CELL:${esc(c.value)}`)
    else if (c.type === 'email') lines.push(`EMAIL:${esc(c.value)}`)
    else if (c.type === 'wechat') lines.push(`X-WECHAT:${esc(c.value)}`)
    else if (c.type === 'address') lines.push(`ADR:;;${esc(c.value)};;;;`)
    else lines.push(`NOTE:${TYPE_LABEL[c.type] ?? c.type}:${esc(c.value)}`)
  }
  if (profile.bio) lines.push(`NOTE:${esc(profile.bio)}`)
  lines.push('END:VCARD')
  return lines.join('\r\n')
}

export function downloadVCard(profile: Profile): void {
  const blob = new Blob(['﻿' + buildVCard(profile)], { type: 'text/vcard;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${profile.displayName || '名片'}.vcf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
