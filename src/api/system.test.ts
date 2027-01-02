import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./client', () => ({
  get: vi.fn(),
  patch: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
}))

vi.mock('./adapters', () => ({ fetchAllPageItems: vi.fn() }))

import { fetchAllPageItems } from './adapters'
import { post } from './client'
import { listFileChannels, previewFileTemplateName } from './system'

const mockedFetchAllPageItems = vi.mocked(fetchAllPageItems)
const mockedPost = vi.mocked(post)

describe('previewFileTemplateName', () => {
  beforeEach(() => mockedPost.mockReset())

  it('uses the backend naming preview endpoint', async () => {
    mockedPost.mockResolvedValue({ fileName: 'PAYMENT_20260927_001.csv' })
    const body = {
      tenantId: 'tenant-a',
      namingRule: '${bizType}_${bizDate}_${batchNo}',
      fileFormatType: 'DELIMITED',
      bizType: 'PAYMENT',
      bizDate: '2026-09-27',
      batchNo: '001',
    }

    await expect(previewFileTemplateName(body)).resolves.toEqual({
      fileName: 'PAYMENT_20260927_001.csv',
    })
    expect(mockedPost).toHaveBeenCalledWith('/api/console/file-templates/naming-preview', body)
  })
})

describe('listFileChannels', () => {
  beforeEach(() => mockedFetchAllPageItems.mockReset())

  it('returns backend camelCase channel rows directly without client key remapping', async () => {
    const rows = [
      {
        id: 11,
        tenantId: 'tenant-a',
        channelCode: 'SFTP_MAIN',
        channelName: 'Main SFTP',
        channelType: 'SFTP',
        enabled: true,
      },
    ]
    mockedFetchAllPageItems.mockResolvedValue(rows as never)

    const result = await listFileChannels('tenant-a')

    expect(mockedFetchAllPageItems).toHaveBeenCalledWith('/api/console/file-channels', {
      tenantId: 'tenant-a',
    })
    expect(result).toBe(rows)
  })
})
