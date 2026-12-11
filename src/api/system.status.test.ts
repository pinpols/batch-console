import { describe, expect, it, vi } from 'vitest'
import { get } from './client'
import { getSystemStatus } from './system.status'

vi.mock('./client', () => ({ get: vi.fn() }))

describe('getSystemStatus', () => {
  it('向聚合接口发送租户和刷新参数并保持计划维护未生效', async () => {
    const checkedAt = '2026-12-01T10:00:00Z'
    vi.mocked(get).mockResolvedValueOnce({
      overallStatus: 'DEGRADED',
      checkedAt,
      cacheTtlSeconds: 5,
      maintenance: { enabled: true, active: false, affectedServices: ['database'], version: 3 },
      components: [{ code: 'database', status: 'DEGRADED' }],
      recentEvents: [{ componentCode: 'database', toStatus: 'DEGRADED' }],
    })

    const status = await getSystemStatus({ tenantId: 'tenant-a', refresh: true, silent: true })

    expect(get).toHaveBeenLastCalledWith(
      '/api/console/system/status',
      { tenantId: 'tenant-a', refresh: true },
      { _silent: true },
    )
    expect(status).toMatchObject({
      overallStatus: 'DEGRADED',
      checkedAt,
      cacheTtlSeconds: 5,
      maintenance: { enabled: true, active: false, affectedServices: ['database'], version: 3 },
      components: [{ code: 'database', status: 'DEGRADED' }],
      recentEvents: [{ componentCode: 'database', toStatus: 'DEGRADED' }],
    })
  })

  it('兼容缺少可选段落的响应并省略未指定的请求参数', async () => {
    vi.mocked(get).mockResolvedValueOnce(null)

    const status = await getSystemStatus()

    expect(get).toHaveBeenLastCalledWith('/api/console/system/status', {}, undefined)
    expect(status).toMatchObject({
      maintenance: { enabled: false, active: false, affectedServices: [], version: null },
      components: [],
      recentEvents: [],
    })
  })
})
