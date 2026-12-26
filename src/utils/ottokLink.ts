export type OttokAction = 'open' | 'upload' | 'errors' | 'template'
export type ClientOs = 'macos' | 'windows' | 'linux'

export interface OttokDeepLinkParams {
  server?: string
  channelCode?: string
  fileId?: number | string
  templateCode?: string
}

const OTTOK_RELEASES_URL = 'https://github.com/pinpols/batch-toolkit/releases/latest'

export function getOttokDownloadUrl(): string {
  return OTTOK_RELEASES_URL
}

export function detectClientOs(ua?: string): ClientOs {
  const source = (ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')).toLowerCase()
  if (source.includes('mac')) return 'macos'
  if (source.includes('win')) return 'windows'
  return 'linux'
}

/**
 * 构造安全的 `ottok://` 深链 URL（仅携带非敏感上下文参数，绝不包含任何凭证或 Cookie）。
 */
export function buildOttokDeepLink(
  action: OttokAction = 'open',
  params: OttokDeepLinkParams = {},
): string {
  const search = new URLSearchParams()
  const server =
    params.server ?? (typeof window !== 'undefined' ? window.location.origin : undefined)
  if (server && /^https?:\/\//i.test(server)) {
    search.set('server', server.replace(/\/+$/, ''))
  }
  if (params.channelCode?.trim()) {
    search.set('channelCode', params.channelCode.trim())
  }
  if (params.fileId !== undefined && params.fileId !== null && String(params.fileId).trim()) {
    search.set('fileId', String(params.fileId).trim())
  }
  if (params.templateCode?.trim()) {
    search.set('templateCode', params.templateCode.trim())
  }
  const query = search.toString()
  return query ? `ottok://${action}?${query}` : `ottok://${action}`
}

export function launchOttokDeepLink(
  action: OttokAction = 'open',
  params: OttokDeepLinkParams = {},
): string {
  const url = buildOttokDeepLink(action, params)
  if (typeof document !== 'undefined') {
    const a = document.createElement('a')
    a.href = url
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }
  return url
}
