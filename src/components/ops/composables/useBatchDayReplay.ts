import { AUTHORITY_ROLES } from '@/constants/role'
import { ref, reactive, computed, watch, onScopeDispose } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox } from 'element-plus'
import { confirmDanger } from '@/composables/useDangerConfirm'
import { userErrorMessage } from '@/utils/userErrorMessage'
import { todayBusinessDate } from '@/utils/datetime'
import {
  batchDayReplayRequestKey,
  buildBatchDayReplayRequest,
  isReplayPreviewCurrent,
} from '@/utils/batchDayReplayForm'
import {
  batchDayReplayApi,
  type BatchDayReplaySession,
  type BatchDayReplayEntry,
  type BatchDayReplaySubmitRequest,
  type BatchDayReplayPreview,
} from '@/api/batchDayReplay'
import { useTenantStore } from '@/stores/tenant'
import { useTenantReload } from '@/composables/useTenantReload'
import { useAuthStore } from '@/stores/auth'
import { currentAuthSession, isSharedAuthRevisionCurrent } from '@/api/authSession'
import { useWriteAvailability } from '@/composables/useWriteAvailability'
import { jobApi } from '@/api/job'
import { useBatchDayReplayPresentation } from './useBatchDayReplayPresentation'
import { useBatchDayReplayOperations } from './useBatchDayReplayOperations'

/** 批次日重放的页面状态与请求生命周期；由页面setup持有并随页面卸载释放watch。 */
export function useBatchDayReplay() {
  const { t } = useI18n({ useScope: 'global' })
  const isPreviewExpired = (expiresAt: string): boolean => Date.parse(expiresAt) <= Date.now()
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()

  const sessions = ref<BatchDayReplaySession[]>([])
  const loadingSessions = ref(false)
  const loadingDetail = ref(false)
  const historyUnavailable = ref(false)

  const submitDrawerOpen = ref(false)
  const submitting = ref(false)
  const submissionOutcomeUnknown = ref<BatchDayReplaySubmitRequest | null>(null)
  const submitForm = reactive<BatchDayReplaySubmitRequest>({
    tenantId: tenant.tenantId,
    calendarCode: 'default',
    bizDate: todayBusinessDate(),
    scope: 'ALL',
    executionMode: 'REPLAY',
    candidateSource: 'EXISTING_INSTANCES',
    resultPolicy: 'CREATE_NEW_VERSION',
    configVersionPolicy: 'USE_ORIGINAL_CONFIG',
    reason: '',
    requestedBy: auth.userInfo?.username ?? '',
    autoApprove: false,
  })
  const selectedJobCodes = ref<string[]>([])
  const selectedOutputJobCodes = ref<string[]>([])
  const selectedVersionIds = ref<number[]>([])
  const jobCodeOptions = ref<string[]>([])
  const loadingJobCodes = ref(false)
  const loadingOutputVersions = ref(false)
  const outputVersionOptions = ref<Array<{ id: number; label: string }>>([])
  let versionLookupGeneration = 0
  const versionIdsText = ref('')
  const preview = ref<BatchDayReplayPreview | null>(null)
  const previewing = ref(false)
  const previewRequestKey = ref<string | null>(null)
  const previewPage = ref(1)
  const previewPageSize = 20
  const {
    replayScopeLabel,
    replayActionLabel,
    entriesStatusItems,
    scopeTagType,
    statusTagType,
    operationProgressPct,
    entryStatusTagType,
    progressPct,
    progressStatus,
  } = useBatchDayReplayPresentation(t)
  const previewPageEntries = computed(() => {
    const start = (previewPage.value - 1) * previewPageSize
    return preview.value?.entries.slice(start, start + previewPageSize) ?? []
  })

  watch(
    () => [
      submitForm.calendarCode,
      submitForm.bizDate,
      submitForm.scope,
      submitForm.executionMode,
      submitForm.candidateSource,
      submitForm.resultPolicy,
      submitForm.configVersionPolicy,
      submitForm.configVersion,
      submitForm.reason,
      submitForm.autoApprove,
      selectedJobCodes.value.join(','),
      selectedOutputJobCodes.value.join(','),
      normalizedVersionIdsText(),
    ],
    () => {
      preview.value = null
      previewRequestKey.value = null
      previewPage.value = 1
    },
  )

  watch(
    () => submitForm.executionMode,
    (mode) => {
      if (mode === 'DRY_RUN') {
        submitForm.resultPolicy = 'DRY_RUN_ONLY'
        if (submitForm.scope === 'OUTPUTS_ONLY') {
          submitForm.scope = 'ALL'
        }
      } else {
        submitForm.candidateSource = 'EXISTING_INSTANCES'
        submitForm.resultPolicy = 'CREATE_NEW_VERSION'
      }
    },
  )

  watch(
    () => submitForm.candidateSource,
    (source) => {
      if (source === 'SCHEDULE_PLAN' && submitForm.scope === 'ALL_FAILED') {
        submitForm.scope = 'ALL'
      }
    },
  )

  watch(
    () => [submitForm.scope, submitForm.bizDate, tenant.tenantId, ...selectedOutputJobCodes.value],
    async ([scope, bizDate, tenantId]) => {
      const generation = ++versionLookupGeneration
      loadingOutputVersions.value = false
      selectedVersionIds.value = []
      outputVersionOptions.value = []
      const outputVersionLookupIsApplicable =
        scope === 'OUTPUTS_ONLY' && Boolean(bizDate) && selectedOutputJobCodes.value.length > 0
      if (!outputVersionLookupIsApplicable) return

      loadingOutputVersions.value = true
      try {
        const versionsByJob = await Promise.all(
          selectedOutputJobCodes.value.map(async (jobCode) => {
            const versions = await batchDayReplayApi.resultVersions(
              tenantId,
              `job:${jobCode}:${bizDate}`,
            )
            return versions
              .filter((version) => version.status === 'PENDING')
              .map((version) => ({
                id: version.id,
                label: `${jobCode} · v${version.versionNo} · ${version.status} · #${version.id}`,
              }))
          }),
        )
        if (generation === versionLookupGeneration)
          outputVersionOptions.value = versionsByJob.flat()
      } catch (error) {
        if (generation === versionLookupGeneration) {
          ElMessage.error(userErrorMessage(error))
        }
      } finally {
        if (generation === versionLookupGeneration) loadingOutputVersions.value = false
      }
    },
  )

  const detailDrawerOpen = ref(false)
  const currentSession = ref<BatchDayReplaySession | null>(null)
  const entries = ref<BatchDayReplayEntry[]>([])
  const retryingEntryId = ref<number | null>(null)
  const loadingEntries = ref(false)
  const entriesStatusFilter = ref<'' | 'PENDING' | 'SUCCEEDED' | 'FAILED'>('')
  const approving = ref(false)
  const cancelling = ref(false)

  const isPlatformAdmin = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))

  /** 仅 PENDING_APPROVAL 状态 + ADMIN 角色可以审批 */
  const canApprove = computed(
    () =>
      !writesFrozen.value &&
      auth.isLoggedIn &&
      auth.profileLoaded &&
      currentSession.value?.status === 'PENDING_APPROVAL' &&
      isPlatformAdmin.value,
  )
  /** RUNNING / PENDING_APPROVAL 都可取消;ADMIN 或 提交人本人 */
  const canCancel = computed(() => {
    const s = currentSession.value
    if (!s || writesFrozen.value || !auth.isLoggedIn || !auth.profileLoaded) return false
    if (s.status !== 'RUNNING' && s.status !== 'PENDING_APPROVAL') return false
    return isPlatformAdmin.value || s.requestedBy === auth.userInfo?.username
  })

  // 高危操作绑定确认时的租户、主体、会话与所选对象；往返切换也会使旧确认失效。
  let contextRevision = 0
  let sessionActionRevision = 0
  function captureContext() {
    const tenantId = tenant.tenantId
    const username = auth.userInfo?.username
    if (
      !tenantId ||
      !username ||
      !auth.isLoggedIn ||
      !auth.profileLoaded ||
      writesFrozen.value ||
      !isSharedAuthRevisionCurrent()
    )
      return null
    return { tenantId, username, session: currentAuthSession(), revision: contextRevision }
  }
  function contextIsCurrent(scope: NonNullable<ReturnType<typeof captureContext>>) {
    return (
      scope.revision === contextRevision &&
      scope.tenantId === tenant.tenantId &&
      scope.username === auth.userInfo?.username &&
      scope.session === currentAuthSession() &&
      auth.isLoggedIn &&
      auth.profileLoaded &&
      !writesFrozen.value &&
      isSharedAuthRevisionCurrent()
    )
  }

  const {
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
    resetForTenantChange: resetOperationsForTenantChange,
    openRangeDrawer,
    previewRange,
    submitRange,
    openOperation,
    refreshOperation,
    approveOperation,
    cancelOperation,
    loadOperations,
  } = useBatchDayReplayOperations({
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
  })

  function invalidateContext() {
    contextRevision++
    invalidateOperationAction()
    sessionActionRevision++
    approving.value = false
    cancelling.value = false
    retryingEntryId.value = null
  }
  watch(
    [
      () => tenant.tenantId,
      () => auth.isLoggedIn,
      () => auth.profileLoaded,
      () => auth.userInfo?.userId,
      () => auth.userInfo?.username,
      () => JSON.stringify([...(auth.userInfo?.permissions ?? [])].sort()),
      () => writesFrozen.value,
    ],
    invalidateContext,
    { flush: 'sync' },
  )
  watch(
    [
      () => tenant.tenantId,
      () => auth.isLoggedIn,
      () => auth.profileLoaded,
      () => auth.userInfo?.userId,
      () => auth.userInfo?.username,
      () => JSON.stringify([...(auth.userInfo?.permissions ?? [])].sort()),
    ],
    invalidateOperationsLoad,
    { flush: 'sync' },
  )
  watch(
    [() => currentSession.value?.id, detailDrawerOpen],
    () => {
      sessionActionRevision++
      approving.value = false
      cancelling.value = false
      retryingEntryId.value = null
    },
    { flush: 'sync' },
  )
  onScopeDispose(() => {
    invalidateContext()
    invalidateOperationsLoad()
  })

  function normalizedVersionIdsText(): string {
    const selectedVersionIdsText = selectedVersionIds.value.map(String)
    const versionIdCandidates = [...selectedVersionIdsText, versionIdsText.value]
    const nonEmptyVersionIds = versionIdCandidates.filter(Boolean)
    return nonEmptyVersionIds.join(',')
  }

  function buildSubmitRequest(): BatchDayReplaySubmitRequest | null {
    const form = submitForm
    const tenantId = tenant.tenantId
    const jobCodesText = selectedJobCodes.value.join(',')
    const versionIdsText = normalizedVersionIdsText()
    const result = buildBatchDayReplayRequest(form, tenantId, jobCodesText, versionIdsText)
    if (result.error) {
      ElMessage.warning(t(`batchDayReplay.${result.error}`))
      return null
    }
    return result.request
  }

  async function doPreview() {
    const req = buildSubmitRequest()
    if (!req) return
    preview.value = null
    previewRequestKey.value = null
    previewing.value = true
    try {
      preview.value = await batchDayReplayApi.preview(req)
      previewRequestKey.value = batchDayReplayRequestKey(req)
      previewPage.value = 1
      ElMessage.success(t('batchDayReplay.previewOk'))
    } catch (err) {
      ElMessage.error(userErrorMessage(err))
    } finally {
      previewing.value = false
    }
  }

  async function doSubmit() {
    if (!ensureWriteAvailable()) return
    if (submissionOutcomeUnknown.value) {
      await resolveUnknownSubmitOutcome()
      return
    }
    const req = buildSubmitRequest()
    if (!req) return
    const currentPreview = preview.value
    if (!currentPreview || !isReplayPreviewCurrent(req, previewRequestKey.value)) {
      preview.value = null
      previewRequestKey.value = null
      ElMessage.warning(t('batchDayReplay.previewRequired'))
      return
    }
    if (!currentPreview.previewToken || isPreviewExpired(currentPreview.expiresAt)) {
      preview.value = null
      previewRequestKey.value = null
      ElMessage.warning(t('batchDayReplay.previewExpired'))
      return
    }
    const submissionRequest = {
      ...req,
      previewToken: currentPreview.previewToken,
    }
    submitting.value = true
    try {
      const submittedSession = await batchDayReplayApi.submit(submissionRequest)
      await showSubmittedSession(submittedSession)
    } catch (err) {
      if (isUnknownNetworkOutcome(err)) {
        submissionOutcomeUnknown.value = submissionRequest
        ElMessage.warning(t('batchDayReplay.submitOutcomeUnknownTitle'))
      } else {
        // 内层业务错误不会触发 Axios 全局 envelope toast，需在此展示。
        ElMessage.error(userErrorMessage(err))
      }
    } finally {
      submitting.value = false
    }
  }

  async function resolveUnknownSubmitOutcome() {
    const request = submissionOutcomeUnknown.value
    if (!request) return
    submitting.value = true
    try {
      const session = await batchDayReplayApi.resolveSubmitOutcome(request)
      submissionOutcomeUnknown.value = null
      await showSubmittedSession(session)
    } catch (err) {
      if (isUnknownNetworkOutcome(err)) {
        ElMessage.warning(t('batchDayReplay.submitOutcomeStillUnknown'))
      } else {
        ElMessage.error(userErrorMessage(err))
      }
    } finally {
      submitting.value = false
    }
  }

  async function showSubmittedSession(session: BatchDayReplaySession) {
    upsertSession(session)
    ElMessage.success(t('batchDayReplay.submitOk'))
    submitDrawerOpen.value = false
    currentSession.value = session
    detailDrawerOpen.value = true
    try {
      await loadEntries()
    } catch (err) {
      ElMessage.error(userErrorMessage(err))
    }
  }

  function isUnknownNetworkOutcome(error: unknown): boolean {
    if (!(error instanceof Error) || !('isAxiosError' in error) || error.isAxiosError !== true) {
      return false
    }
    return !('response' in error) || error.response == null
  }

  function onSubmitClose(done: () => void) {
    if (submissionOutcomeUnknown.value) return
    submitDrawerOpen.value = false
    preview.value = null
    previewRequestKey.value = null
    done()
  }

  async function openSubmitDrawer() {
    if (!ensureWriteAvailable()) return
    submitDrawerOpen.value = true
    if (!jobCodeOptions.value.length) await loadJobCodeOptions()
  }

  async function loadJobCodeOptions() {
    loadingJobCodes.value = true
    try {
      const jobCodes = await jobApi.listCodes(tenant.tenantId)
      const optionCodes = jobCodes.map((option) => option.code)
      jobCodeOptions.value = optionCodes.filter(
        (code): code is string => typeof code === 'string' && code.length > 0,
      )
    } catch (error) {
      jobCodeOptions.value = []
      ElMessage.error(userErrorMessage(error))
    } finally {
      loadingJobCodes.value = false
    }
  }

  async function openDetail(row: BatchDayReplaySession) {
    detailDrawerOpen.value = true
    currentSession.value = row
    entries.value = []
    entriesStatusFilter.value = ''
    await Promise.all([reloadCurrent(), loadEntries()])
  }

  async function openChildSession(session: BatchDayReplaySession) {
    operationDrawerOpen.value = false
    await openDetail(session)
  }

  async function reloadCurrent() {
    if (!currentSession.value) return
    loadingDetail.value = true
    try {
      const fresh = await batchDayReplayApi.detail(currentSession.value.id, tenant.tenantId)
      currentSession.value = fresh
      upsertSession(fresh)
    } finally {
      loadingDetail.value = false
    }
  }

  async function loadEntries() {
    if (!currentSession.value) return
    loadingEntries.value = true
    try {
      entries.value = await batchDayReplayApi.entries(currentSession.value.id, {
        status: entriesStatusFilter.value || undefined,
        tenantId: tenant.tenantId,
      })
    } finally {
      loadingEntries.value = false
    }
  }

  function canRetryEntry(entry: BatchDayReplayEntry) {
    const session = currentSession.value
    return (
      !!session &&
      auth.isLoggedIn &&
      auth.profileLoaded &&
      isPlatformAdmin.value &&
      !writesFrozen.value &&
      session.tenantId === tenant.tenantId &&
      entry.tenantId === tenant.tenantId &&
      entry.sessionId === session.id &&
      entry.status === 'FAILED' &&
      entry.rerunInstanceId == null
    )
  }

  async function retryFailedSubmission(entry: BatchDayReplayEntry) {
    if (!ensureWriteAvailable()) return
    const scope = captureContext()
    const session = currentSession.value
    if (
      !scope ||
      !session ||
      !detailDrawerOpen.value ||
      !canRetryEntry(entry) ||
      retryingEntryId.value != null ||
      approving.value ||
      cancelling.value
    )
      return
    const revision = ++sessionActionRevision
    const isCurrent = () =>
      revision === sessionActionRevision &&
      contextIsCurrent(scope) &&
      detailDrawerOpen.value &&
      currentSession.value === session &&
      canRetryEntry(entry) &&
      entries.value.some((item) => item.id === entry.id && canRetryEntry(item))
    retryingEntryId.value = entry.id
    try {
      const { value: reason } = await ElMessageBox.prompt(
        t('batchDayReplay.retrySubmissionReason'),
        `${t('batchDayReplay.retrySubmission')} #${entry.id}`,
        {
          inputPattern: /\S/,
          inputErrorMessage: t('batchDayReplay.retrySubmissionReasonRequired'),
        },
      )
      if (!isCurrent()) return
      const updated = await batchDayReplayApi.retryFailedSubmission(
        session.id,
        entry.id,
        scope.tenantId,
        reason.trim(),
      )
      if (!isCurrent()) return
      currentSession.value = updated
      upsertSession(updated)
      ElMessage.success(t('batchDayReplay.retrySubmissionAccepted'))
      const result = await batchDayReplayApi.entries(session.id, {
        status: entriesStatusFilter.value || undefined,
        tenantId: scope.tenantId,
      })
      if (
        revision === sessionActionRevision &&
        contextIsCurrent(scope) &&
        detailDrawerOpen.value &&
        currentSession.value?.id === session.id
      )
        entries.value = result
    } catch (error) {
      if (
        revision === sessionActionRevision &&
        contextIsCurrent(scope) &&
        detailDrawerOpen.value &&
        currentSession.value?.id === session.id &&
        error !== 'cancel' &&
        error !== 'close'
      )
        ElMessage.error(userErrorMessage(error))
    } finally {
      if (revision === sessionActionRevision) retryingEntryId.value = null
    }
  }

  async function doApprove() {
    if (!ensureWriteAvailable()) return
    const scope = captureContext()
    const session = currentSession.value
    if (
      !scope ||
      !session ||
      session.tenantId !== scope.tenantId ||
      !detailDrawerOpen.value ||
      !canApprove.value ||
      approving.value ||
      cancelling.value ||
      retryingEntryId.value != null
    )
      return
    const revision = ++sessionActionRevision
    const isCurrent = () =>
      revision === sessionActionRevision &&
      contextIsCurrent(scope) &&
      detailDrawerOpen.value &&
      currentSession.value === session &&
      canApprove.value
    approving.value = true
    try {
      try {
        await confirmDanger({
          verb: t('batchDayReplay.approveBtn'),
          target: `#${session.id} ${session.bizDate}`,
          consequence: t('batchDayReplay.approveConfirmHint'),
          irreversible: true,
        })
      } catch {
        return
      }
      if (!isCurrent()) return
      const fresh = await batchDayReplayApi.approve(session.id, scope.username, scope.tenantId)
      if (!isCurrent()) return
      currentSession.value = fresh
      upsertSession(fresh)
      ElMessage.success(t('batchDayReplay.approveOk'))
    } catch (err) {
      if (isCurrent()) ElMessage.error(userErrorMessage(err))
    } finally {
      if (revision === sessionActionRevision) approving.value = false
    }
  }

  async function doCancel() {
    if (!ensureWriteAvailable()) return
    const scope = captureContext()
    const session = currentSession.value
    if (
      !scope ||
      !session ||
      session.tenantId !== scope.tenantId ||
      !detailDrawerOpen.value ||
      !canCancel.value ||
      approving.value ||
      cancelling.value ||
      retryingEntryId.value != null
    )
      return
    const revision = ++sessionActionRevision
    const isCurrent = () =>
      revision === sessionActionRevision &&
      contextIsCurrent(scope) &&
      detailDrawerOpen.value &&
      currentSession.value === session &&
      canCancel.value
    cancelling.value = true
    try {
      try {
        await confirmDanger({
          verb: t('batchDayReplay.cancelBtn'),
          target: `#${session.id} ${session.bizDate}`,
          consequence: t('batchDayReplay.cancelConfirmHint'),
        })
      } catch {
        return
      }
      if (!isCurrent()) return
      const fresh = await batchDayReplayApi.cancel(session.id, scope.tenantId)
      if (!isCurrent()) return
      currentSession.value = fresh
      upsertSession(fresh)
      ElMessage.success(t('batchDayReplay.cancelOk'))
    } catch (err) {
      if (isCurrent()) ElMessage.error(userErrorMessage(err))
    } finally {
      if (revision === sessionActionRevision) cancelling.value = false
    }
  }

  function upsertSession(session: BatchDayReplaySession) {
    const idx = sessions.value.findIndex((s) => s.id === session.id)
    if (idx >= 0) sessions.value.splice(idx, 1, session)
    else sessions.value.unshift(session)
  }

  async function loadSessions() {
    loadingSessions.value = true
    try {
      sessions.value = await batchDayReplayApi.list({
        tenantId: tenant.tenantId,
        limit: 50,
      })
      historyUnavailable.value = false
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status
      historyUnavailable.value = status === 404 || status === 405
      sessions.value = []
    } finally {
      loadingSessions.value = false
    }
  }

  watch(
    [() => auth.isLoggedIn, () => auth.profileLoaded],
    ([loggedIn, profileLoaded]) => {
      if (!loggedIn || !profileLoaded) operations.value = []
      else void loadOperations()
    },
    { flush: 'sync' },
  )

  useTenantReload(() => {
    submitForm.tenantId = tenant.tenantId
    jobCodeOptions.value = []
    selectedJobCodes.value = []
    selectedOutputJobCodes.value = []
    selectedVersionIds.value = []
    sessions.value = []
    currentSession.value = null
    entries.value = []
    resetOperationsForTenantChange()
    historyUnavailable.value = false
    return Promise.all([loadSessions(), loadOperations()]).then(() => undefined)
  })

  return {
    t,
    writesFrozen,
    sessions,
    operations,
    operationSessions,
    loadingOperationSessions,
    loadingOperations,
    loadingSessions,
    loadingDetail,
    historyUnavailable,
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
    submitDrawerOpen,
    submitting,
    submissionOutcomeUnknown,
    submitForm,
    selectedJobCodes,
    selectedOutputJobCodes,
    selectedVersionIds,
    jobCodeOptions,
    loadingJobCodes,
    loadingOutputVersions,
    outputVersionOptions,
    versionIdsText,
    preview,
    previewing,
    previewPage,
    previewPageSize,
    replayScopeLabel,
    replayActionLabel,
    previewPageEntries,
    detailDrawerOpen,
    currentSession,
    entries,
    retryingEntryId,
    loadingEntries,
    entriesStatusFilter,
    entriesStatusItems,
    approving,
    cancelling,
    canApprove,
    canCancel,
    scopeTagType,
    statusTagType,
    operationProgressPct,
    entryStatusTagType,
    progressPct,
    progressStatus,
    openRangeDrawer,
    previewRange,
    submitRange,
    openOperation,
    refreshOperation,
    approveOperation,
    cancelOperation,
    doPreview,
    doSubmit,
    onSubmitClose,
    openSubmitDrawer,
    openDetail,
    openChildSession,
    reloadCurrent,
    loadEntries,
    retryFailedSubmission,
    canRetryEntry,
    doApprove,
    doCancel,
  }
}
