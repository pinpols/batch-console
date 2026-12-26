import { computed, onScopeDispose, ref, watch, type Ref } from 'vue'
import { fileApi } from '@/api/file'
import {
  CHECKPOINT_SCHEMA_VERSION,
  ChunkUploadPausedError,
  DEFAULT_CHUNK_SIZE_BYTES,
  areUploadBindingSnapshotsEqual,
  buildUploadFingerprint,
  clearUploadCheckpoint,
  readUploadCheckpoint,
  saveUploadCheckpoint,
  shouldUseChunkedUpload,
  uploadFileInChunks,
  type ChunkUploadPhase,
  type ChunkUploadProgress,
  type UploadBindingSnapshot,
  type UploadCheckpoint,
} from './chunkedFileUpload'

export interface ChunkedUploadStateSources {
  tenantId: Ref<string>
  channelCode: Ref<string>
  targetKey: Ref<string>
  bizDate: Ref<string>
  binding: Ref<UploadBindingSnapshot | null>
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
  const phase = ref<ChunkUploadPhase>('idle')
  const abortable = ref(false)
  let activeController: AbortController | null = null
  let transferSequence = 0

  /** 仅在分片传输且持有有效中止控制器时开放暂停；小文件直传、创建会话、合并、确认与回读阶段均禁止暂停。 */
  const canPause = computed(
    () => phase.value === 'transferring' && abortable.value && !paused.value,
  )

  onScopeDispose(() => {
    transferSequence += 1
    activeController?.abort()
    activeController = null
    abortable.value = false
    phase.value = 'idle'
  })

  const fingerprint = computed(() => {
    const file = sources.file.value
    if (!file || !sources.tenantId.value || !sources.channelCode.value) return ''
    return buildUploadFingerprint({
      tenantId: sources.tenantId.value,
      channelCode: sources.channelCode.value,
      targetKey: sources.targetKey.value,
      bizDate: sources.bizDate.value,
      binding: sources.binding.value,
      file,
    })
  })

  watch(
    fingerprint,
    (fp) => {
      transferSequence += 1
      paused.value = false
      progress.value = null
      phase.value = 'idle'
      checkpoint.value = fp ? readUploadCheckpoint(fp) : null
    },
    { immediate: true },
  )

  function setPhase(next: ChunkUploadPhase) {
    phase.value = next
    if (next !== 'transferring') {
      activeController = null
      abortable.value = false
    }
  }

  function reset() {
    transferSequence += 1
    activeController?.abort()
    activeController = null
    abortable.value = false
    paused.value = false
    progress.value = null
    phase.value = 'idle'
    checkpoint.value = fingerprint.value ? readUploadCheckpoint(fingerprint.value) : null
  }

  function pause() {
    if (!activeController || !abortable.value || phase.value !== 'transferring') return
    paused.value = true
    abortable.value = false
    phase.value = 'paused'
    activeController.abort()
  }

  function discardCheckpoint() {
    transferSequence += 1
    if (fingerprint.value) clearUploadCheckpoint(fingerprint.value)
    checkpoint.value = null
    paused.value = false
    progress.value = null
    phase.value = 'idle'
  }

  function clearCurrentCheckpoint() {
    if (fingerprint.value) clearUploadCheckpoint(fingerprint.value)
    checkpoint.value = null
  }

  function getResumableCheckpoint(
    tenantId: string,
    binding: UploadBindingSnapshot | null,
  ): UploadCheckpoint | null {
    const current = checkpoint.value
    if (!current || current.schemaVersion !== CHECKPOINT_SCHEMA_VERSION) return null
    if (current.tenantId !== tenantId) return null
    if (!areUploadBindingSnapshotsEqual(current.bindingSnapshot, binding)) return null
    return current
  }

  function persistCheckpoint(
    fileId: number,
    file: File,
    tenantId: string,
    bindingSnapshot: UploadBindingSnapshot | null,
  ) {
    if (!fingerprint.value) return
    const next: UploadCheckpoint = {
      schemaVersion: CHECKPOINT_SCHEMA_VERSION,
      fileId,
      tenantId,
      fileName: file.name,
      fileSize: file.size,
      lastModified: file.lastModified,
      chunkSize: DEFAULT_CHUNK_SIZE_BYTES,
      totalChunks: Math.max(1, Math.ceil(file.size / DEFAULT_CHUNK_SIZE_BYTES)),
      bindingSnapshot,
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
    const seq = ++transferSequence
    if (!shouldUseChunkedUpload(file.size) && !resumed) {
      phase.value = 'transferring'
      try {
        await fileApi.uploadContent(fileId, tenantId, file, createIdempotencyKey())
      } finally {
        if (seq === transferSequence && phase.value === 'transferring') phase.value = 'idle'
      }
      return
    }
    paused.value = false
    const controller = new AbortController()
    activeController = controller
    abortable.value = true
    phase.value = 'transferring'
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
          if (seq !== transferSequence) return
          progress.value = next
        },
        onMerging: () => {
          if (seq !== transferSequence) return
          // 进入服务端合并后立即撤销中止控制器并关闭暂停入口，防止页面误显「继续」而后端继续合并确认。
          if (activeController === controller) {
            activeController = null
            abortable.value = false
          }
          phase.value = 'merging'
          onMerging()
        },
      })
    } catch (error) {
      if (seq !== transferSequence) throw error
      if (error instanceof ChunkUploadPausedError) {
        phase.value = 'paused'
        throw error
      }
      // 断点对应的服务端文件记录已被删除时自动清理本地失效断点，避免下次重试持续 404。
      if (resumed && isNotFoundError(error)) {
        clearCurrentCheckpoint()
      }
      phase.value = 'idle'
      throw error
    } finally {
      if (activeController === controller) {
        activeController = null
        abortable.value = false
      }
    }
  }

  return {
    fingerprint,
    checkpoint,
    progress,
    paused,
    phase,
    canPause,
    setPhase,
    reset,
    pause,
    discardCheckpoint,
    clearCurrentCheckpoint,
    getResumableCheckpoint,
    persistCheckpoint,
    transferFileContent,
    isPausedError: (error: unknown) => error instanceof ChunkUploadPausedError,
    shouldUseChunkedUpload,
  }
}
