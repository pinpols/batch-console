import { describe, expect, it } from 'vitest'
import { classifyApiKeyExpiry, summarizeApiKeyExpiry } from './apiKeyExpiry'

const NOW = Date.parse('2026-12-07T12:00:00Z')

describe('apiKeyExpiry', () => {
  it('区分已过期、24小时内、7天内临期、正常及已吊销密钥', () => {
    expect(classifyApiKeyExpiry('2026-12-05T12:00:00Z', false, NOW)).toEqual({
      state: 'expired',
      daysOverdue: 2,
    })
    expect(classifyApiKeyExpiry('2026-12-08T00:00:00Z', false, NOW)).toEqual({
      state: 'expiringToday',
    })
    expect(classifyApiKeyExpiry('2026-12-10T12:00:00Z', false, NOW)).toEqual({
      state: 'expiringSoon',
      daysLeft: 3,
    })
    expect(classifyApiKeyExpiry('2027-01-15T12:00:00Z', false, NOW)).toMatchObject({
      state: 'valid',
    })
    expect(classifyApiKeyExpiry('', false, NOW)).toEqual({ state: 'none' })
    expect(classifyApiKeyExpiry('2026-12-05T12:00:00Z', true, NOW)).toEqual({ state: 'none' })
  })

  it('汇总未吊销密钥中的已过期和临期数量', () => {
    const rows = [
      { id: 1, expiresAt: '2026-12-01T00:00:00Z', revokedAt: null },
      { id: 2, expiresAt: '2026-12-09T00:00:00Z', revokedAt: null },
      { id: 3, expiresAt: '2026-12-07T18:00:00Z', revokedAt: null },
      { id: 4, expiresAt: '2026-12-01T00:00:00Z', revokedAt: '2026-12-02T00:00:00Z' },
      { id: 5, expiresAt: '2027-06-01T00:00:00Z', revokedAt: null },
    ]
    const summary = summarizeApiKeyExpiry(rows, (r) => Boolean(r.revokedAt), NOW)
    expect(summary).toEqual({ expiredCount: 1, expiringSoonCount: 2 })
  })
})
