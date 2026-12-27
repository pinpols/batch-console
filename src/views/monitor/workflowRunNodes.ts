import type { DeepReadonly } from 'vue'
import type { WorkflowExecutionProgress } from '@/api/workflowRuns'
import type { ConsoleWorkflowNodeRunResponse } from '@/types/console-api'
import { executionNodeDisplayStatus } from '@/utils/workflowExecutionGraph'
import { fmtDuration } from '@/utils/datetime'
import { workflowNodeSkipReasonText } from './workflowNodeSkipReason'

export const VIRTUAL_WORKFLOW_NODE_TYPES = new Set(['START', 'END'])
export const FAILED_NODE_STATUSES = new Set(['FAILED', 'PARTIAL_FAILED', 'ERROR'])
export const SUCCESS_NODE_STATUSES = new Set(['SUCCESS', 'COMPLETED', 'SUCCEEDED'])
export const RUNNING_NODE_STATUSES = new Set(['RUNNING', 'EXECUTING', 'WAITING', 'READY', 'PAUSED'])

export interface UnifiedWorkflowNodeItem {
  nodeCode: string
  displayName: string
  nodeType: string
  displayStatus: string
  isFailed: boolean
  isSuccess: boolean
  isRunning: boolean
  isSkipped: boolean
  durationText: string
  subline: string
  partitionSummary: string | null
  runRow: ConsoleWorkflowNodeRunResponse | null
}

/** 合并冻结执行图与节点运行分页记录，过滤 START/END 虚拟起止节点，保证图/列表/右侧检查器三端同源 */
export function buildUnifiedWorkflowNodes(
  graphNodes: readonly DeepReadonly<WorkflowExecutionProgress['nodes'][number]>[] | undefined,
  nodeRuns: readonly ConsoleWorkflowNodeRunResponse[],
  t: (key: string, params?: Record<string, unknown>) => string,
): UnifiedWorkflowNodeItem[] {
  const runByCode = new Map<string, ConsoleWorkflowNodeRunResponse>()
  for (const r of nodeRuns) {
    if (!r.nodeCode) continue
    const prev = runByCode.get(r.nodeCode)
    if (!prev || (r.id ?? 0) >= (prev.id ?? 0)) runByCode.set(r.nodeCode, r)
  }

  const items: UnifiedWorkflowNodeItem[] = []
  const seen = new Set<string>()

  for (const gn of graphNodes ?? []) {
    if (!gn.nodeCode || VIRTUAL_WORKFLOW_NODE_TYPES.has((gn.nodeType ?? '').toUpperCase())) {
      continue
    }
    seen.add(gn.nodeCode)
    const rr = runByCode.get(gn.nodeCode) ?? null
    const status = (
      rr?.nodeStatus ||
      executionNodeDisplayStatus(gn) ||
      'NOT_EXECUTED'
    ).toUpperCase()
    const isFailed = FAILED_NODE_STATUSES.has(status)
    const isSuccess = SUCCESS_NODE_STATUSES.has(status)
    const isRunning = RUNNING_NODE_STATUSES.has(status)
    const partitionSummary =
      gn.expectedPartitions != null && gn.expectedPartitions > 0
        ? `${t('workflowProgress.partitions')}: ${gn.completedPartitions ?? 0} / ${gn.expectedPartitions}`
        : null
    const reason = rr
      ? [
          rr.errorCode ? `[${rr.errorCode}]` : '',
          rr.errorMessage,
          workflowNodeSkipReasonText(rr, t),
        ]
          .filter(Boolean)
          .join(' ')
      : ''
    items.push({
      nodeCode: gn.nodeCode,
      displayName: gn.nodeName || gn.nodeCode,
      nodeType: rr?.nodeType || gn.nodeType || 'JOB',
      displayStatus: status,
      isFailed,
      isSuccess,
      isRunning,
      isSkipped: !isFailed && !isSuccess && !isRunning,
      durationText: rr?.durationMs != null ? fmtDuration(rr.durationMs) : '—',
      subline:
        reason || (rr?.jobInstanceId ? `#${rr.jobInstanceId} · ${gn.nodeCode}` : gn.nodeCode),
      partitionSummary,
      runRow: rr,
    })
  }

  for (const rr of nodeRuns) {
    if (
      !rr.nodeCode ||
      seen.has(rr.nodeCode) ||
      VIRTUAL_WORKFLOW_NODE_TYPES.has((rr.nodeType ?? '').toUpperCase())
    ) {
      continue
    }
    const status = (rr.nodeStatus ?? 'PENDING').toUpperCase()
    const isFailed = FAILED_NODE_STATUSES.has(status)
    const isSuccess = SUCCESS_NODE_STATUSES.has(status)
    const isRunning = RUNNING_NODE_STATUSES.has(status)
    const reason = [
      rr.errorCode ? `[${rr.errorCode}]` : '',
      rr.errorMessage,
      workflowNodeSkipReasonText(rr, t),
    ]
      .filter(Boolean)
      .join(' ')
    items.push({
      nodeCode: rr.nodeCode,
      displayName: rr.nodeCode,
      nodeType: rr.nodeType || 'JOB',
      displayStatus: status,
      isFailed,
      isSuccess,
      isRunning,
      isSkipped: !isFailed && !isSuccess && !isRunning,
      durationText: rr.durationMs != null ? fmtDuration(rr.durationMs) : '—',
      subline: reason || (rr.jobInstanceId ? `#${rr.jobInstanceId} · ${rr.nodeCode}` : rr.nodeCode),
      partitionSummary: null,
      runRow: rr,
    })
  }

  return items
}
