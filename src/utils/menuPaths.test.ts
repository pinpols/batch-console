import { describe, expect, it } from 'vitest'
import { canonicalMenuPath, collectCanonicalMenuPaths } from '@/utils/menuPaths'

describe('canonicalMenuPath & collectCanonicalMenuPaths', () => {
  it('strips both query strings and hash fragments while preserving fallback for bare query/hash', () => {
    expect(canonicalMenuPath('/approvals?tab=catch-up')).toBe('/approvals')
    expect(canonicalMenuPath('/approvals#pending')).toBe('/approvals')
    expect(canonicalMenuPath('/approvals?tab=catch-up#pending')).toBe('/approvals')
    expect(canonicalMenuPath('/monitor/job-instances')).toBe('/monitor/job-instances')
    expect(canonicalMenuPath('?tab=only')).toBe('?tab=only')
    expect(canonicalMenuPath('#only-hash')).toBe('#only-hash')
  })

  it('flattens menu groups into canonical path set and supports optional item filtering', () => {
    const groups = [
      {
        children: [
          { path: '/ops/summary', hidden: false },
          { path: '/approvals?tab=catch-up', hidden: false },
          { path: '/observability/outbox#retry', hidden: true },
        ],
      },
      {
        children: [
          { path: '/approvals#section', hidden: true },
          { path: '/monitor/job-instances?status=FAILED#top', hidden: false },
        ],
      },
    ]

    expect(Array.from(collectCanonicalMenuPaths(groups)).sort()).toEqual([
      '/approvals',
      '/monitor/job-instances',
      '/observability/outbox',
      '/ops/summary',
    ])

    expect(Array.from(collectCanonicalMenuPaths(groups, (item) => item.hidden)).sort()).toEqual([
      '/approvals',
      '/observability/outbox',
    ])
  })
})
