import { describe, expect, it } from 'vitest'
import { notificationTenantMatches } from './mobileJobTarget'

describe('notificationTenantMatches', () => {
  it('仅允许缺省租户或与当前租户完全一致的字符串', () => {
    expect(notificationTenantMatches(undefined, 'tenant-a')).toBe(true)
    expect(notificationTenantMatches('tenant-a', 'tenant-a')).toBe(true)
    expect(notificationTenantMatches('tenant-b', 'tenant-a')).toBe(false)
    expect(notificationTenantMatches(['tenant-a'], 'tenant-a')).toBe(false)
    expect(notificationTenantMatches(null, 'tenant-a')).toBe(false)
    expect(notificationTenantMatches('', 'tenant-a')).toBe(false)
    expect(notificationTenantMatches(undefined, '')).toBe(false)
  })
})
