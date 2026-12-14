import type { PublicCardData, ReceivedCard } from '@/api/types'

export interface ContactFields {
  name: string
  role: string
  org: string
  bio: string
  phone: string
  wechat: string
  email: string
  website: string
  [key: string]: string
}

const EMPTY_FIELDS: ContactFields = {
  name: '',
  role: '',
  org: '',
  bio: '',
  phone: '',
  wechat: '',
  email: '',
  website: '',
  avatar: '',
}

/** 将公开解析数据或收卡快照统一拍平为联系人字段 */
export function extractContactFields(source?: PublicCardData | ReceivedCard['snapshot'] | null): ContactFields {
  if (!source) return { ...EMPTY_FIELDS }
  const snap = source as Record<string, any>
  if (snap.profile && typeof snap.profile === 'object') {
    const p = snap.profile as Record<string, any>
    const contacts: { type: string; value: string; visibility?: string }[] = Array.isArray(p.contacts)
      ? p.contacts
      : []
    const byType = (t: string) => contacts.find((c) => c.type === t && c.visibility !== 'private')?.value || ''
    return {
      name: p.displayName || p.name || '',
      role: p.title || p.role || '',
      org: p.company || p.org || '',
      bio: p.bio || '',
      avatar: p.avatar || '',
      phone: byType('phone'),
      wechat: byType('wechat'),
      email: byType('email'),
      website: byType('link') || byType('website'),
    }
  }
  const contactOf = (t: string) =>
    Array.isArray(snap.contacts) ? snap.contacts.find((c: any) => c.type === t)?.value || '' : ''
  return {
    name: snap.name || snap.display_name || snap.displayName || '',
    role: snap.role || snap.title || '',
    org: snap.org || snap.company || '',
    bio: snap.bio || '',
    avatar: snap.avatar || '',
    phone: snap.phone || contactOf('phone'),
    wechat: snap.wechat || contactOf('wechat'),
    email: snap.email || contactOf('email'),
    website: snap.website || '',
  }
}

function escapeVCardValue(value: string): string {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

function foldLine(line: string): string {
  if (line.length <= 75) return line
  const out: string[] = []
  let rest = line
  while (rest.length > 75) {
    out.push(rest.slice(0, 75))
    rest = ' ' + rest.slice(75)
  }
  out.push(rest)
  return out.join('\r\n')
}

/** 生成 vCard 3.0 文本（FN / N / TEL / EMAIL / ORG / TITLE / NOTE / URL / X-WECHAT） */
export function buildVCard(fields: ContactFields): string {
  const name = escapeVCardValue(fields.name || '碰头联系人')
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${name}`, `N:${name};;;;`]
  if (fields.phone) lines.push(`TEL;TYPE=CELL:${escapeVCardValue(fields.phone)}`)
  if (fields.email) lines.push(`EMAIL;TYPE=INTERNET:${escapeVCardValue(fields.email)}`)
  if (fields.org) lines.push(`ORG:${escapeVCardValue(fields.org)}`)
  if (fields.role) lines.push(`TITLE:${escapeVCardValue(fields.role)}`)
  if (fields.bio) lines.push(`NOTE:${escapeVCardValue(fields.bio)}`)
  if (fields.website) lines.push(`URL:${escapeVCardValue(fields.website)}`)
  if (fields.wechat) lines.push(`X-WECHAT:${escapeVCardValue(fields.wechat)}`)
  lines.push('END:VCARD')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

export function safeVCardFileName(name?: string): string {
  const base = (name || '碰头联系人').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) || 'contact'
  return `${base}.vcf`
}
