// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CHECKPOINT_SCHEMA_VERSION,
  CHECKPOINT_TTL_MS,
  ChunkUploadPausedError,
  buildUploadFingerprint,
  clearUploadCheckpoint,
  createUploadBindingSnapshot,
  readUploadCheckpoint,
  saveUploadCheckpoint,
  uploadFileInChunks,
  type ChunkUploadClient,
  type ChunkUploadProgress,
} from './chunkedFileUpload'

function makeFile(size: number, name = 'orders.csv'): File {
  return new File([new Uint8Array(size)], name, {
    type: 'text/csv',
    lastModified: 1_700_000_000_000,
  })
}

describe('chunkedFileUpload', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('断点续传时跳过服务端已落盘的分片，只上传缺失分片并触发合并', async () => {
    const file = makeFile(10)
    const uploadedIndices: number[] = []
    const client: ChunkUploadClient = {
      listUploadedChunks: vi.fn().mockResolvedValue({ fileId: 99, uploadedChunks: [0, 2] }),
      uploadChunk: vi.fn(async (_fileId, chunkIndex) => {
        uploadedIndices.push(chunkIndex)
        return { fileId: 99, chunkIndex, size: 4, status: 'CHUNK_UPLOADED' }
      }),
      completeChunks: vi.fn().mockResolvedValue({ status: 'UPLOADED' }),
    }
    const progressSnapshots: ChunkUploadProgress[] = []

    await uploadFileInChunks({
      file,
      fileId: 99,
      tenantId: 'tenant-a',
      chunkSize: 4,
      concurrency: 2,
      resumeFromServer: true,
      createIdempotencyKey: () => 'idem-key',
      onProgress: (p) => progressSnapshots.push(p),
      client,
    })

    expect(client.listUploadedChunks).toHaveBeenCalledWith(99, 'tenant-a')
    expect(uploadedIndices).toEqual([1])
    expect(client.completeChunks).toHaveBeenCalledWith(
      99,
      'tenant-a',
      { totalChunks: 3, contentType: 'text/csv' },
      'idem-key',
    )
    expect(progressSnapshots.at(-1)).toEqual({
      uploadedBytes: 10,
      totalBytes: 10,
      completedChunks: 3,
      totalChunks: 3,
      percent: 100,
    })
  })

  it('单分片临时失败时自动重试并最终合并成功', async () => {
    const file = makeFile(8)
    let attemptsOnZero = 0
    const client: ChunkUploadClient = {
      listUploadedChunks: vi.fn(),
      uploadChunk: vi.fn(async (_fileId, chunkIndex) => {
        if (chunkIndex === 0 && attemptsOnZero++ === 0) {
          throw new Error('transient network error')
        }
        return { fileId: 7, chunkIndex, size: 4, status: 'CHUNK_UPLOADED' }
      }),
      completeChunks: vi.fn().mockResolvedValue({ status: 'UPLOADED' }),
    }

    await uploadFileInChunks({
      file,
      fileId: 7,
      tenantId: 'tenant-a',
      chunkSize: 4,
      concurrency: 1,
      maxRetries: 1,
      createIdempotencyKey: () => 'idem-retry',
      client,
    })

    expect(attemptsOnZero).toBe(2)
    expect(client.completeChunks).toHaveBeenCalledOnce()
  })

  it('通过 AbortSignal 暂停时抛出 ChunkUploadPausedError 且不触发合并', async () => {
    const file = makeFile(12)
    const controller = new AbortController()
    const client: ChunkUploadClient = {
      listUploadedChunks: vi.fn(),
      uploadChunk: vi.fn(async (_fileId, chunkIndex) => {
        if (chunkIndex === 0) {
          controller.abort()
          throw new DOMException('Aborted', 'AbortError')
        }
        return { fileId: 8, chunkIndex, size: 4, status: 'CHUNK_UPLOADED' }
      }),
      completeChunks: vi.fn(),
    }

    await expect(
      uploadFileInChunks({
        file,
        fileId: 8,
        tenantId: 'tenant-a',
        chunkSize: 4,
        concurrency: 1,
        signal: controller.signal,
        createIdempotencyKey: () => 'idem-pause',
        client,
      }),
    ).rejects.toBeInstanceOf(ChunkUploadPausedError)
    expect(client.completeChunks).not.toHaveBeenCalled()
  })

  it('本地检查点支持版本化读写、过期清理、旧版拒绝与显式清除', () => {
    const file = makeFile(1024)
    const bindingA = createUploadBindingSnapshot({
      calendarCode: 'CAL_CN',
      workflowDefinitionId: 10,
      fileGroupCode: 'GRP_DAILY',
      bizDate: '2026-12-26',
      requiredFileNames: ['orders.csv', 'summary.csv'],
      bundleTemplateCode: 'TPL_A',
    })
    const bindingSameOrderDiff = createUploadBindingSnapshot({
      calendarCode: 'CAL_CN',
      workflowDefinitionId: 10,
      fileGroupCode: 'GRP_DAILY',
      bizDate: '2026-12-26',
      requiredFileNames: [' summary.csv ', 'orders.csv', 'orders.csv'],
      bundleTemplateCode: 'TPL_A',
    })
    const bindingTemplateB = createUploadBindingSnapshot({
      ...bindingA,
      bundleTemplateCode: 'TPL_B',
    })
    const bindingFilesChanged = createUploadBindingSnapshot({
      ...bindingA,
      requiredFileNames: ['orders.csv'],
    })

    const fp = buildUploadFingerprint({
      tenantId: 'tenant-a',
      channelCode: 'inbound',
      targetKey: 'CAL_CN:10:GRP_DAILY',
      bizDate: '2026-12-26',
      binding: bindingA,
      file,
    })
    const fpSame = buildUploadFingerprint({
      tenantId: 'tenant-a',
      channelCode: 'inbound',
      targetKey: 'CAL_CN:10:GRP_DAILY',
      bizDate: '2026-12-26',
      binding: bindingSameOrderDiff,
      file,
    })
    const fpTemplateB = buildUploadFingerprint({
      tenantId: 'tenant-a',
      channelCode: 'inbound',
      targetKey: 'CAL_CN:10:GRP_DAILY',
      bizDate: '2026-12-26',
      binding: bindingTemplateB,
      file,
    })
    const fpFilesChanged = buildUploadFingerprint({
      tenantId: 'tenant-a',
      channelCode: 'inbound',
      targetKey: 'CAL_CN:10:GRP_DAILY',
      bizDate: '2026-12-26',
      binding: bindingFilesChanged,
      file,
    })
    expect(fp).toBe(fpSame)
    expect(fp).not.toBe(fpTemplateB)
    expect(fp).not.toBe(fpFilesChanged)

    const now = 1_700_000_000_000
    saveUploadCheckpoint(fp, {
      schemaVersion: CHECKPOINT_SCHEMA_VERSION,
      fileId: 123,
      tenantId: 'tenant-a',
      fileName: 'orders.csv',
      fileSize: 1024,
      lastModified: file.lastModified,
      chunkSize: 512,
      totalChunks: 2,
      bindingSnapshot: bindingA,
      updatedAt: now,
    })

    expect(readUploadCheckpoint(fp, now + 1000)?.fileId).toBe(123)
    expect(readUploadCheckpoint(fp, now + CHECKPOINT_TTL_MS + 1)).toBeNull()

    // 缺少 schemaVersion 或 bindingSnapshot 的旧版 v1 检查点必须被拒绝并清理
    localStorage.setItem(
      `batch_console:file_upload_checkpoint:${fp}`,
      JSON.stringify({
        fileId: 999,
        tenantId: 'tenant-a',
        fileName: 'orders.csv',
        fileSize: 1024,
        lastModified: file.lastModified,
        chunkSize: 512,
        totalChunks: 2,
        updatedAt: now,
      }),
    )
    expect(readUploadCheckpoint(fp, now + 1000)).toBeNull()

    saveUploadCheckpoint(fp, {
      schemaVersion: CHECKPOINT_SCHEMA_VERSION,
      fileId: 124,
      tenantId: 'tenant-a',
      fileName: 'orders.csv',
      fileSize: 1024,
      lastModified: file.lastModified,
      chunkSize: 512,
      totalChunks: 2,
      bindingSnapshot: bindingA,
      updatedAt: now,
    })
    clearUploadCheckpoint(fp)
    expect(readUploadCheckpoint(fp, now + 1000)).toBeNull()
  })
})
