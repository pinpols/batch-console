import { describe, expect, it, vi } from 'vitest'
import {
  buildOttokDeepLink,
  detectClientArch,
  detectClientOs,
  getOttokDownloadUrl,
  launchOttokDeepLink,
  pickBestOttokAsset,
  resolveOttokDownload,
  triggerOttokDirectDownload,
} from './ottokLink'

describe('ottokLink', () => {
  it('builds safe ottok:// deep links with context params', () => {
    expect(
      buildOttokDeepLink('upload', {
        server: 'https://batch.internal:8443/',
        channelCode: 'SFTP_01',
      }),
    ).toBe('ottok://upload?server=https%3A%2F%2Fbatch.internal%3A8443&channelCode=SFTP_01')

    expect(
      buildOttokDeepLink('errors', {
        server: 'http://localhost:8080',
        fileId: 1024,
      }),
    ).toBe('ottok://errors?server=http%3A%2F%2Flocalhost%3A8080&fileId=1024')

    expect(
      buildOttokDeepLink('template', {
        server: 'https://batch.internal',
        templateCode: 'TPL_PAY_01',
      }),
    ).toBe('ottok://template?server=https%3A%2F%2Fbatch.internal&templateCode=TPL_PAY_01')
  })

  it('ignores non-http server values and detects client OS and arch', async () => {
    expect(buildOttokDeepLink('open', { server: 'javascript:alert(1)' })).toBe('ottok://open')
    expect(detectClientOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')).toBe('macos')
    expect(detectClientOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows')
    expect(detectClientOs('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux')
    expect(await detectClientArch('Mozilla/5.0 (Macintosh; arm64)')).toBe('arm64')
    expect(await detectClientArch('Mozilla/5.0 (X11; Linux x86_64)')).toBe('x64')
    expect(getOttokDownloadUrl()).toContain('github.com/pinpols/batch-toolkit/releases')

    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)',
      userAgentData: {
        getHighEntropyValues: vi.fn(async () => ({ architecture: 'arm' })),
      },
    })
    try {
      expect(await detectClientArch()).toBe('arm64')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('picks the best release asset per OS and architecture with safe fallbacks', () => {
    const assets = [
      { name: 'OttoK_0.1.0_x64.dmg', browser_download_url: 'https://dl/OttoK_0.1.0_x64.dmg' },
      {
        name: 'OttoK_0.1.0_aarch64.dmg',
        browser_download_url: 'https://dl/OttoK_0.1.0_aarch64.dmg',
      },
      {
        name: 'OttoK_0.1.0_x64-setup.exe',
        browser_download_url: 'https://dl/OttoK_0.1.0_x64-setup.exe',
      },
      {
        name: 'OttoK_0.1.0_amd64.AppImage',
        browser_download_url: 'https://dl/OttoK_0.1.0_amd64.AppImage',
      },
      { name: 'bad.dmg', browser_download_url: 'http://insecure/bad.dmg' },
    ]
    expect(pickBestOttokAsset(assets, 'macos', 'arm64')?.name).toBe('OttoK_0.1.0_aarch64.dmg')
    expect(pickBestOttokAsset(assets, 'macos', 'x64')?.name).toBe('OttoK_0.1.0_x64.dmg')
    expect(pickBestOttokAsset(assets, 'windows', 'x64')?.name).toBe('OttoK_0.1.0_x64-setup.exe')
    expect(pickBestOttokAsset(assets, 'linux', 'x64')?.name).toBe('OttoK_0.1.0_amd64.AppImage')
    expect(
      pickBestOttokAsset([{ name: 'x.dmg', browser_download_url: 'http://bad' }], 'macos'),
    ).toBeNull()
    expect(
      pickBestOttokAsset(
        [{ name: 'OttoK_universal.dmg', browser_download_url: 'https://dl/u.dmg' }],
        'macos',
        'x64',
      )?.name,
    ).toBe('OttoK_universal.dmg')
    expect(
      pickBestOttokAsset(
        [{ name: 'OttoK.msi', browser_download_url: 'https://dl/OttoK.msi' }],
        'windows',
      )?.name,
    ).toBe('OttoK.msi')
    expect(
      pickBestOttokAsset(
        [{ name: 'OttoK.deb', browser_download_url: 'https://dl/OttoK.deb' }],
        'linux',
      )?.name,
    ).toBe('OttoK.deb')
  })

  it('resolves direct installer URL from latest release API and falls back cleanly on error', async () => {
    const okFetcher = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        tag_name: 'v0.1.0',
        assets: [
          {
            name: 'OttoK_0.1.0_x64.dmg',
            browser_download_url:
              'https://github.com/pinpols/batch-toolkit/releases/download/v0.1.0/OttoK_0.1.0_x64.dmg',
          },
        ],
      }),
    })) as unknown as typeof fetch

    const direct = await resolveOttokDownload('macos', { arch: 'arm64', fetcher: okFetcher })
    expect(direct.isDirect).toBe(true)
    expect(direct.assetName).toBe('OttoK_0.1.0_x64.dmg')
    expect(direct.version).toBe('v0.1.0')

    const failFetcher = vi.fn(async () => ({ ok: false, status: 404 })) as unknown as typeof fetch
    const fallback = await resolveOttokDownload('macos', { arch: 'arm64', fetcher: failFetcher })
    expect(fallback.isDirect).toBe(false)
    expect(fallback.url).toBe(getOttokDownloadUrl())

    const throwFetcher = vi.fn(async () => {
      throw new Error('network error')
    }) as unknown as typeof fetch
    const errFallback = await resolveOttokDownload('linux', { arch: 'x64', fetcher: throwFetcher })
    expect(errFallback.isDirect).toBe(false)
  })

  it('launches ottok:// deep link and triggers direct download via hidden anchor click', () => {
    const click = vi.fn()
    const anchor = { href: '', rel: '', style: { display: '' }, click }
    const appendChild = vi.fn()
    const removeChild = vi.fn()
    vi.stubGlobal('document', {
      createElement: vi.fn(() => anchor),
      body: { appendChild, removeChild },
    })
    try {
      const url = launchOttokDeepLink('open', { server: 'https://batch.internal' })
      expect(url).toBe('ottok://open?server=https%3A%2F%2Fbatch.internal')
      expect(anchor.href).toBe(url)
      expect(appendChild).toHaveBeenCalledWith(anchor)
      expect(click).toHaveBeenCalledTimes(1)
      expect(removeChild).toHaveBeenCalledWith(anchor)

      triggerOttokDirectDownload('https://dl/OttoK.dmg')
      expect(anchor.href).toBe('https://dl/OttoK.dmg')
      expect(anchor.rel).toBe('noopener noreferrer')
      expect(click).toHaveBeenCalledTimes(2)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
