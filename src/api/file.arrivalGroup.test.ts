import { beforeEach, describe, expect, it, vi } from 'vitest'

const postMock = vi.hoisted(() => vi.fn())

vi.mock('@/api/client', () => ({
  apiClient: { get: vi.fn() },
  get: vi.fn(),
  post: postMock,
  del: vi.fn(),
}))

import { fileApi } from './file'

describe('fileApi.operateArrivalGroup', () => {
  beforeEach(() => {
    postMock.mockReset()
  })

  it('提交显式到达组人工处置动作与 bizDate 到统一动作接口', async () => {
    const receipt = {
      status: 'TRIGGERED',
      action: 'TRIGGER_NOW',
      fileGroupCode: 'grp-daily',
      bizDate: '2026-06-21',
      affectedFileCount: 1,
      launchStatus: 'LAUNCHED',
      triggerRequestId: 'req-1',
      workflowRunId: 42,
    }
    postMock.mockResolvedValueOnce(receipt)

    const payload = {
      tenantId: 'tenant-a',
      fileGroupCode: 'grp-daily',
      bizDate: '2026-06-21',
      action: 'TRIGGER_NOW' as const,
      reason: '人工确认触发',
    }
    const result = await fileApi.operateArrivalGroup(payload)

    expect(postMock).toHaveBeenCalledWith('/api/console/files/arrival-groups/action', payload)
    expect(result).toEqual(receipt)
  })
})
