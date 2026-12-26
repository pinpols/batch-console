export type OttokAction = 'open' | 'upload' | 'errors' | 'template'
export type ClientOs = 'macos' | 'windows' | 'linux'
export type ClientArch = 'arm64' | 'x64'

export interface OttokDeepLinkParams {
  server?: string
  channelCode?: string
  fileId?: number | string
  templateCode?: string
}

export interface OttokReleaseAsset {
  name: string
  browser_download_url: string
}

export interface ResolvedOttokDownload {
  url: string
  assetName: string | null
  version: string | null
  isDirect: boolean
}

const OTTOK_RELEASES_URL = 'https://github.com/pinpols/batch-toolkit/releases/latest'
const OTTOK_RELEASES_API_URL = 'https://api.github.com/repos/pinpols/batch-toolkit/releases/latest'
const RESOLVE_TIMEOUT_MS = 4000

export function getOttokDownloadUrl(): string {
  return OTTOK_RELEASES_URL
}

export function detectClientOs(ua?: string): ClientOs {
  const source = (ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')).toLowerCase()
  if (source.includes('mac')) return 'macos'
  if (source.includes('win')) return 'windows'
  return 'linux'
}

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }>
  }
}

export async function detectClientArch(ua?: string): Promise<ClientArch> {
  if (!ua && typeof navigator !== 'undefined') {
    const uaData = (navigator as NavigatorWithUAData).userAgentData
    if (uaData?.getHighEntropyValues) {
      try {
        const info = await uaData.getHighEntropyValues(['architecture'])
        const arch = (info.architecture ?? '').toLowerCase()
        if (arch.includes('arm') || arch.includes('aarch64')) return 'arm64'
        if (arch.includes('x86') || arch.includes('x64') || arch.includes('amd64')) return 'x64'
      } catch {
        // 回退到 UA 字符串判断
      }
    }
  }
  const source = (ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')).toLowerCase()
  if (source.includes('arm64') || source.includes('aarch64')) return 'arm64'
  return 'x64'
}

function isSafeHttpsUrl(url: string): boolean {
  return /^https:\/\//i.test(url.trim())
}

/**
 * 按客户端操作系统与 CPU 架构，从 GitHub Release 资产中匹配最合适的直链安装包。
 */
export function pickBestOttokAsset(
  assets: readonly OttokReleaseAsset[],
  os: ClientOs,
  arch: ClientArch = 'x64',
): OttokReleaseAsset | null {
  const valid = assets.filter(
    (item) => typeof item.name === 'string' && isSafeHttpsUrl(item.browser_download_url),
  )
  if (valid.length === 0) return null

  const findBy = (pred: (lowerName: string) => boolean): OttokReleaseAsset | null =>
    valid.find((item) => pred(item.name.toLowerCase())) ?? null

  if (os === 'macos') {
    if (arch === 'arm64') {
      return (
        findBy((n) => n.endsWith('.dmg') && (n.includes('aarch64') || n.includes('arm64'))) ??
        findBy((n) => n.endsWith('.dmg') && n.includes('universal')) ??
        findBy((n) => n.endsWith('.dmg')) ??
        findBy((n) => n.endsWith('.app.tar.gz'))
      )
    }
    return (
      findBy((n) => n.endsWith('.dmg') && (n.includes('x64') || n.includes('x86_64'))) ??
      findBy((n) => n.endsWith('.dmg') && n.includes('universal')) ??
      findBy((n) => n.endsWith('.dmg')) ??
      findBy((n) => n.endsWith('.app.tar.gz'))
    )
  }

  if (os === 'windows') {
    return (
      findBy((n) => n.endsWith('-setup.exe')) ??
      findBy((n) => n.endsWith('.exe')) ??
      findBy((n) => n.endsWith('.msi'))
    )
  }

  return (
    findBy((n) => n.endsWith('.appimage')) ??
    findBy((n) => n.endsWith('.deb')) ??
    findBy((n) => n.endsWith('.rpm'))
  )
}

interface GithubReleaseResponse {
  tag_name?: unknown
  assets?: unknown
}

/**
 * 查询最新 Release 并解析当前操作系统对应的直链安装包；网络受限或无发布时自动回退 Releases 页面。
 */
export async function resolveOttokDownload(
  os: ClientOs = detectClientOs(),
  options: { arch?: ClientArch; fetcher?: typeof fetch } = {},
): Promise<ResolvedOttokDownload> {
  const fallback: ResolvedOttokDownload = {
    url: OTTOK_RELEASES_URL,
    assetName: null,
    version: null,
    isDirect: false,
  }
  const fetchImpl = options.fetcher ?? (typeof fetch !== 'undefined' ? fetch : undefined)
  if (!fetchImpl) return fallback

  const arch = options.arch ?? (await detectClientArch())
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), RESOLVE_TIMEOUT_MS)
      : null

  try {
    const res = await fetchImpl(OTTOK_RELEASES_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller?.signal,
    })
    if (!res.ok) return fallback
    const data = (await res.json()) as GithubReleaseResponse
    const rawAssets = Array.isArray(data.assets) ? (data.assets as OttokReleaseAsset[]) : []
    const matched = pickBestOttokAsset(rawAssets, os, arch)
    if (!matched) return fallback
    return {
      url: matched.browser_download_url,
      assetName: matched.name,
      version: typeof data.tag_name === 'string' ? data.tag_name : null,
      isDirect: true,
    }
  } catch {
    return fallback
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer)
    }
  }
}

export function triggerOttokDirectDownload(url: string): void {
  if (typeof document === 'undefined') return
  const a = document.createElement('a')
  a.href = url
  a.rel = 'noopener noreferrer'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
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
