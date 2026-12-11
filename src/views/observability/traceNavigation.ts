import { ROUTE_PATHS } from '@/constants/routes'
import type { LocationQuery, RouteLocationRaw } from 'vue-router'
import { structuredSummary } from '@/utils/structuredSummary'

export type TraceDomainKey =
  | 'jobInstance'
  | 'workflowRun'
  | 'workflowNodeRun'
  | 'file'
  | 'filePipeline'
  | 'audit'
  | 'operationAudit'
  | 'executionLog'
  | 'outbox'
  | 'alert'
  | 'deadLetter'

export type TraceStatusTone = 'success' | 'danger' | 'warning' | 'info'

/** 后端时间线 source 到前端领域 key 的映射。 */
export const TRACE_SOURCE_DOMAINS: Record<string, TraceDomainKey> = {
  JOB_INSTANCE: 'jobInstance',
  WORKFLOW_RUN: 'workflowRun',
  WORKFLOW_NODE_RUN: 'workflowNodeRun',
  FILE_RECORD: 'file',
  FILE_PIPELINE: 'filePipeline',
  FILE_AUDIT: 'audit',
  OPERATION_AUDIT: 'operationAudit',
  EXECUTION_LOG: 'executionLog',
  OUTBOX_DELIVERY: 'outbox',
  ALERT: 'alert',
  DEAD_LETTER: 'deadLetter',
}

export interface TraceTargetOptions {
  traceId: string
  referenceId?: number | string | null
  workflowRunId?: number | string | null
  jobInstanceId?: number | string | null
}

function normalizedId(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return ''
  const text = String(value).trim()
  return text && text !== '0' ? text : ''
}

/**
 * 将链路诊断领域或单条时间线事件解析为带查询条件和 fromTrace 来源的目标路由。
 * 目标页依据 traceId / 对应 ID 自动带入过滤，并依据 fromTrace 展示一键返回条。
 */
export function resolveTraceTargetRoute(
  domain: TraceDomainKey | string,
  options: TraceTargetOptions,
): RouteLocationRaw | null {
  const traceId = options.traceId.trim()
  if (!traceId) return null
  const refId = normalizedId(options.referenceId)
  const wfRunId = normalizedId(options.workflowRunId)
  const jobId = normalizedId(options.jobInstanceId)

  switch (domain) {
    case 'jobInstance':
      if (refId) {
        return { path: `/monitor/job-instances/${refId}`, query: { fromTrace: traceId } }
      }
      return { path: ROUTE_PATHS.jobInstances, query: { traceId, fromTrace: traceId } }

    case 'workflowRun':
      if (refId) {
        return { path: `/monitor/workflow-runs/${refId}`, query: { fromTrace: traceId } }
      }
      return { path: '/monitor/workflow-runs', query: { traceId, fromTrace: traceId } }

    case 'workflowNodeRun':
      if (wfRunId) {
        return { path: `/monitor/workflow-runs/${wfRunId}`, query: { fromTrace: traceId } }
      }
      return { path: '/monitor/workflow-runs', query: { traceId, fromTrace: traceId } }

    case 'file':
      return {
        path: '/files/list',
        query: refId
          ? { fileId: refId, traceId, fromTrace: traceId }
          : { traceId, fromTrace: traceId },
      }

    case 'filePipeline':
      return {
        path: '/files/pipeline-obs',
        query: refId
          ? { pipelineInstanceId: refId, traceId, fromTrace: traceId }
          : { traceId, fromTrace: traceId },
      }

    case 'audit':
      return {
        path: '/observability/queries',
        query: { tab: 'executionLogs', traceId, fromTrace: traceId },
      }

    case 'executionLog':
      if (jobId) {
        return {
          path: `/monitor/job-instances/${jobId}`,
          query: { tab: 'logs', fromTrace: traceId },
        }
      }
      return {
        path: '/observability/queries',
        query: { tab: 'executionLogs', traceId, fromTrace: traceId },
      }

    case 'operationAudit':
      return {
        path: '/observability/audit',
        query: { traceId, fromTrace: traceId },
      }

    case 'outbox':
      return {
        path: '/observability/outbox',
        query: { tab: 'delivery', traceId, fromTrace: traceId },
      }

    case 'alert':
      return {
        path: '/observability/alerts',
        query: { traceId, fromTrace: traceId },
      }

    case 'deadLetter':
      return {
        path: '/observability/queries',
        query: refId
          ? { tab: 'deadLetters', traceId, deadLetterId: refId, fromTrace: traceId }
          : { tab: 'deadLetters', traceId, fromTrace: traceId },
      }

    default:
      return null
  }
}

const DANGER_TOKENS = [
  'FAIL',
  'ERROR',
  'REJECT',
  'EXHAUST',
  'TIMEOUT',
  'CANCEL',
  'TERMINAT',
  'GIVE_UP',
  'CRITICAL',
  'DEAD',
]
const SUCCESS_TOKENS = [
  'SUCCESS',
  'SUCCEED',
  'COMPLET',
  'READY',
  'DONE',
  'DELIVER',
  'PUBLISH',
  'RESOLVED',
  'CLOSED',
  'ACTIVE',
]
const WARNING_TOKENS = [
  'REPLAY',
  'RETRY',
  'RUN',
  'PEND',
  'WAIT',
  'PROCESS',
  'PARTIAL',
  'WARN',
  'OPEN',
  'NEW',
  'DISPATCH',
]

/** 根据状态码推导统一的语义色调。 */
export function resolveTimelineStatusTone(status: string | null | undefined): TraceStatusTone {
  if (!status) return 'info'
  const upper = status.trim().toUpperCase()
  if (!upper) return 'info'
  if (DANGER_TOKENS.some((token) => upper.includes(token))) return 'danger'
  if (SUCCESS_TOKENS.some((token) => upper.includes(token))) return 'success'
  if (WARNING_TOKENS.some((token) => upper.includes(token))) return 'warning'
  return 'info'
}

/** 格式化时间线消息：JSON 对象自动转为键值对摘要，普通文本保持原文。 */
export function formatTimelineMessage(message: string | null | undefined): string {
  if (!message) return ''
  const trimmed = message.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return structuredSummary(trimmed, 240)
  }
  return trimmed
}

/** 从路由 query 安全读取 fromTrace 参数。 */
export function readFromTraceQuery(query: LocationQuery | Record<string, unknown>): string {
  const raw = query.fromTrace
  if (Array.isArray(raw)) return String(raw[0] ?? '').trim()
  return typeof raw === 'string' ? raw.trim() : ''
}
