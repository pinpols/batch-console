import { computed, ref, watch, type ComputedRef } from 'vue'
import { ElMessageBox } from 'element-plus'
import type { UploadFile, UploadInstance, UploadRawFile, UploadUserFile } from 'element-plus'
import { fileApi } from '@/api/file'
import { queryFileChannels } from '@/api/fileChannelsQuery'
import { listFileTemplates } from '@/api/system'
import { todayBusinessDate } from '@/utils/datetime'
import { createIdempotencyKey } from '@/utils/idempotency'
import type {
  ConsoleFileChannelResponse,
  ConsoleFileRecordResponse,
  ConsoleFileTemplateResponse,
  ConsoleFileUploadBindingRequest,
  ConsoleFileUploadTargetResponse,
} from '@/types/console-api'
import { validateUploadSession } from './manualUploadSession'
import { useChunkedFileUploadState } from './useChunkedFileUploadState'
import {
  areUploadBindingSnapshotsEqual,
  clearUploadCheckpoint,
  createUploadBindingSnapshot,
  normalizeRequiredFileNames,
} from './chunkedFileUpload'

export interface UseManualFileUploadOptions {
  tenantId: ComputedRef<string>
  canMutateConfig: ComputedRef<boolean>
  t: (key: string, params?: Record<string, unknown>) => string
  onUploaded: () => void
}

export function uploadTargetKeyFor(target: ConsoleFileUploadTargetResponse): string {
  return `${target.calendarCode}:${target.workflowDefinitionId}:${target.fileGroupCode}`
}

export function uploadTargetLabel(target: ConsoleFileUploadTargetResponse): string {
  return `${target.fileGroupCode} · ${target.workflowCode} · ${target.workflowName}`
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

/**
 * 统一管理手工上传弹窗的表单状态、版本化绑定快照、断点续传阶段与提交流程。
 * 保证修改模板/必需文件/目标/日期/租户后不会静默复用旧 fileId，且仅在分片传输阶段开放暂停。
 */
export function useManualFileUpload(options: UseManualFileUploadOptions) {
  const { tenantId: currentTenantId, canMutateConfig, t, onUploaded } = options

  const uploadDialogVisible = ref(false)
  const uploadChannelsLoading = ref(false)
  const uploadTargetsLoading = ref(false)
  const uploadChannelsError = ref(false)
  const uploadTargetsError = ref(false)
  const uploadTenantId = ref('')
  const uploadChannels = ref<ConsoleFileChannelResponse[]>([])
  const uploadTargets = ref<ConsoleFileUploadTargetResponse[]>([])
  const uploadTemplates = ref<ConsoleFileTemplateResponse[]>([])
  const uploadChannelCode = ref('')
  const uploadTargetKey = ref('')
  const uploadBizDate = ref('')
  const uploadRequiredFilesText = ref('')
  const uploadBundleTemplateCode = ref('')
  const uploadRef = ref<UploadInstance>()
  const uploadFileList = ref<UploadUserFile[]>([])
  const selectedUploadFile = ref<File | null>(null)
  const confirming = ref(false)
  const uploading = ref(false)
  const uploadStageKey = ref('')
  const uploadErrorKey = ref('')
  const uploadErrorFileId = ref<number | null>(null)
  const uploadResult = ref<ConsoleFileRecordResponse | null>(null)

  const selectedUploadTarget = computed(
    () =>
      uploadTargets.value.find((target) => uploadTargetKeyFor(target) === uploadTargetKey.value) ??
      null,
  )
  const uploadRequiredFileNames = computed(() =>
    normalizeRequiredFileNames(uploadRequiredFilesText.value.split(/[\n,]/)),
  )
  const uploadBindingSnapshot = computed(() =>
    selectedUploadTarget.value
      ? createUploadBindingSnapshot({
          calendarCode: selectedUploadTarget.value.calendarCode,
          workflowDefinitionId: selectedUploadTarget.value.workflowDefinitionId,
          fileGroupCode: selectedUploadTarget.value.fileGroupCode,
          bizDate: uploadBizDate.value,
          requiredFileNames: uploadRequiredFileNames.value,
          bundleTemplateCode: uploadBundleTemplateCode.value,
        })
      : null,
  )

  const chunkUpload = useChunkedFileUploadState({
    tenantId: uploadTenantId,
    channelCode: uploadChannelCode,
    targetKey: uploadTargetKey,
    bizDate: uploadBizDate,
    binding: uploadBindingSnapshot,
    file: selectedUploadFile,
  })

  const enabledUploadChannels = computed(() =>
    uploadChannels.value.filter(
      (row): row is ConsoleFileChannelResponse & { channelCode: string } =>
        row.enabled === true && typeof row.channelCode === 'string' && row.channelCode.length > 0,
    ),
  )
  const enabledUploadTemplates = computed(() =>
    uploadTemplates.value.filter(
      (row): row is ConsoleFileTemplateResponse & { templateCode: string } =>
        row.enabled === true &&
        row.templateType === 'IMPORT' &&
        typeof row.templateCode === 'string' &&
        row.templateCode.length > 0,
    ),
  )

  const canSubmitManualUpload = computed(() => {
    // 当前文件已完成上传并验证后禁止重复提交同一份文件，避免误点反复生成重复文件记录；
    // 同时阻止 0 字节空文件进入 presignUpload，避免产生无内容的孤儿记录。
    const baseReady =
      canMutateConfig.value &&
      !confirming.value &&
      !uploading.value &&
      !uploadResult.value &&
      Boolean(uploadChannelCode.value) &&
      Boolean(selectedUploadFile.value) &&
      (selectedUploadFile.value?.size ?? 0) > 0 &&
      uploadTenantId.value === currentTenantId.value
    if (!baseReady) return false
    if (!selectedUploadTarget.value) return true
    return Boolean(
      uploadBizDate.value &&
      uploadRequiredFileNames.value.includes(selectedUploadFile.value?.name ?? '') &&
      uploadBundleTemplateCode.value &&
      enabledUploadTemplates.value.some(
        (template) => template.templateCode === uploadBundleTemplateCode.value,
      ),
    )
  })

  let uploadChannelRequestSequence = 0
  let tenantSessionEpoch = 0
  let activeUploadToken = 0
  let activeSubmissionLock: string | null = null
  let activeSubmissionToken = 0

  watch(
    currentTenantId,
    () => {
      tenantSessionEpoch += 1
      uploadChannelRequestSequence += 1
      activeUploadToken += 1
      activeSubmissionToken += 1
      activeSubmissionLock = null
      confirming.value = false
      uploading.value = false
      uploadChannels.value = []
      uploadTargets.value = []
      uploadTemplates.value = []
      uploadDialogVisible.value = false
      uploadTenantId.value = ''
      uploadChannelCode.value = ''
      uploadTargetKey.value = ''
      uploadBizDate.value = ''
      uploadRequiredFilesText.value = ''
      uploadBundleTemplateCode.value = ''
      selectedUploadFile.value = null
      uploadFileList.value = []
      uploadResult.value = null
      uploadStageKey.value = ''
      uploadErrorKey.value = ''
      uploadErrorFileId.value = null
      chunkUpload.reset()
    },
    { flush: 'sync' },
  )

  watch(uploadChannelCode, () => {
    uploadResult.value = null
    uploadStageKey.value = ''
  })

  watch(uploadBindingSnapshot, () => {
    if (uploading.value) return
    uploadResult.value = null
    uploadStageKey.value = ''
    uploadErrorKey.value = ''
  })

  async function openUploadDialog() {
    if (!canMutateConfig.value || !currentTenantId.value) return
    uploadDialogVisible.value = true
    uploadTenantId.value = currentTenantId.value
    uploadChannelCode.value = ''
    uploadTargetKey.value = ''
    uploadBizDate.value = ''
    uploadRequiredFilesText.value = ''
    uploadBundleTemplateCode.value = ''
    uploadFileList.value = []
    selectedUploadFile.value = null
    uploadErrorKey.value = ''
    uploadErrorFileId.value = null
    uploadResult.value = null
    uploadStageKey.value = ''
    chunkUpload.reset()
    uploadChannelsError.value = false
    uploadTargetsError.value = false
    const sequence = ++uploadChannelRequestSequence
    uploadChannelsLoading.value = true
    uploadTargetsLoading.value = true
    try {
      const [channelsResult, targetsResult, templatesResult] = await Promise.allSettled([
        queryFileChannels(uploadTenantId.value),
        fileApi.listManualUploadTargets(uploadTenantId.value),
        listFileTemplates(uploadTenantId.value),
      ])
      if (
        sequence !== uploadChannelRequestSequence ||
        uploadTenantId.value !== currentTenantId.value
      )
        return
      if (channelsResult.status === 'fulfilled') uploadChannels.value = channelsResult.value ?? []
      else uploadChannelsError.value = true
      if (targetsResult.status === 'fulfilled') uploadTargets.value = targetsResult.value ?? []
      else uploadTargetsError.value = true
      if (templatesResult.status === 'fulfilled')
        uploadTemplates.value = templatesResult.value ?? []
      else uploadTargetsError.value = true
    } finally {
      if (sequence === uploadChannelRequestSequence) {
        uploadChannelsLoading.value = false
        uploadTargetsLoading.value = false
      }
    }
  }

  function onUploadTargetChange(targetKey: string | undefined) {
    uploadResult.value = null
    uploadStageKey.value = ''
    if (!targetKey) {
      uploadBizDate.value = ''
      uploadRequiredFilesText.value = ''
      uploadBundleTemplateCode.value = ''
      return
    }
    uploadBizDate.value = todayBusinessDate()
    uploadRequiredFilesText.value = selectedUploadFile.value?.name ?? ''
    uploadBundleTemplateCode.value = ''
  }

  function onUploadFileChange(file: UploadFile, files: UploadUserFile[]) {
    uploadFileList.value = files.slice(-1)
    selectedUploadFile.value = file.raw ?? null
    if (selectedUploadTarget.value && !uploadRequiredFilesText.value.trim()) {
      uploadRequiredFilesText.value = file.name
    }
    uploadErrorKey.value = ''
    uploadResult.value = null
    uploadStageKey.value = ''
  }

  function onUploadFileExceed(files: File[]) {
    const nextFile = files[0] as UploadRawFile | undefined
    if (!nextFile) return
    uploadRef.value?.clearFiles()
    uploadRef.value?.handleStart(nextFile)
  }

  function onUploadFileRemove() {
    uploadRef.value?.clearFiles()
    uploadFileList.value = []
    selectedUploadFile.value = null
    uploadResult.value = null
    uploadStageKey.value = ''
  }

  async function submitManualUpload(skipConfirm = false) {
    const selectedFile = selectedUploadFile.value
    const channelCode = uploadChannelCode.value
    const tenantId = uploadTenantId.value
    const target = selectedUploadTarget.value
    if (
      !canSubmitManualUpload.value ||
      !selectedFile ||
      !channelCode ||
      tenantId !== currentTenantId.value
    )
      return
    const targetKey = uploadTargetKey.value
    const lockKey = `${tenantId}::${channelCode}::${targetKey || 'plain'}::${selectedFile.name}`
    if (confirming.value || uploading.value || activeSubmissionLock === lockKey) return

    const runEpoch = tenantSessionEpoch
    const runFingerprint = chunkUpload.fingerprint.value
    const isCurrentRun = () => runEpoch === tenantSessionEpoch && tenantId === currentTenantId.value
    const bindingSnapshot = uploadBindingSnapshot.value
    const binding: ConsoleFileUploadBindingRequest | undefined =
      target && bindingSnapshot
        ? {
            calendarCode: bindingSnapshot.calendarCode,
            workflowDefinitionId: target.workflowDefinitionId,
            fileGroupCode: bindingSnapshot.fileGroupCode,
            bizDate: bindingSnapshot.bizDate,
            requiredFileNames: bindingSnapshot.requiredFileNames,
            bundleTemplateCode: bindingSnapshot.bundleTemplateCode,
          }
        : undefined
    const resumableBeforeConfirm = chunkUpload.getResumableCheckpoint(tenantId, bindingSnapshot)
    const submissionToken = ++activeSubmissionToken
    activeSubmissionLock = lockKey
    confirming.value = true
    let confirmed = false
    try {
      // 仅当存在与当前绑定快照完全一致的断点时才允许跳过确认直接续传；修改模板/清单/目标后必须重新确认。
      confirmed =
        skipConfirm && resumableBeforeConfirm !== null
          ? true
          : await ElMessageBox.confirm(
              t('fileList.uploadConfirmText', {
                name: selectedFile.name,
                channel: channelCode,
                target: target
                  ? `${target.fileGroupCode} / ${uploadBizDate.value}`
                  : t('fileList.uploadTargetNone'),
              }),
              t('fileList.uploadConfirmTitle'),
              {
                type: 'warning',
                confirmButtonText: t('common.confirm'),
                cancelButtonText: t('common.cancel'),
              },
            ).then(
              () => true,
              () => false,
            )
    } finally {
      if (isCurrentRun()) confirming.value = false
      if (!confirmed && activeSubmissionToken === submissionToken) activeSubmissionLock = null
    }
    if (
      !confirmed ||
      !isCurrentRun() ||
      !canMutateConfig.value ||
      selectedUploadFile.value !== selectedFile ||
      uploadChannelCode.value !== channelCode ||
      uploadTargetKey.value !== targetKey ||
      !areUploadBindingSnapshotsEqual(uploadBindingSnapshot.value, bindingSnapshot)
    ) {
      if (activeSubmissionToken === submissionToken) activeSubmissionLock = null
      return
    }
    const token = ++activeUploadToken
    uploading.value = true
    uploadErrorKey.value = ''
    uploadErrorFileId.value = null
    uploadResult.value = null
    const existingCheckpoint = chunkUpload.getResumableCheckpoint(tenantId, bindingSnapshot)
    const resumed = existingCheckpoint !== null
    let fileId: number | null = resumed ? existingCheckpoint.fileId : null
    try {
      if (fileId == null) {
        chunkUpload.setPhase('creating')
        uploadStageKey.value = 'uploadStageCreating'
        const session = await fileApi.presignUpload(
          tenantId,
          channelCode,
          selectedFile.name,
          createIdempotencyKey(),
          binding,
        )
        fileId = session.fileId
        if (isCurrentRun()) uploadErrorFileId.value = fileId
        if (!validateUploadSession(session, tenantId)) throw new Error('invalid upload session')
        if (!isCurrentRun()) return
        if (chunkUpload.shouldUseChunkedUpload(selectedFile.size)) {
          chunkUpload.persistCheckpoint(fileId, selectedFile, tenantId, bindingSnapshot)
        }
      } else {
        uploadErrorFileId.value = fileId
      }

      if (isCurrentRun()) uploadStageKey.value = 'uploadStageTransferring'
      await chunkUpload.transferFileContent({
        file: selectedFile,
        fileId,
        tenantId,
        resumed,
        createIdempotencyKey,
        onMerging: () => {
          if (isCurrentRun()) uploadStageKey.value = 'uploadStageMerging'
        },
      })
      if (!isCurrentRun()) return
      if (!canMutateConfig.value) {
        chunkUpload.setPhase('idle')
        uploadStageKey.value = ''
        uploadErrorKey.value = 'uploadStepUnconfirmed'
        uploadErrorFileId.value = fileId
        return
      }

      chunkUpload.setPhase('confirming')
      uploadStageKey.value = 'uploadStageConfirming'
      await fileApi.confirmFileArrival(fileId, tenantId, createIdempotencyKey())
      if (!isCurrentRun()) return

      chunkUpload.setPhase('verifying')
      uploadStageKey.value = 'uploadStageVerifying'
      const reread = await fileApi.list({
        tenantId,
        fileId: String(fileId),
        page: 1,
        pageSize: 15,
      })
      const persisted = reread.records.find((record) => record.id === fileId)
      if (!persisted) throw new Error('uploaded file record was not visible after confirmation')
      if (runFingerprint) clearUploadCheckpoint(runFingerprint)
      if (!isCurrentRun()) return
      chunkUpload.clearCurrentCheckpoint()
      chunkUpload.setPhase('idle')
      uploadResult.value = persisted
      uploadStageKey.value = binding ? 'uploadStageGroupComplete' : 'uploadStageComplete'
      onUploaded()
    } catch (error) {
      if (!isCurrentRun()) return
      if (chunkUpload.isPausedError(error)) {
        uploadStageKey.value = 'uploadStagePaused'
        return
      }
      chunkUpload.setPhase('idle')
      uploadStageKey.value = ''
      if (fileId == null) uploadErrorKey.value = 'uploadSessionUnknown'
      else uploadErrorKey.value = 'uploadStepUnconfirmed'
      uploadErrorFileId.value = fileId
    } finally {
      if (activeSubmissionToken === submissionToken) activeSubmissionLock = null
      if (activeUploadToken === token) uploading.value = false
    }
  }

  return {
    uploadDialogVisible,
    uploadChannelsLoading,
    uploadTargetsLoading,
    uploadChannelsError,
    uploadTargetsError,
    uploadTenantId,
    uploadChannels,
    uploadTargets,
    uploadTemplates,
    uploadChannelCode,
    uploadTargetKey,
    uploadBizDate,
    uploadRequiredFilesText,
    uploadBundleTemplateCode,
    uploadRef,
    uploadFileList,
    selectedUploadFile,
    uploading,
    uploadStageKey,
    uploadErrorKey,
    uploadErrorFileId,
    uploadResult,
    chunkUpload,
    enabledUploadChannels,
    enabledUploadTemplates,
    selectedUploadTarget,
    uploadRequiredFileNames,
    uploadBindingSnapshot,
    canSubmitManualUpload,
    openUploadDialog,
    onUploadTargetChange,
    onUploadFileChange,
    onUploadFileExceed,
    onUploadFileRemove,
    submitManualUpload,
    uploadTargetKeyFor,
    uploadTargetLabel,
    formatFileSize,
  }
}
