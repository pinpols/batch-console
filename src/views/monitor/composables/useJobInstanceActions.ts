import { ref, type ComputedRef, type Ref } from 'vue'
import type { Router } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ROUTE_PATHS } from '@/constants/routes'
import { copyText } from '@/utils/clipboard'
import { formatJobInstanceTroubleshootSummary } from '@/utils/troubleshootSummary'
import { confirmDanger } from '@/composables/useDangerConfirm'
import { showCreateSuccess } from '@/composables/useCreateSuccess'
import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
import { instanceApi } from '@/api/instance'
import { resolveRerunCommandReceipt } from './rerunCommandReceipt'
import {
  canCancelInstance,
  canTerminateInstance,
  resolveInstanceCancelOutcome,
} from '@/utils/instanceAction'
import type { ConsoleJobInstanceResponse } from '@/types/console-api'

type TranslateFn = (key: string, params?: Record<string, unknown>) => string

export interface UseJobInstanceActionsOptions {
  t: TranslateFn
  router: Router
  tenantId: () => string
  operatorKey: () => string | undefined
  instanceId: ComputedRef<number>
  row: Ref<ConsoleJobInstanceResponse | null>
  isTerminal: ComputedRef<boolean>
  canRetryFailedPartitions: ComputedRef<boolean>
  canWriteSystem: ComputedRef<boolean>
  lifecycleAction: ComputedRef<'pause' | 'resume' | null>
  ensureWriteAvailable: () => boolean
  reloadAll: () => Promise<void>
  reloadSteps: () => Promise<void>
}

export function useJobInstanceActions(opts: UseJobInstanceActionsOptions) {
  const actionScope = useTenantRequestScope()

  const rerunLoading = ref(false)
  const cancelLoading = ref(false)
  const lifecycleLoading = ref(false)
  const terminateLoading = ref(false)
  const retryFailedPartitionsLoading = ref(false)

  function resetActionState() {
    actionScope.begin()
    rerunLoading.value = false
    cancelLoading.value = false
    lifecycleLoading.value = false
    terminateLoading.value = false
    retryFailedPartitionsLoading.value = false
  }

  /** 危险确认、原因输入和响应均绑定当时的租户、实例及操作者。 */
  function captureInstanceAction(target: ConsoleJobInstanceResponse) {
    const scope = actionScope.begin()
    const operator = opts.operatorKey()
    const isCurrentTarget = () =>
      actionScope.isCurrent(scope) &&
      opts.instanceId.value === target.id &&
      opts.row.value?.id === target.id &&
      opts.operatorKey() === operator
    return {
      tenantId: scope.tenantId,
      isCurrentTarget,
      isCurrent: () => isCurrentTarget() && opts.canWriteSystem.value,
    }
  }

  async function copyInstanceSummary() {
    const r = opts.row.value
    if (!r) return
    const text = formatJobInstanceTroubleshootSummary({
      tenantId: opts.tenantId(),
      instanceId: r.id,
      instanceNo: r.instanceNo,
      jobCode: r.jobCode,
      status: r.instanceStatus,
      bizDate: r.bizDate,
      traceId: r.traceId,
      errorCode: (r as { errorCode?: string | null }).errorCode ?? null,
      errorMessage: (r as { errorMessage?: string | null }).errorMessage ?? null,
      url: typeof window !== 'undefined' ? window.location.href : undefined,
    })
    if (await copyText(text)) {
      ElMessage.success(opts.t('monitor.troubleshootSummaryCopied'))
    }
  }

  async function confirmRerun() {
    if (!opts.canWriteSystem.value || !opts.ensureWriteAvailable()) return
    const r = opts.row.value
    if (!r) return
    const action = captureInstanceAction(r)
    try {
      await confirmDanger({
        verb: opts.t('monitor.rerunConfirmVerb'),
        target: opts.t('monitor.confirmInstanceTarget', { no: r.instanceNo }),
        consequence: opts.t('monitor.rerunConfirmConsequence'),
        confirmButtonText: opts.t('monitor.rerunConfirmButton'),
      })
    } catch {
      return
    }
    if (!action.isCurrent() || !opts.isTerminal.value) return
    rerunLoading.value = true
    try {
      const commandNo = await instanceApi.retry(r.instanceNo, action.tenantId, r.jobCode, r.bizDate)
      if (!action.isCurrent()) return
      const receipt = await resolveRerunCommandReceipt({
        commandNo,
        tenantId: action.tenantId,
        isCurrent: action.isCurrent,
        fetchStatus: (cmdNo, tId) => instanceApi.getCompensationCommandStatus(cmdNo, tId, true),
      })
      if (!receipt || !action.isCurrent()) return
      const openBizDateList = () => {
        void opts.router.push({
          path: ROUTE_PATHS.jobInstances,
          query: { exactJobCode: r.jobCode, bizDate: r.bizDate, range: 'all' },
        })
      }
      if (receipt.kind === 'materialized') {
        const instanceLabel = receipt.newInstanceNo || `#${receipt.newJobInstanceId}`
        showCreateSuccess({
          title: opts.t('monitor.rerunMaterializedTitle'),
          message: opts.t('monitor.rerunMaterializedMessage', {
            code: r.jobCode,
            newInstance: instanceLabel,
            commandNo: receipt.commandNo,
          }),
          primary: {
            label: opts.t('monitor.rerunGoNewInstance'),
            onClick: () => {
              void opts.router.push(`/monitor/job-instances/${receipt.newJobInstanceId}`)
            },
          },
          secondary: { label: opts.t('monitor.rerunGoList'), onClick: openBizDateList },
        })
        return
      }
      if (receipt.kind === 'failed') {
        const reason =
          receipt.errorMessage?.trim() || receipt.errorCode?.trim() || receipt.commandStatus
        ElMessage.error(
          opts.t('monitor.rerunCommandFailed', {
            commandNo: receipt.commandNo,
            reason,
          }),
        )
        return
      }
      const pendingMessage =
        receipt.kind === 'pending'
          ? opts.t('monitor.rerunPendingMessage', {
              no: r.instanceNo,
              code: r.jobCode,
              commandNo: receipt.commandNo,
            })
          : opts.t('monitor.rerunSuccessMessage', { no: r.instanceNo, code: r.jobCode })
      showCreateSuccess({
        title: opts.t('monitor.rerunSuccessTitle'),
        message: pendingMessage,
        primary: { label: opts.t('monitor.rerunGoList'), onClick: openBizDateList },
        secondary: { label: opts.t('monitor.rerunStay'), onClick: () => opts.reloadAll() },
      })
    } finally {
      if (action.isCurrentTarget()) rerunLoading.value = false
    }
  }

  async function confirmRetryFailedPartitions() {
    if (!opts.canWriteSystem.value || !opts.ensureWriteAvailable()) return
    const r = opts.row.value
    if (!r) return
    const action = captureInstanceAction(r)
    try {
      await confirmDanger({
        verb: opts.t('monitor.detailRetryFailedPartitions'),
        target: opts.t('monitor.detailRetryFailedPartitionsTarget', { no: r.instanceNo }),
        consequence: opts.t('monitor.detailRetryFailedPartitionsConsequence'),
        confirmButtonText: opts.t('common.confirm'),
      })
    } catch {
      return
    }
    if (!action.isCurrent() || !opts.canRetryFailedPartitions.value) return
    retryFailedPartitionsLoading.value = true
    try {
      await instanceApi.retryFailedPartitions(r.id, action.tenantId)
      if (!action.isCurrent()) return
      ElMessage.success(opts.t('monitor.detailRetryFailedPartitionsOk'))
      await Promise.all([opts.reloadAll(), opts.reloadSteps()])
    } finally {
      if (action.isCurrentTarget()) retryFailedPartitionsLoading.value = false
    }
  }

  async function changeLifecycle() {
    const action = opts.lifecycleAction.value
    const target = opts.row.value
    if (!action || !target || !opts.canWriteSystem.value) return
    const context = captureInstanceAction(target)
    try {
      await confirmDanger({
        verb: opts.t(`runControl.${action}`),
        target: target.instanceNo,
        consequence: opts.t(`runControl.${action}Hint`),
      })
      if (!context.isCurrent() || action !== opts.lifecycleAction.value) return
      lifecycleLoading.value = true
      await instanceApi[action](target.id, context.tenantId)
      if (context.isCurrent()) await opts.reloadAll()
    } catch {
      /* 取消或接口错误由确认框/统一拦截器处理 */
    } finally {
      if (context.isCurrentTarget()) lifecycleLoading.value = false
    }
  }

  async function confirmCancel() {
    if (!opts.canWriteSystem.value || !opts.ensureWriteAvailable()) return
    const r = opts.row.value
    if (!r) return
    const action = captureInstanceAction(r)
    const isRunning = r.instanceStatus === 'RUNNING'
    try {
      await confirmDanger({
        verb: opts.t(isRunning ? 'monitor.cancelConfirmRequestVerb' : 'monitor.cancelConfirmVerb'),
        target: opts.t('monitor.confirmInstanceTarget', { no: r.instanceNo }),
        consequence: opts.t(
          isRunning ? 'monitor.cancelRunningConsequence' : 'monitor.cancelQueuedConsequence',
        ),
        irreversible: true,
        confirmButtonText: opts.t(
          isRunning ? 'monitor.cancelConfirmButton' : 'monitor.cancelConfirmQueuedButton',
        ),
      })
    } catch {
      return
    }
    if (!action.isCurrent() || !canCancelInstance(opts.row.value?.instanceStatus ?? '')) return
    cancelLoading.value = true
    try {
      const result = await instanceApi.cancel(r.id, action.tenantId)
      if (!action.isCurrent()) return
      const outcome = resolveInstanceCancelOutcome(result.status)
      if (outcome === 'requested') {
        ElMessage.success(
          opts.t('monitor.instanceCancelRequested', {
            no: r.instanceNo,
            count: result.cancelRequestedTasks ?? 0,
          }),
        )
      } else if (outcome === 'completed') {
        ElMessage.success(opts.t('monitor.instanceCanceled', { no: r.instanceNo }))
      } else {
        ElMessage.success(
          opts.t('monitor.instanceCancelAccepted', { no: r.instanceNo, status: result.status }),
        )
      }
      await opts.reloadAll()
    } finally {
      if (action.isCurrentTarget()) cancelLoading.value = false
    }
  }

  async function confirmTerminate() {
    if (!opts.canWriteSystem.value || !opts.ensureWriteAvailable()) return
    const r = opts.row.value
    if (!r) return
    const action = captureInstanceAction(r)
    try {
      await confirmDanger({
        verb: opts.t('monitor.terminateVerb'),
        target: opts.t('monitor.terminateTarget', { no: r.instanceNo }),
        consequence: opts.t('monitor.terminateConsequence'),
        irreversible: true,
      })
    } catch {
      return
    }
    if (!action.isCurrent() || !canTerminateInstance(opts.row.value?.instanceStatus ?? '')) return
    terminateLoading.value = true
    try {
      await instanceApi.terminate(r.id, action.tenantId)
      if (!action.isCurrent()) return
      ElMessage.success(opts.t('monitor.terminateSuccess', { no: r.instanceNo }))
      await opts.reloadAll()
    } finally {
      if (action.isCurrentTarget()) terminateLoading.value = false
    }
  }

  return {
    rerunLoading,
    cancelLoading,
    lifecycleLoading,
    terminateLoading,
    retryFailedPartitionsLoading,
    resetActionState,
    copyInstanceSummary,
    confirmRerun,
    confirmRetryFailedPartitions,
    changeLifecycle,
    confirmCancel,
    confirmTerminate,
  }
}
