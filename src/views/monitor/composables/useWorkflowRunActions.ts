import { computed, h, ref, type ComputedRef, type Ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { copyText } from '@/utils/clipboard'
import { formatWorkflowRunTroubleshootSummary } from '@/utils/troubleshootSummary'
import { confirmDanger } from '@/composables/useDangerConfirm'
import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
import { jobApi } from '@/api/job'
import {
  cancelWorkflowRun,
  pauseWorkflowRun,
  resumeWorkflowRun,
  terminateWorkflowRun,
  skipWorkflowRunNode,
  previewWholeWorkflowReplay,
  submitWholeWorkflowReplay,
  type WorkflowRunReplayRequest,
} from '@/api/workflowRuns'
import { canCancelWorkflowExecution, canTerminateWorkflowExecution } from '@/utils/runControls'
import { canSkipWorkflowNode } from '../canSkipWorkflowNode'
import { canReplayFailedWorkflowJobNode } from '../canReplayFailedWorkflowJobNode'
import { canReplayWholeWorkflowRun } from '../canReplayWholeWorkflowRun'
import { describeWholeWorkflowReplay } from '../workflowReplayPreviewText'
import type {
  ConsoleWorkflowNodeRunResponse,
  ConsoleWorkflowRunResponse,
} from '@/types/console-api'

type TranslateFn = (key: string, params?: Record<string, unknown>) => string

export interface UseWorkflowRunActionsOptions {
  t: TranslateFn
  te: (key: string) => boolean
  tenantId: () => string
  routeName: () => unknown
  operatorKey: () => string | undefined
  runId: ComputedRef<number>
  run: Ref<ConsoleWorkflowRunResponse | null>
  nodeRuns: Ref<ConsoleWorkflowNodeRunResponse[]>
  canWriteSystem: ComputedRef<boolean>
  lifecycleAction: ComputedRef<'pause' | 'resume' | null>
  reloadRun: () => Promise<void>
}

export function useWorkflowRunActions(opts: UseWorkflowRunActionsOptions) {
  const actionScope = useTenantRequestScope()
  const actionLoading = ref(false)
  const wholeReplayLoading = ref(false)
  const replayNodeLoadingId = ref<number | null>(null)
  const actionPending = computed(
    () => actionLoading.value || wholeReplayLoading.value || replayNodeLoadingId.value !== null,
  )

  function resetActionState() {
    actionScope.begin()
    actionLoading.value = false
    wholeReplayLoading.value = false
    replayNodeLoadingId.value = null
  }

  function captureRunAction() {
    const scope = actionScope.begin()
    const requestedRun = opts.runId.value
    const requestedRoute = opts.routeName()
    const operator = opts.operatorKey()
    const isCurrentTarget = () =>
      actionScope.isCurrent(scope) &&
      requestedRun === opts.runId.value &&
      requestedRoute === opts.routeName()
    const isCurrent = () =>
      isCurrentTarget() && opts.canWriteSystem.value && operator === opts.operatorKey()
    return { isCurrentTarget, isCurrent }
  }

  async function copyRunSummary() {
    const r = opts.run.value
    if (!r) return
    const failed = opts.nodeRuns.value
      .filter((n) => n.nodeStatus === 'FAILED' || n.nodeStatus === 'PARTIAL_FAILED')
      .map((n) => ({
        nodeCode: n.nodeCode ?? '',
        status: n.nodeStatus,
        errorCode: (n as { errorCode?: string | null }).errorCode ?? null,
      }))
    const text = formatWorkflowRunTroubleshootSummary({
      tenantId: opts.tenantId(),
      runId: r.id,
      workflowCode: r.workflowDefinitionId ? `def#${r.workflowDefinitionId}` : undefined,
      status: r.runStatus,
      bizDate: r.bizDate,
      traceId: r.traceId,
      failedNodes: failed,
      url: typeof window !== 'undefined' ? window.location.href : undefined,
    })
    if (await copyText(text)) {
      ElMessage.success(opts.t('monitor.troubleshootSummaryCopied'))
    }
  }

  async function changeLifecycle() {
    const action = opts.lifecycleAction.value
    if (!action || actionPending.value) return
    const tenantId = opts.tenantId()
    const targetId = opts.runId.value
    const context = captureRunAction()
    if (!context.isCurrent()) return
    try {
      await confirmDanger({
        verb: opts.t(`runControl.${action}`),
        target: opts.t('monitor.runCancelTarget', { id: targetId }),
        consequence: opts.t(`runControl.${action}Hint`),
      })
      if (!context.isCurrent()) return
      if (
        tenantId !== opts.tenantId() ||
        targetId !== opts.runId.value ||
        action !== opts.lifecycleAction.value
      )
        return
      actionLoading.value = true
      const request = action === 'pause' ? pauseWorkflowRun : resumeWorkflowRun
      await request(targetId, tenantId)
      if (!context.isCurrent()) return
      if (tenantId === opts.tenantId() && targetId === opts.runId.value) await opts.reloadRun()
    } catch {
      /* 取消或接口错误由确认框/统一拦截器处理 */
    } finally {
      if (context.isCurrentTarget()) actionLoading.value = false
    }
  }

  async function confirmCancel() {
    if (
      !canCancelWorkflowExecution(opts.run.value?.runStatus, opts.canWriteSystem.value) ||
      actionPending.value
    )
      return
    const requestedTenantId = opts.tenantId()
    const requestedRunId = opts.runId.value
    const context = captureRunAction()
    if (!context.isCurrent()) return
    try {
      await confirmDanger({
        verb: opts.t('monitor.runCancelVerb'),
        target: opts.t('monitor.runCancelTarget', { id: requestedRunId }),
        consequence: opts.t('monitor.runCancelConsequence'),
        confirmButtonText: opts.t('monitor.runCancelButton'),
      })
      if (!context.isCurrent()) return
      if (
        requestedTenantId !== opts.tenantId() ||
        requestedRunId !== opts.runId.value ||
        !canCancelWorkflowExecution(opts.run.value?.runStatus, opts.canWriteSystem.value)
      )
        return
      actionLoading.value = true
      await cancelWorkflowRun(requestedRunId, requestedTenantId)
      if (!context.isCurrent()) return
      if (requestedTenantId !== opts.tenantId() || requestedRunId !== opts.runId.value) return
      ElMessage.success(opts.t('monitor.runCanceled'))
      await opts.reloadRun()
    } catch {
      /* cancel */
    } finally {
      if (context.isCurrentTarget()) actionLoading.value = false
    }
  }

  async function confirmTerminate() {
    if (
      !canTerminateWorkflowExecution(opts.run.value?.runStatus, opts.canWriteSystem.value) ||
      actionPending.value
    )
      return
    const requestedTenantId = opts.tenantId()
    const requestedRunId = opts.runId.value
    const context = captureRunAction()
    if (!context.isCurrent()) return
    try {
      await confirmDanger({
        verb: opts.t('monitor.runTerminateVerb'),
        target: opts.t('monitor.runTerminateTarget', { id: requestedRunId }),
        consequence: opts.t('monitor.runTerminateConsequence'),
        irreversible: true,
      })
      if (!context.isCurrent()) return
      if (
        requestedTenantId !== opts.tenantId() ||
        requestedRunId !== opts.runId.value ||
        !canTerminateWorkflowExecution(opts.run.value?.runStatus, opts.canWriteSystem.value)
      )
        return
      actionLoading.value = true
      await terminateWorkflowRun(requestedRunId, requestedTenantId)
      if (!context.isCurrent()) return
      if (requestedTenantId !== opts.tenantId() || requestedRunId !== opts.runId.value) return
      ElMessage.success(opts.t('monitor.runTerminated'))
      await opts.reloadRun()
    } catch {
      /* cancel */
    } finally {
      if (context.isCurrentTarget()) actionLoading.value = false
    }
  }

  async function confirmSkipNode(row: ConsoleWorkflowNodeRunResponse) {
    if (
      !opts.canWriteSystem.value ||
      !['RUNNING', 'FAILED'].includes(opts.run.value?.runStatus ?? '') ||
      actionPending.value
    )
      return
    const requestedTenantId = opts.tenantId()
    const requestedRunId = opts.runId.value
    const requestedNodeId = row.id
    const requestedNodeCode = row.nodeCode
    const requestedNodeStatus = row.nodeStatus
    const context = captureRunAction()
    if (!context.isCurrent()) return
    try {
      const skipTarget = opts.t('monitor.skipNodeTarget', { code: requestedNodeCode })
      const promptTitle = `${opts.t('monitor.skipNodeVerb')} ${skipTarget}`
      const { value: enteredReason } = await ElMessageBox.prompt(
        opts.t('monitor.skipNodeConsequence'),
        promptTitle,
        {
          inputType: 'textarea',
          inputPlaceholder: opts.t('monitor.skipNodeReasonPlaceholder'),
          inputValidator: (value: string) => {
            const normalizedReason = value.trim()
            if (!normalizedReason) return opts.t('monitor.skipNodeReasonRequired')
            if (normalizedReason.length > 1024) return opts.t('monitor.skipNodeReasonTooLong')
            return true
          },
          confirmButtonText: opts.t('monitor.skipNodeButton'),
          cancelButtonText: opts.t('common.cancel'),
        },
      )
      if (!context.isCurrent()) return
      const reason = enteredReason.trim()
      const currentNode = opts.nodeRuns.value.find((node) => node.id === requestedNodeId)
      if (
        requestedTenantId !== opts.tenantId() ||
        requestedRunId !== opts.runId.value ||
        !opts.canWriteSystem.value ||
        !['RUNNING', 'FAILED'].includes(opts.run.value?.runStatus ?? '') ||
        currentNode?.nodeCode !== requestedNodeCode ||
        currentNode.nodeStatus !== requestedNodeStatus ||
        !canSkipWorkflowNode(currentNode.nodeStatus)
      )
        return
      await skipWorkflowRunNode(requestedRunId, requestedTenantId, requestedNodeCode, reason)
      if (!context.isCurrent()) return
      if (requestedTenantId !== opts.tenantId() || requestedRunId !== opts.runId.value) return
      ElMessage.success(opts.t('monitor.skipNodeSuccess'))
      await opts.reloadRun()
    } catch {
      /* cancel */
    }
  }

  async function confirmReplayFailedNode(row: ConsoleWorkflowNodeRunResponse) {
    const sourceRun = opts.run.value
    if (!opts.canWriteSystem.value || !sourceRun || !row.jobInstanceId || actionPending.value)
      return
    if (
      !canReplayFailedWorkflowJobNode(
        sourceRun.runStatus,
        row.nodeType,
        row.nodeStatus,
        row.jobInstanceId,
      )
    )
      return
    const requestedTenantId = opts.tenantId()
    const context = captureRunAction()
    if (!context.isCurrent()) return
    try {
      replayNodeLoadingId.value = row.id
      const reason = opts.t('monitor.replayNodeAuditReason', {
        runId: sourceRun.id,
        code: row.nodeCode,
      })
      const preview = await jobApi.previewFailedWorkflowJobNode({
        tenantId: requestedTenantId,
        workflowRunId: sourceRun.id,
        workflowNodeRunId: row.id,
        reason,
      })
      if (!context.isCurrent()) return
      const previewDetails = opts.t('monitor.replayNodePreviewDetails', {
        jobCode: preview.jobCode,
        bizDate: preview.bizDate,
        sourceRunId: preview.sourceWorkflowRunId,
        sourceNodeRunId: preview.sourceWorkflowNodeRunId,
        sourceJobInstanceId: preview.sourceJobInstanceId,
        sourceNodeRunSeq: preview.sourceNodeRunSeq ?? opts.t('monitor.replayNodeUnknownValue'),
        configVersion: preview.sourceConfigVersion ?? opts.t('monitor.replayNodeUnknownValue'),
        configVersionPolicy: preview.configVersionPolicy,
        resultPolicy: preview.resultPolicy,
        warnings: preview.warnings.join(' '),
      })
      await confirmDanger({
        verb: opts.t('monitor.replayNodeVerb'),
        target: opts.t('monitor.replayNodeTarget', { code: preview.sourceNodeCode }),
        consequence: `${opts.t('monitor.replayNodeConsequence')} ${previewDetails}`,
        irreversible: true,
        confirmButtonText: opts.t('monitor.nodeActionReplayJob'),
      })
      if (!context.isCurrent()) return
      const currentNode = opts.nodeRuns.value.find((node) => node.id === row.id)
      if (
        opts.tenantId() !== requestedTenantId ||
        opts.run.value?.id !== sourceRun.id ||
        !opts.canWriteSystem.value ||
        !currentNode ||
        currentNode.jobInstanceId !== row.jobInstanceId ||
        !canReplayFailedWorkflowJobNode(
          opts.run.value.runStatus,
          currentNode.nodeType,
          currentNode.nodeStatus,
          currentNode.jobInstanceId,
        )
      )
        return
      await jobApi.replayFailedWorkflowJobNode({
        tenantId: requestedTenantId,
        jobCode: preview.jobCode,
        bizDate: preview.bizDate,
        compensationType: 'WORKFLOW_NODE',
        targetId: row.id,
        sourceWorkflowRunId: sourceRun.id,
        sourceWorkflowNodeRunId: row.id,
        reason,
        operationKey: preview.operationKey,
        previewToken: preview.previewToken,
        resultPolicy: preview.resultPolicy,
        configVersionPolicy: preview.configVersionPolicy,
        ...(preview.configVersion == null ? {} : { configVersion: preview.configVersion }),
      })
      if (!context.isCurrent()) return
      ElMessage.success(opts.t('monitor.replayNodeSuccess'))
      await opts.reloadRun()
    } catch {
      /* replay */
    } finally {
      if (context.isCurrentTarget()) replayNodeLoadingId.value = null
    }
  }

  async function confirmReplayWholeWorkflow() {
    const sourceRun = opts.run.value
    if (
      !opts.canWriteSystem.value ||
      !sourceRun ||
      !canReplayWholeWorkflowRun(sourceRun.runStatus) ||
      actionPending.value
    )
      return
    const requestedTenantId = opts.tenantId()
    const context = captureRunAction()
    if (!context.isCurrent()) return
    try {
      wholeReplayLoading.value = true
      const reason = opts.t('monitor.replayWholeWorkflowAuditReason', { runId: sourceRun.id })
      const preview = await previewWholeWorkflowReplay({
        tenantId: requestedTenantId,
        workflowRunId: sourceRun.id,
        reason,
      })
      if (!context.isCurrent()) return
      const previewText = describeWholeWorkflowReplay(preview, opts.t, opts.te)
      if (previewText.blocked) {
        const blockedIntro = opts.t('monitor.replayWholeWorkflowBlockedIntro')
        const blockedNodeItems = previewText.items.map((item) => h('li', item))
        const blockedMessage = h('div', { class: 'replay-preview' }, [
          h('p', previewText.header),
          h('p', blockedIntro),
          h('ul', blockedNodeItems),
        ])
        await ElMessageBox.alert(
          blockedMessage,
          opts.t('monitor.replayWholeWorkflowBlockedTitle'),
          {
            type: 'warning',
            confirmButtonText: opts.t('common.close'),
          },
        )
        return
      }
      const previewDetails = [previewText.header, ...previewText.items].join('\n')
      await confirmDanger({
        verb: opts.t('monitor.replayWholeWorkflowVerb'),
        target: opts.t('monitor.replayWholeWorkflowTarget', { runId: sourceRun.id }),
        consequence: `${opts.t('monitor.replayWholeWorkflowConsequence')}\n${previewDetails}`,
        irreversible: true,
        confirmButtonText: opts.t('monitor.replayWholeWorkflowButton'),
      })
      if (!context.isCurrent()) return
      if (
        opts.tenantId() !== requestedTenantId ||
        opts.run.value?.id !== sourceRun.id ||
        !opts.canWriteSystem.value ||
        !canReplayWholeWorkflowRun(opts.run.value.runStatus)
      )
        return
      const request: WorkflowRunReplayRequest = {
        tenantId: requestedTenantId,
        workflowRunId: sourceRun.id,
        reason,
        resultPolicy: preview.resultPolicy as WorkflowRunReplayRequest['resultPolicy'],
        configVersionPolicy:
          preview.configVersionPolicy as WorkflowRunReplayRequest['configVersionPolicy'],
        ...(preview.configVersion == null ? {} : { configVersion: preview.configVersion }),
        operationKey: preview.operationKey,
        previewToken: preview.previewToken,
      }
      const submission = await submitWholeWorkflowReplay(request, preview.operationKey)
      if (!context.isCurrent()) return
      ElMessage.success(
        opts.t('monitor.replayWholeWorkflowSuccess', { approvalNo: submission.approvalNo }),
      )
      await opts.reloadRun()
    } catch {
      /* user cancelled or request failed */
    } finally {
      if (context.isCurrentTarget()) wholeReplayLoading.value = false
    }
  }

  return {
    actionLoading,
    wholeReplayLoading,
    replayNodeLoadingId,
    actionPending,
    resetActionState,
    copyRunSummary,
    changeLifecycle,
    confirmCancel,
    confirmTerminate,
    confirmSkipNode,
    confirmReplayFailedNode,
    confirmReplayWholeWorkflow,
  }
}
