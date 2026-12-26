import { describe, expect, it, vi } from 'vitest'
import {
  buildOttokDeepLink,
  detectClientOs,
  getOttokDownloadUrl,
  launchOttokDeepLink,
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

  it('ignores non-http server values and detects client OS', () => {
    expect(buildOttokDeepLink('open', { server: 'javascript:alert(1)' })).toBe('ottok://open')
    expect(detectClientOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')).toBe('macos')
    expect(detectClientOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows')
    expect(detectClientOs('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux')
    expect(getOttokDownloadUrl()).toContain('github.com/pinpols/batch-toolkit/releases')
  })

  it('launches ottok:// deep link via hidden anchor click', () => {
    const click = vi.fn()
    const anchor = { href: '', style: { display: '' }, click }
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
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
