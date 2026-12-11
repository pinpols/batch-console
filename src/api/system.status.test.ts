import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/api/client', () => ({
  get: vi.fn(),
}))

import { get } from '@/api/client'
import { getSystemStatus } from './system.status'

const mockedGet = vi.mocked(get)

describe('getSystemStatus', () => {
  beforeEach(() => {
    mockedGet.mockReset()
  })

  it('forwards tenantId, refresh and silent flags and returns full response', async () => {
    mockedGet.mockResolvedValueOnce({
      overallStatus: 'DEGRADED',
      checkedAt: '2026-12-11T00:00:00Z',
      cacheTtlSeconds: 15,
      maintenance: {
        enabled: true,
        active: false,
        readOnly: true,
        message: '窗口预告',
        etaAt: '2026-12-11T02:00:00Z',
        startsAt: '2026-12-11T01:00:00Z',
        affectedServices: ['orchestrator'],
        version: 3,
        updatedAt: '2026-12-11T00:00:00Z',
      },
      components: [
        {
          code: 'database',
          group: 'INFRASTRUCTURE',
          status: 'OPERATIONAL',
          checkedAt: '2026-12-11T00:00:00Z',
        },
      ],
      recentEvents: [
        {
          componentCode: 'database',
          fromStatus: 'DEGRADED',
          toStatus: 'OPERATIONAL',
          occurredAt: '2026-12-11T00:00:00Z',
        },
      ],
    })

    const result = await getSystemStatus({ tenantId: 'ta', refresh: true, silent: true })

    expect(mockedGet).toHaveBeenCalledWith(
      '/api/console/system/status',
      { tenantId: 'ta', refresh: true },
      { _silent: true },
    )
    expect(result.overallStatus).toBe('DEGRADED')
    expect(result.cacheTtlSeconds).toBe(15)
    expect(result.maintenance).toEqual({
      enabled: true,
      active: false,
      readOnly: true,
      message: '窗口预告',
      etaAt: '2026-12-11T02:00:00Z',
      startsAt: '2026-12-11T01:00:00Z',
      affectedServices: ['orchestrator'],
      version: 3,
      updatedAt: '2026-12-11T00:00:00Z',
    })
    expect(result.components).toHaveLength(1)
    expect(result.recentEvents).toHaveLength(1)
  })

  it('normalizes nullish payloads with safe defaults', async () => {
    mockedGet.mockResolvedValueOnce(null)

    const result = await getSystemStatus()

    expect(mockedGet).toHaveBeenCalledWith('/api/console/system/status', {}, undefined)
    expect(result.overallStatus).toBe('OPERATIONAL')
    expect(result.cacheTtlSeconds).toBe(10)
    expect(result.checkedAt).toBeTruthy()
    expect(result.maintenance).toEqual({
      enabled: false,
      active: false,
      readOnly: false,
      message: null,
      etaAt: null,
      startsAt: null,
      affectedServices: [],
      version: null,
      updatedAt: null,
    })
    expect(result.components).toEqual([])
    expect(result.recentEvents).toEqual([])
  })
})
