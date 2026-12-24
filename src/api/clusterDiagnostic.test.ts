import { beforeEach, describe, expect, it, vi } from 'vitest'

const getMock = vi.fn()

vi.mock('@/api/client', () => ({
  get: (...args: unknown[]) => getMock(...args),
}))

import { getStalePipelinesHealth, getStorageRetentionHealth } from './clusterDiagnostic'

describe('clusterDiagnostic 运维只读诊断接口', () => {
  beforeEach(() => {
    getMock.mockReset()
  })

  it('getStalePipelinesHealth 按需传递 tenantId 与 maxAgeSeconds', async () => {
    getMock.mockResolvedValue({ staleCount: 0, maxAgeSeconds: 86400, items: [], healthy: true })

    await getStalePipelinesHealth('ta')
    expect(getMock).toHaveBeenLastCalledWith(
      '/api/console/ops/cluster-diagnostic/stale-pipelines',
      {
        tenantId: 'ta',
      },
    )

    await getStalePipelinesHealth('ta', 3600)
    expect(getMock).toHaveBeenLastCalledWith(
      '/api/console/ops/cluster-diagnostic/stale-pipelines',
      {
        tenantId: 'ta',
        maxAgeSeconds: 3600,
      },
    )
  })

  it('getStorageRetentionHealth 传递 tenantId 请求存储与归档健康摘要', async () => {
    getMock.mockResolvedValue({ healthy: true })

    await getStorageRetentionHealth('ta')
    expect(getMock).toHaveBeenCalledWith('/api/console/ops/cluster-diagnostic/storage-retention', {
      tenantId: 'ta',
    })
  })
})
