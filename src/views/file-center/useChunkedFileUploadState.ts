import { computed, onScopeDispose, ref, watch, type Ref } from 'vue'
import { fileApi } from '@/api/file'
import {
  ChunkUploadPausedError,
  DEFAULT_CHUNK_SIZE_BYTES,
  buildUploadFingerprint,
  clearUploadCheckpoint,
  readUploadCheckpoint,
  saveUploadCheckpoint,
  shouldUseChunkedUpload,
  uploadFileInChunks,
  type ChunkUploadProgress,
  type UploadCheckpoint,
} from './chunkedFileUpload'

export interface ChunkedUploadStateSources {
  tenantId: Ref<string>
  channelCode: Ref<string>
  targetKey: Ref<string>
  bizDate: Ref<string>
  file: Ref<File | null>
}

function isNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const status = (error as { response?: { status?: number } }).response?.status
  return status === 404
}

export function useChunkedFileUploadState(sources: ChunkedUploadStateSources) {
  const checkpoint = ref<UploadCheckpoint | null>(null)
  const progress = ref<ChunkUploadProgress | null>(null)
  const paused = ref(false)
  let activeController: AbortController | null = null

  onScopeDispose(() => {
    activeController?.abort()
    activeController = null
  })

  const fingerprint = computed(() => {
    const file = sources.file.value
    if (!file || !sources.tenantId.value || !sources.channelCode.value) return ''
    return buildUploadFingerprint({
      tenantId: sources.tenantId.value,
      channelCode: sources.channelCode.value,
      targetKey: sources.targetKey.value,
      bizDate: sources.bizDate.value,
      file,
    })
  })

  watch(
    fingerprint,
    (fp) => {
      paused.value = false
      progress.value = null
      checkpoint.value = fp ? readUploadCheckpoint(fp) : null
    },
    { immediate: true },
  )

  function reset() {
    activeController?.abort()
    activeController = null
    paused.value = false
    progress.value = null
    checkpoint.value = fingerprint.value ? readUploadCheckpoint(fingerprint.value) : null
  }

  function pause() {
    if (!activeController) return
    paused.value = true
    activeController.abort()
  }

  function discardCheckpoint() {
    if (fingerprint.value) clearUploadCheckpoint(fingerprint.value)
    checkpoint.value = null
    paused.value = false
    progress.value = null
  }

  function clearCurrentCheckpoint() {
    if (fingerprint.value) clearUploadCheckpoint(fingerprint.value)
    checkpoint.value = null
  }

  function persistCheckpoint(fileId: number, file: File, tenantId: string) {
    if (!fingerprint.value) return
    const next: UploadCheckpoint = {
      fileId,
      tenantId,
      fileName: file.name,
      fileSize: file.size,
      lastModified: file.lastModified,
      chunkSize: DEFAULT_CHUNK_SIZE_BYTES,
      totalChunks: Math.max(1, Math.ceil(file.size / DEFAULT_CHUNK_SIZE_BYTES)),
      updatedAt: Date.now(),
    }
    saveUploadCheckpoint(fingerprint.value, next)
    checkpoint.value = next
  }

  async function transferFileContent(params: {
    file: File
    fileId: number
    tenantId: string
    resumed: boolean
    createIdempotencyKey: () => string
    onMerging: () => void
  }): Promise<void> {
    const { file, fileId, tenantId, resumed, createIdempotencyKey, onMerging } = params
    if (!shouldUseChunkedUpload(file.size) && !resumed) {
      await fileApi.uploadContent(fileId, tenantId, file, createIdempotencyKey())
      return
    }
    paused.value = false
    const controller = new AbortController()
    activeController = controller
    try {
      await uploadFileInChunks({
        file,
        fileId,
        tenantId,
        chunkSize: checkpoint.value?.chunkSize ?? DEFAULT_CHUNK_SIZE_BYTES,
        resumeFromServer: resumed,
        signal: controller.signal,
        createIdempotencyKey,
        onProgress: (next) => {
          progress.value = next
        },
        onMerging,
      })
    } catch (error) {
      // 断点对应的服务端文件记录已被删除时自动清理本地失效断点，避免下次重试持续 404。
      if (resumed && isNotFoundError(error)) {
        clearCurrentCheckpoint()
      }
      throw error
    } finally {
      if (activeController === controller) activeController = null
    }
  }

  return {
    checkpoint,
    progress,
    paused,
    reset,
    pause,
    discardCheckpoint,
    clearCurrentCheckpoint,
    persistCheckpoint,
    transferFileContent,
    isPausedError: (error: unknown) => error instanceof ChunkUploadPausedError,
    shouldUseChunkedUpload,
  }
}
