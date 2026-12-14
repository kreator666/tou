// 从纯 token 或完整分享 URL 中提取名片标识
// 支持 /u/{token}、/c/{token}、/pages/receive/index?token=xxx 及 22 位 base62 token
export function extractShareToken(input?: string | null): string | null {
  const raw = (input || '').trim()
  if (!raw) return null

  const pathMatch = raw.match(/(?:^|\/)(?:u|c)\/([A-Za-z0-9]{8,64})(?:[/?#]|$)/)
  if (pathMatch) return pathMatch[1]

  const queryMatch = raw.match(/[?&#](?:token|public_token|source_token)=([A-Za-z0-9]{8,64})(?:[&#]|$)/)
  if (queryMatch) return queryMatch[1]

  if (/^[A-Za-z0-9]{8,64}$/.test(raw)) return raw
  return null
}

export function isValidShareToken(input?: string | null): boolean {
  return extractShareToken(input) !== null
}
