import { describe, expect, it } from 'vitest'
import {
  offlineStatusRedirect,
  permissionFallback,
  sanitizeRecoveryRedirect,
} from './permissionFallback'

describe('permission fallback', () => {
  it('does not redirect to the protected homepage when the profile or homepage access is missing', () => {
    expect(permissionFallback(false, true, true)).toBe('/system/me')
    expect(permissionFallback(true, false, true)).toBe('/system/me')
    expect(permissionFallback(true, true, false)).toBe('/system/me')
    expect(permissionFallback(true, true, true)).toBe('/')
  })
})

describe('offline status fallback', () => {
  it('redirects desktop and mobile routes to their respective status pages when backend is unreachable', () => {
    expect(offlineStatusRedirect('/ops/summary', '/ops/summary?tab=daily')).toEqual({
      path: '/system/status',
      query: { offline: '1', redirect: '/ops/summary?tab=daily' },
    })
    expect(offlineStatusRedirect('/', '/')).toEqual({
      path: '/system/status',
      query: { offline: '1' },
    })
    expect(offlineStatusRedirect('/m/account', '/m/account?tab=profile')).toEqual({
      path: '/m/system/status',
      query: { offline: '1', redirect: '/m/account?tab=profile' },
    })
    expect(offlineStatusRedirect('/m/ops/summary', '/m/ops/summary')).toEqual({
      path: '/m/system/status',
      query: { offline: '1' },
    })
    expect(offlineStatusRedirect('/system/status', '/system/status?offline=1')).toBeNull()
    expect(offlineStatusRedirect('/m/system/status', '/m/system/status?offline=1')).toBeNull()
    expect(offlineStatusRedirect('/maintenance', '/maintenance')).toBeNull()
    expect(offlineStatusRedirect('/login', '/login')).toBeNull()
  })

  it('sanitizes recovery redirect targets against open redirects and loops', () => {
    expect(sanitizeRecoveryRedirect('/jobs/definitions?page=2')).toBe('/jobs/definitions?page=2')
    expect(sanitizeRecoveryRedirect('/m/ops/summary')).toBe('/m/ops/summary')
    expect(sanitizeRecoveryRedirect('https://evil.example/phish')).toBe('/')
    expect(sanitizeRecoveryRedirect('//evil.example')).toBe('/')
    expect(sanitizeRecoveryRedirect('/system/status?offline=1')).toBe('/')
    expect(sanitizeRecoveryRedirect('/m/system/status?offline=1')).toBe('/')
    expect(sanitizeRecoveryRedirect('/login')).toBe('/')
    expect(sanitizeRecoveryRedirect(undefined)).toBe('/')
  })
})
