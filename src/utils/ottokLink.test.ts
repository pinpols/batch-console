import { describe, expect, it } from 'vitest'
import { buildOttokDeepLink, detectClientOs } from './ottokLink'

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
  })

  it('ignores non-http server values and detects client OS', () => {
    expect(buildOttokDeepLink('open', { server: 'javascript:alert(1)' })).toBe('ottok://open')
    expect(detectClientOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')).toBe('macos')
    expect(detectClientOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows')
    expect(detectClientOs('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux')
  })
})
