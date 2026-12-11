import { computed, reactive, ref, watch, type ComputedRef, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { confirmDanger } from '@/composables/useDangerConfirm'
import { userErrorMessage } from '@/utils/userErrorMessage'
import { todayBusinessDate } from '@/utils/datetime'
import {
  batchDayReplayRangeRequestKey,
  isReplayRangePreviewCurrent,
} from '@/utils/batchDayReplayForm'
import {
  batchDayReplayApi,
  type BatchDayReplayRangeRequest,
  type BatchDayReplaySession,
  type ReplayOperation,
  type ReplayOperationPreview,
} from '@/api/batchDayReplay'
import { currentAuthSession, isSharedAuthRevisionCurrent } from '@/api/authSession'
import { buildBatchDayReplayRangeRequest } from './batchDayReplayRangeRequest'

export interface BatchDayReplayContextScope {
  tenantId: string
  username: string
  session: ReturnType<typeof currentAuthSession>
  revision: number
}

interface UseBatchDayReplayOperationsDeps {
  t: (key: string, params?: Record<string, unknown>) => string
  tenant: { tenantId: string }
  auth: {
    isLoggedIn: boolean
    profileLoaded: boolean
    userInfo?: { userId?: number | string; username?: string; permissions?: string[] } | null
  }
  writesFrozen: Readonly<Ref<boolean>>
  ensureWriteAvailable: () => boolean
  isPlatformAdmin: ComputedRef<boolean>
  jobCodeOptions: Ref<string[]>
  loadJobCodeOptions: () => Promise<void>
  captureContext: () => BatchDayReplayContextScope | null
  contextIsCurrent: (scope: BatchDayReplayContextScope) => boolean
  isPreviewExpired: (expiresAt: string) => boolean
  isUnknownNetworkOutcome: (error: unknown) => boolean
}

/**
 * 批次日范围重放（多日预览/提交）与重放任务（Operation）抽屉生命周期管理。
 */
export function useBatchDayReplayOperations(deps: UseBatchDayReplayOperationsDeps) {
  const {
    t,
    tenant,
    auth,
    writesFrozen,
    ensureWriteAvailable,
    isPlatformAdmin,
    jobCodeOptions,
    loadJobCodeOptions,
    captureContext,
    contextIsCurrent,
    isPreviewExpired,
    isUnknownNetworkOutcome,
  } = deps

  const operations = ref<ReplayOperation[]>([])
  const operationSessions = ref<BatchDayReplaySession[]>([])
  const loadingOperationSessions = ref(false)
  let operationSessionsSequence = 0
  const loadingOperations = ref(false)
  const rangeDrawerOpen = ref(false)
  const rangeDates = ref<[string, string] | null>(null)
  const rangePreview = ref<ReplayOperationPreview | null>(null)
  const rangePreviewRequestKey = ref<string | null>(null)
  const rangePreviewDraftKey = ref<string | null>(null)
  const rangePreviewing = ref(false)
  let rangePreviewSequence = 0
  const rangeSubmitting = ref(false)
  const selectedRangeJobCodes = ref<string[]>([])
  const rangeVersionIdsText = ref('')
  const rangeForm = reactive<
    Omit<BatchDayReplayRangeRequest, 'fromDate' | 'throughDate' | 'operationKey' | 'previewToken'>
  >({
    tenantId: tenant.tenantId,
    calendarCode: 'default',
    scope: 'ALL_FAILED',
    resultPolicy: 'CREATE_NEW_VERSION',
    configVersionPolicy: 'USE_ORIGINAL_CONFIG',
    reason: '',
    requestedBy: auth.userInfo?.username ?? '',
    autoApprove: false,
    executionMode: 'REPLAY',
    candidateSource: 'EXISTING_INSTANCES',
  })
  const rangeDraftKey = computed(() =>
    JSON.stringify({
      tenantId: tenant.tenantId,
      dates: rangeDates.value,
      form: { ...rangeForm },
      jobCodes: [...selectedRangeJobCodes.value],
      versionIdsText: rangeVersionIdsText.value,
    }),
  )
  const isCurrentRangePreview = computed(
    () => rangePreviewDraftKey.value !== null && rangePreviewDraftKey.value === rangeDraftKey.value,
  )
  const operationDrawerOpen = ref(false)
  const currentOperation = ref<ReplayOperation | null>(null)
  const operationActing = ref(false)
  let operationActionRevision = 0
  let operationsLoadRevision = 0

  const canApproveOperation = computed(
    () =>
      !writesFrozen.value &&
      auth.isLoggedIn &&
      auth.profileLoaded &&
      currentOperation.value?.status === 'PENDING_APPROVAL' &&
      isPlatformAdmin.value,
  )
  const canCancelOperation = computed(() => {
    const operation = currentOperation.value
    if (!operation || writesFrozen.value || !auth.isLoggedIn || !auth.profileLoaded) return false
    const operationStatusIsNotCancellable =
      operation.status !== 'RUNNING' && operation.status !== 'PENDING_APPROVAL'
    if (operationStatusIsNotCancellable) return false
    return isPlatformAdmin.value || operation.requestedBy === auth.userInfo?.username
  })

  watch(
    () => [
      rangeForm.calendarCode,
      rangeDates.value?.[0],
      rangeDates.value?.[1],
      rangeForm.scope,
      rangeForm.executionMode,
      rangeForm.candidateSource,
      rangeForm.resultPolicy,
      rangeForm.configVersionPolicy,
      rangeForm.configVersion,
      rangeForm.reason,
      rangeForm.autoApprove,
      tenant.tenantId,
      selectedRangeJobCodes.value.join(','),
      rangeVersionIdsText.value,
    ],
    () => {
      rangePreviewSequence += 1
      rangePreview.value = null
      rangePreviewRequestKey.value = null
      rangePreviewDraftKey.value = null
      rangePreviewing.value = false
      rangeSubmitting.value = false
    },
    { flush: 'sync' },
  )

  watch(
    () => rangeForm.executionMode,
    (mode) => {
      if (mode === 'DRY_RUN') {
        rangeForm.resultPolicy = 'DRY_RUN_ONLY'
        if (rangeForm.scope === 'OUTPUTS_ONLY') rangeForm.scope = 'ALL'
      } else {
        rangeForm.candidateSource = 'EXISTING_INSTANCES'
        rangeForm.resultPolicy = 'CREATE_NEW_VERSION'
      }
    },
  )

  watch(
    () => rangeForm.candidateSource,
    (source) => {
      if (source === 'SCHEDULE_PLAN' && rangeForm.scope === 'ALL_FAILED') {
        rangeForm.scope = 'ALL'
      }
    },
  )

  watch(
    [() => currentOperation.value?.id, operationDrawerOpen],
    () => {
      operationActionRevision++
      operationActing.value = false
    },
    { flush: 'sync' },
  )

  function invalidateOperationAction() {
    operationActionRevision++
    operationActing.value = false
  }

  function invalidateOperationsLoad() {
    operationsLoadRevision++
    loadingOperations.value = false
  }

  function resetForTenantChange() {
    rangeVersionIdsText.value = ''
    operations.value = []
    currentOperation.value = null
    operationSessions.value = []
    operationSessionsSequence += 1
    loadingOperationSessions.value = false
    operationDrawerOpen.value = false
  }

  function openRangeDrawer() {
    if (!ensureWriteAvailable()) return
    rangeDrawerOpen.value = true
    rangeDates.value = [todayBusinessDate(), todayBusinessDate()]
    rangeForm.tenantId = tenant.tenantId
    rangeForm.requestedBy = auth.userInfo?.username ?? ''
    rangeForm.executionMode = 'REPLAY'
    rangeForm.candidateSource = 'EXISTING_INSTANCES'
    rangeForm.scope = 'ALL_FAILED'
    rangeForm.resultPolicy = 'CREATE_NEW_VERSION'
    selectedRangeJobCodes.value = []
    rangeVersionIdsText.value = ''
    rangePreview.value = null
    rangePreviewRequestKey.value = null
    rangePreviewDraftKey.value = null
    if (!jobCodeOptions.value.length) void loadJobCodeOptions()
  }

  function buildRangeRequest(): BatchDayReplayRangeRequest | null {
    const result = buildBatchDayReplayRangeRequest(
      rangeForm,
      rangeDates.value,
      tenant.tenantId,
      selectedRangeJobCodes.value,
      rangeVersionIdsText.value,
    )
    if (result.error) {
      ElMessage.warning(t(`batchDayReplay.${result.error}`, { ids: result.ids ?? '' }))
      return null
    }
    return result.request ?? null
  }

  async function previewRange() {
    if (rangeSubmitting.value) return
    const request = buildRangeRequest()
    if (!request) return
    const requestKey = batchDayReplayRangeRequestKey(request)
    const draftKey = rangeDraftKey.value
    const sequence = ++rangePreviewSequence
    rangePreview.value = null
    rangePreviewRequestKey.value = null
    rangePreviewDraftKey.value = null
    rangePreviewing.value = true
    try {
      const preview = await batchDayReplayApi.previewRange(request)
      if (sequence === rangePreviewSequence && draftKey === rangeDraftKey.value) {
        rangePreview.value = preview
        rangePreviewRequestKey.value = requestKey
        rangePreviewDraftKey.value = draftKey
      }
    } catch (error) {
      if (sequence === rangePreviewSequence && draftKey === rangeDraftKey.value) {
        ElMessage.error(userErrorMessage(error))
      }
    } finally {
      if (sequence === rangePreviewSequence) rangePreviewing.value = false
    }
  }

  async function submitRange() {
    if (rangeSubmitting.value || !ensureWriteAvailable()) return
    const request = buildRangeRequest()
    const currentPreview = rangePreview.value
    if (!request || !currentPreview) return
    if (!isReplayRangePreviewCurrent(request, rangePreviewRequestKey.value)) {
      rangePreview.value = null
      rangePreviewRequestKey.value = null
      rangePreviewDraftKey.value = null
      ElMessage.warning(t('batchDayReplay.previewRequired'))
      return
    }
    if (isPreviewExpired(currentPreview.expiresAt)) {
      rangePreview.value = null
      rangePreviewRequestKey.value = null
      rangePreviewDraftKey.value = null
      ElMessage.warning(t('batchDayReplay.previewExpired'))
      return
    }
    const submission = {
      ...request,
      operationKey: currentPreview.operationKey,
      previewToken: currentPreview.previewToken,
    }
    const sequence = rangePreviewSequence
    const draftKey = rangeDraftKey.value
    rangeSubmitting.value = true
    try {
      const operation = await batchDayReplayApi.submitRange(submission)
      if (sequence !== rangePreviewSequence || draftKey !== rangeDraftKey.value) return
      await showOperation(operation)
    } catch (error) {
      if (sequence !== rangePreviewSequence || draftKey !== rangeDraftKey.value) return
      if (isUnknownNetworkOutcome(error)) {
        ElMessage.warning(t('batchDayReplay.submitOutcomeUnknownTitle'))
      } else {
        ElMessage.error(userErrorMessage(error))
      }
    } finally {
      if (sequence === rangePreviewSequence) rangeSubmitting.value = false
    }
  }

  function upsertOperation(operation: ReplayOperation) {
    const index = operations.value.findIndex((item) => item.id === operation.id)
    if (index >= 0) operations.value.splice(index, 1, operation)
    else operations.value.unshift(operation)
  }

  async function showOperation(operation: ReplayOperation) {
    const tenantId = tenant.tenantId
    upsertOperation(operation)
    rangeDrawerOpen.value = false
    operationDrawerOpen.value = true
    currentOperation.value = operation
    operationSessions.value = []
    await loadOperationSessions(operation.id)
    if (tenantId !== tenant.tenantId || currentOperation.value?.id !== operation.id) return
    ElMessage.success(t('batchDayReplay.submitOk'))
    await loadOperations()
  }

  async function openOperation(operation: ReplayOperation) {
    operationDrawerOpen.value = true
    currentOperation.value = operation
    operationSessions.value = []
    await refreshOperation()
  }

  async function loadOperationSessions(operationId: number) {
    const sequence = ++operationSessionsSequence
    const tenantId = tenant.tenantId
    const isCurrentOperation = () =>
      sequence === operationSessionsSequence &&
      tenantId === tenant.tenantId &&
      currentOperation.value?.id === operationId
    loadingOperationSessions.value = true
    try {
      const children = await batchDayReplayApi.operationSessions(operationId, tenantId)
      if (isCurrentOperation()) operationSessions.value = children
    } catch (error) {
      if (!isCurrentOperation()) return
      operationSessions.value = []
      ElMessage.error(userErrorMessage(error))
    } finally {
      if (isCurrentOperation()) loadingOperationSessions.value = false
    }
  }

  async function refreshOperation() {
    if (!currentOperation.value) return
    try {
      const fresh = await batchDayReplayApi.operationDetail(
        currentOperation.value.id,
        tenant.tenantId,
      )
      currentOperation.value = fresh
      upsertOperation(fresh)
      await loadOperationSessions(fresh.id)
    } catch (error) {
      ElMessage.error(userErrorMessage(error))
    }
  }

  async function approveOperation() {
    if (!ensureWriteAvailable()) return
    const scope = captureContext()
    const operation = currentOperation.value
    if (
      !scope ||
      !operation ||
      operation.tenantId !== scope.tenantId ||
      !operationDrawerOpen.value ||
      !canApproveOperation.value ||
      operationActing.value
    )
      return
    const revision = ++operationActionRevision
    const isCurrent = () =>
      revision === operationActionRevision &&
      contextIsCurrent(scope) &&
      operationDrawerOpen.value &&
      currentOperation.value === operation &&
      canApproveOperation.value
    operationActing.value = true
    try {
      try {
        await confirmDanger({
          verb: t('batchDayReplay.approveBtn'),
          target: `#${operation.id} ${operation.fromDate ?? ''} – ${operation.throughDate ?? ''}`,
          consequence: t('batchDayReplay.approveConfirmHint'),
          irreversible: true,
        })
      } catch {
        return
      }
      if (!isCurrent()) return
      const approved = await batchDayReplayApi.approveOperation(
        operation.id,
        scope.username,
        scope.tenantId,
      )
      if (!isCurrent()) return
      currentOperation.value = approved
      upsertOperation(approved)
      ElMessage.success(t('batchDayReplay.approveOk'))
      await loadOperations()
    } catch (error) {
      if (isCurrent()) ElMessage.error(userErrorMessage(error))
    } finally {
      if (revision === operationActionRevision) operationActing.value = false
    }
  }

  async function cancelOperation() {
    if (!ensureWriteAvailable()) return
    const scope = captureContext()
    const operation = currentOperation.value
    if (
      !scope ||
      !operation ||
      operation.tenantId !== scope.tenantId ||
      !operationDrawerOpen.value ||
      !canCancelOperation.value ||
      operationActing.value
    )
      return
    const revision = ++operationActionRevision
    const isCurrent = () =>
      revision === operationActionRevision &&
      contextIsCurrent(scope) &&
      operationDrawerOpen.value &&
      currentOperation.value === operation &&
      canCancelOperation.value
    operationActing.value = true
    try {
      try {
        await confirmDanger({
          verb: t('batchDayReplay.cancelBtn'),
          target: `#${operation.id} ${operation.fromDate ?? ''} – ${operation.throughDate ?? ''}`,
          consequence: t('batchDayReplay.cancelConfirmHint'),
        })
      } catch {
        return
      }
      if (!isCurrent()) return
      const cancelled = await batchDayReplayApi.cancelOperation(operation.id, scope.tenantId)
      if (!isCurrent()) return
      currentOperation.value = cancelled
      upsertOperation(cancelled)
      ElMessage.success(t('batchDayReplay.cancelOk'))
      await loadOperations()
    } catch (error) {
      if (isCurrent()) ElMessage.error(userErrorMessage(error))
    } finally {
      if (revision === operationActionRevision) operationActing.value = false
    }
  }

  async function loadOperations() {
    if (!auth.isLoggedIn || !auth.profileLoaded) return
    const sequence = ++operationsLoadRevision
    const tenantId = tenant.tenantId
    const username = auth.userInfo?.username
    const session = currentAuthSession()
    const isCurrent = () =>
      sequence === operationsLoadRevision &&
      tenantId === tenant.tenantId &&
      username === auth.userInfo?.username &&
      session === currentAuthSession() &&
      auth.isLoggedIn &&
      auth.profileLoaded &&
      isSharedAuthRevisionCurrent()
    loadingOperations.value = true
    try {
      const result = await batchDayReplayApi.operations({
        tenantId,
        limit: 50,
      })
      if (isCurrent()) operations.value = result
    } catch (error) {
      if (!isCurrent()) return
      operations.value = []
      ElMessage.error(userErrorMessage(error))
    } finally {
      if (isCurrent()) loadingOperations.value = false
    }
  }

  return {
    operations,
    operationSessions,
    loadingOperationSessions,
    loadingOperations,
    rangeDrawerOpen,
    rangeDates,
    rangePreview,
    rangePreviewing,
    rangeSubmitting,
    selectedRangeJobCodes,
    rangeVersionIdsText,
    rangeForm,
    isCurrentRangePreview,
    operationDrawerOpen,
    currentOperation,
    operationActing,
    canApproveOperation,
    canCancelOperation,
    invalidateOperationAction,
    invalidateOperationsLoad,
    resetForTenantChange,
    openRangeDrawer,
    previewRange,
    submitRange,
    openOperation,
    refreshOperation,
    approveOperation,
    cancelOperation,
    loadOperations,
  }
}
