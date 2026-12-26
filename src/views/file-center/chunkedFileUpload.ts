import { fileApi } from '@/api/file'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { safeParseJson } from '@/utils/safeJson'

/** 大于等于 5 MB 自动启用分片上传与断点续传；小文件保持单次上传以减少往返。 */
export const CHUNK_UPLOAD_THRESHOLD_BYTES = 5 * 1024 * 1024
export const DEFAULT_CHUNK_SIZE_BYTES = 5 * 1024 * 1024
export const CHUNK_UPLOAD_CONCURRENCY = 3
export const CHUNK_MAX_RETRIES = 2
export const CHECKPOINT_TTL_MS = 24 * 60 * 60 * 1000
export const CHECKPOINT_SCHEMA_VERSION = 2

export type ChunkUploadPhase =
  'idle' | 'creating' | 'transferring' | 'merging' | 'confirming' | 'verifying' | 'paused'

export interface UploadBindingSnapshot {
  calendarCode: string
  workflowDefinitionId: number | null
  fileGroupCode: string
  bizDate: string
  requiredFileNames: string[]
  bundleTemplateCode: string
}

export interface UploadCheckpoint {
  schemaVersion: typeof CHECKPOINT_SCHEMA_VERSION
  fileId: number
  tenantId: string
  fileName: string
  fileSize: number
  lastModified: number
  chunkSize: number
  totalChunks: number
  bindingSnapshot: UploadBindingSnapshot | null
  updatedAt: number
}

export interface ChunkUploadProgress {
  uploadedBytes: number
  totalBytes: number
  completedChunks: number
  totalChunks: number
  percent: number
}

export class ChunkUploadPausedError extends Error {
  constructor() {
    super('chunked upload paused')
    this.name = 'ChunkUploadPausedError'
  }
}

export function shouldUseChunkedUpload(
  fileSize: number,
  threshold = CHUNK_UPLOAD_THRESHOLD_BYTES,
): boolean {
  return Number.isFinite(fileSize) && fileSize >= threshold
}

export function normalizeRequiredFileNames(names?: readonly string[] | null): string[] {
  if (!Array.isArray(names)) return []
  const unique = new Set<string>()
  for (const raw of names) {
    const trimmed = String(raw ?? '').trim()
    if (trimmed) unique.add(trimmed)
  }
  return Array.from(unique).sort()
}

export function createUploadBindingSnapshot(params: {
  calendarCode?: string | null
  workflowDefinitionId?: number | null
  fileGroupCode?: string | null
  bizDate?: string | null
  requiredFileNames?: readonly string[] | null
  bundleTemplateCode?: string | null
}): UploadBindingSnapshot {
  return {
    calendarCode: (params.calendarCode ?? '').trim(),
    workflowDefinitionId:
      typeof params.workflowDefinitionId === 'number' &&
      Number.isFinite(params.workflowDefinitionId)
        ? params.workflowDefinitionId
        : null,
    fileGroupCode: (params.fileGroupCode ?? '').trim(),
    bizDate: (params.bizDate ?? '').trim(),
    requiredFileNames: normalizeRequiredFileNames(params.requiredFileNames),
    bundleTemplateCode: (params.bundleTemplateCode ?? '').trim(),
  }
}

export function serializeUploadBindingSnapshot(binding?: UploadBindingSnapshot | null): string {
  if (!binding) return 'plain'
  const normalized = createUploadBindingSnapshot(binding)
  return JSON.stringify(normalized)
}

export function areUploadBindingSnapshotsEqual(
  a?: UploadBindingSnapshot | null,
  b?: UploadBindingSnapshot | null,
): boolean {
  return serializeUploadBindingSnapshot(a) === serializeUploadBindingSnapshot(b)
}

export function buildUploadFingerprint(params: {
  tenantId: string
  channelCode: string
  targetKey: string
  bizDate?: string
  binding?: UploadBindingSnapshot | null
  file: Pick<File, 'name' | 'size' | 'lastModified'>
}): string {
  const { tenantId, channelCode, targetKey, bizDate, binding, file } = params
  return [
    `v${CHECKPOINT_SCHEMA_VERSION}`,
    tenantId,
    channelCode,
    targetKey || 'plain',
    bizDate || '',
    serializeUploadBindingSnapshot(binding),
    file.name,
    String(file.size),
    String(file.lastModified),
  ].join('|')
}

function isValidBindingSnapshot(value: unknown): value is UploadBindingSnapshot | null {
  if (value === null) return true
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const rec = value as Record<string, unknown>
  return (
    typeof rec.calendarCode === 'string' &&
    (rec.workflowDefinitionId === null || typeof rec.workflowDefinitionId === 'number') &&
    typeof rec.fileGroupCode === 'string' &&
    typeof rec.bizDate === 'string' &&
    Array.isArray(rec.requiredFileNames) &&
    rec.requiredFileNames.every((item) => typeof item === 'string') &&
    typeof rec.bundleTemplateCode === 'string'
  )
}

function checkpointStorageKey(fingerprint: string): string {
  return `${STORAGE_KEYS.fileUploadCheckpointPrefix}${fingerprint}`
}

export function readUploadCheckpoint(
  fingerprint: string,
  now = Date.now(),
): UploadCheckpoint | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(checkpointStorageKey(fingerprint))
    if (!raw) return null
    const parsed = safeParseJson(raw) as Partial<UploadCheckpoint> | null
    if (
      !parsed ||
      parsed.schemaVersion !== CHECKPOINT_SCHEMA_VERSION ||
      typeof parsed.fileId !== 'number' ||
      !Number.isSafeInteger(parsed.fileId) ||
      parsed.fileId <= 0 ||
      typeof parsed.tenantId !== 'string' ||
      !parsed.tenantId ||
      typeof parsed.chunkSize !== 'number' ||
      parsed.chunkSize <= 0 ||
      typeof parsed.totalChunks !== 'number' ||
      parsed.totalChunks <= 0 ||
      typeof parsed.updatedAt !== 'number' ||
      !isValidBindingSnapshot(parsed.bindingSnapshot)
    ) {
      localStorage.removeItem(checkpointStorageKey(fingerprint))
      return null
    }
    if (now - parsed.updatedAt > CHECKPOINT_TTL_MS) {
      localStorage.removeItem(checkpointStorageKey(fingerprint))
      return null
    }
    return parsed as UploadCheckpoint
  } catch {
    return null
  }
}

export function saveUploadCheckpoint(fingerprint: string, checkpoint: UploadCheckpoint): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(checkpointStorageKey(fingerprint), JSON.stringify(checkpoint))
  } catch {
    // 存储配额满或隐私模式禁用时静默降级，不阻断上传。
  }
}

export function clearUploadCheckpoint(fingerprint: string): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.removeItem(checkpointStorageKey(fingerprint))
  } catch {
    // 忽略清理异常
  }
}

export interface ChunkUploadClient {
  listUploadedChunks: typeof fileApi.listUploadedChunks
  uploadChunk: typeof fileApi.uploadChunk
  completeChunks: typeof fileApi.completeChunks
}

export interface ChunkedUploadOptions {
  file: File
  fileId: number
  tenantId: string
  chunkSize?: number
  concurrency?: number
  maxRetries?: number
  resumeFromServer?: boolean
  signal?: AbortSignal
  createIdempotencyKey: () => string
  onProgress?: (progress: ChunkUploadProgress) => void
  onMerging?: () => void
  client?: ChunkUploadClient
}

function isAbortLikeError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true
  if (error instanceof ChunkUploadPausedError) return true
  if (error && typeof error === 'object') {
    const rec = error as { name?: unknown; code?: unknown }
    if (rec.name === 'AbortError' || rec.name === 'CanceledError' || rec.code === 'ERR_CANCELED') {
      return true
    }
  }
  return false
}

function chunkByteSize(fileSize: number, chunkIndex: number, chunkSize: number): number {
  const start = chunkIndex * chunkSize
  const end = Math.min(fileSize, start + chunkSize)
  return Math.max(0, end - start)
}

async function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return
  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ChunkUploadPausedError())
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      reject(new ChunkUploadPausedError())
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * 执行大文件分片上传与断点续传：
 * 1. 可选向服务端查询已落盘分片列表并精准跳过；
 * 2. 按并发池并发上传剩余分片，单分片失败自动指数退避重试；
 * 3. 支持通过 AbortSignal 随时暂停并保留断点；
 * 4. 全部分片落盘后调用服务端合并接口落盘最终对象。
 */
export async function uploadFileInChunks(options: ChunkedUploadOptions): Promise<void> {
  const {
    file,
    fileId,
    tenantId,
    chunkSize = DEFAULT_CHUNK_SIZE_BYTES,
    concurrency = CHUNK_UPLOAD_CONCURRENCY,
    maxRetries = CHUNK_MAX_RETRIES,
    resumeFromServer = false,
    signal,
    createIdempotencyKey,
    onProgress,
    onMerging,
    client = fileApi,
  } = options

  const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize))
  const completedSet = new Set<number>()

  if (resumeFromServer) {
    const status = await client.listUploadedChunks(fileId, tenantId)
    for (const idx of status.uploadedChunks ?? []) {
      if (Number.isInteger(idx) && idx >= 0 && idx < totalChunks) {
        completedSet.add(idx)
      }
    }
  }

  const inflightLoaded = new Map<number, number>()
  const emitProgress = () => {
    if (!onProgress) return
    let uploadedBytes = 0
    for (const idx of completedSet) {
      uploadedBytes += chunkByteSize(file.size, idx, chunkSize)
    }
    for (const bytes of inflightLoaded.values()) {
      uploadedBytes += bytes
    }
    const clamped = Math.min(file.size, uploadedBytes)
    const percent = file.size > 0 ? Math.min(100, Math.round((clamped / file.size) * 100)) : 100
    onProgress({
      uploadedBytes: clamped,
      totalBytes: file.size,
      completedChunks: completedSet.size,
      totalChunks,
      percent,
    })
  }
  emitProgress()

  const pendingIndices: number[] = []
  for (let i = 0; i < totalChunks; i++) {
    if (!completedSet.has(i)) pendingIndices.push(i)
  }

  let cursor = 0
  let firstError: unknown = null

  const uploadSingleWithRetry = async (chunkIndex: number) => {
    const start = chunkIndex * chunkSize
    const end = Math.min(file.size, start + chunkSize)
    const slice = file.slice(start, end)
    const expectedBytes = end - start

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (signal?.aborted) throw new ChunkUploadPausedError()
      try {
        await client.uploadChunk(
          fileId,
          chunkIndex,
          totalChunks,
          tenantId,
          slice,
          createIdempotencyKey(),
          {
            signal,
            onProgress: (loaded) => {
              inflightLoaded.set(chunkIndex, Math.min(expectedBytes, loaded))
              emitProgress()
            },
          },
        )
        inflightLoaded.delete(chunkIndex)
        completedSet.add(chunkIndex)
        emitProgress()
        return
      } catch (error) {
        inflightLoaded.delete(chunkIndex)
        emitProgress()
        if (isAbortLikeError(error, signal)) {
          throw new ChunkUploadPausedError()
        }
        if (attempt >= maxRetries) {
          throw error
        }
        await waitWithAbort(300 * (attempt + 1), signal)
      }
    }
  }

  const workerCount = Math.min(Math.max(1, concurrency), Math.max(1, pendingIndices.length))
  const workers = Array.from({ length: workerCount }, async () => {
    while (firstError === null) {
      if (signal?.aborted) {
        firstError = new ChunkUploadPausedError()
        return
      }
      const nextPos = cursor++
      if (nextPos >= pendingIndices.length) return
      const chunkIndex = pendingIndices[nextPos]
      if (chunkIndex === undefined) return
      try {
        await uploadSingleWithRetry(chunkIndex)
      } catch (error) {
        firstError = isAbortLikeError(error, signal) ? new ChunkUploadPausedError() : error
        return
      }
    }
  })

  await Promise.all(workers)
  if (firstError !== null) throw firstError
  if (signal?.aborted) throw new ChunkUploadPausedError()

  onMerging?.()
  await client.completeChunks(
    fileId,
    tenantId,
    {
      totalChunks,
      contentType: file.type || 'application/octet-stream',
    },
    createIdempotencyKey(),
  )
}
