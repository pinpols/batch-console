import { describe, expect, it, vi } from 'vitest'

vi.mock('@/api/client', () => ({
  get: vi.fn(),
}))

import { get } from '@/api/client'
import { queryFileDispatchPage } from './filePipelineQuery'

const mockedGet = vi.mocked(get)

describe('queryFileDispatchPage (O2 服务端分页筛选)', () => {
  it('透传 dispatchStatus 与 receiptStatus 到后端分页接口，确保跨页待回执与 total 口径一致', async () => {
    mockedGet.mockResolvedValue({ items: [], total: 10, pageNo: 1, pageSize: 15 })

    const res = await queryFileDispatchPage({
      tenantId: 'tenant-a',
      pageNo: 1,
      pageSize: 15,
      dispatchStatus: 'SENT',
      receiptStatus: 'PENDING',
    })

    expect(res.total).toBe(10)
    expect(mockedGet).toHaveBeenCalledWith('/api/console/queries/file-dispatches', {
      tenantId: 'tenant-a',
      pageNo: 1,
      pageSize: 15,
      dispatchStatus: 'SENT',
      receiptStatus: 'PENDING',
    })
  })
})
