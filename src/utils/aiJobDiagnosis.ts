import { ROUTE_PATHS } from '@/constants/routes'
import type {
  ConsoleJobInstanceResponse,
  ConsoleJobStepInstanceResponse,
} from '@/types/console-api'
import type { DiagnosisNextAction } from '@/utils/aiWorkflowDiagnosis'

export type JobDiagnosisCategory =
  'STEP_FAILED' | 'SLA_BREACHED' | 'RETRYING' | 'WAITING_OR_QUEUED' | 'RUNNING' | 'COMPLETED'

export interface JobMetricComparisonRow {
  id: string
  metricKey: string
  baselineText: string
  actualText: string
  tone: 'normal' | 'warn' | 'danger' | 'ok'
}

export interface JobStepComparisonRow {
  id: number
  stepCode: string
  stepStatus: string
  retryCount: number
  durationSeconds: number | null
  errorCode: string
}

export interface JobInstanceDiagnosis {
  jobInstanceId: number
  jobCode: string
  bizDate: string
  instanceStatus: string
  queueCode: string
  workerGroup: string
  collectedAt: string
  primaryCategory: JobDiagnosisCategory
  reasonKey: string
  reasonParams: Record<string, string | number>
  failedStepCount: number
  totalStepCount: number
  totalRetries: number
  comparisonRows: JobMetricComparisonRow[]
  stepRows: JobStepComparisonRow[]
  nextActions: DiagnosisNextAction[]
}

const FAILED_STATUSES = new Set(['FAILED', 'FAILED_DRY_RUN', 'TERMINATED', 'CANCELLED'])
const WAITING_STATUSES = new Set(['PENDING', 'WAITING', 'WAITING_DEPENDENCY', 'READY', 'PAUSED'])
const SUCCESS_STATUSES = new Set(['SUCCESS', 'SUCCESS_DRY_RUN', 'SKIPPED'])

function elapsedSeconds(
  startedAt?: string | null,
  finishedAt?: string | null,
  nowIso?: string,
): number | null {
  if (!startedAt) return null
  const startMs = Date.parse(startedAt)
  if (!Number.isFinite(startMs)) return null
  const endMs = finishedAt ? Date.parse(finishedAt) : nowIso ? Date.parse(nowIso) : Date.now()
  if (!Number.isFinite(endMs) || endMs < startMs) return null
  return Math.round((endMs - startMs) / 1000)
}

function formatDuration(seconds: number | null): string {
  if (seconds == null || seconds < 0) return '—'
  if (seconds < 60) return `${seconds}s`
  const mins = Math.floor(seconds / 60)
  const rem = seconds % 60
  return rem ? `${mins}m ${rem}s` : `${mins}m`
}

/**
 * 基于后端已授权返回的作业实例详情与步骤/分片明细，生成 P1 故障诊断卡与耗时/重试对比表。
 */
export function buildJobInstanceDiagnosis(
  instance: ConsoleJobInstanceResponse,
  steps: readonly ConsoleJobStepInstanceResponse[] = [],
  options: { mobile?: boolean; collectedAt?: string } = {},
): JobInstanceDiagnosis {
  const mobile = Boolean(options.mobile)
  const collectedAt = options.collectedAt ?? new Date().toISOString()
  const failedSteps = steps.filter((step) => FAILED_STATUSES.has(step.stepStatus))
  const retryingSteps = steps.filter((step) => step.retryCount > 0)
  const totalRetries = steps.reduce((sum, step) => sum + (step.retryCount || 0), 0)
  const actualDuration = elapsedSeconds(instance.startedAt, instance.finishedAt, collectedAt)
  const expectedDuration =
    instance.expectedDurationSeconds > 0 ? instance.expectedDurationSeconds : null
  const isOverDuration =
    expectedDuration != null && actualDuration != null && actualDuration > expectedDuration

  let primaryCategory: JobDiagnosisCategory = 'COMPLETED'
  let reasonKey = 'aiDiag.jobReasonCompleted'
  let reasonParams: Record<string, string | number> = { status: instance.instanceStatus }

  if (failedSteps.length > 0 || FAILED_STATUSES.has(instance.instanceStatus)) {
    const first = failedSteps[0]
    primaryCategory = 'STEP_FAILED'
    reasonKey = first?.errorCode ? 'aiDiag.jobReasonFailedWithCode' : 'aiDiag.jobReasonFailed'
    reasonParams = {
      job: instance.jobCode,
      step: first?.stepCode ?? instance.instanceNo,
      errorCode: first?.errorCode ?? '',
      failedCount: failedSteps.length || 1,
    }
  } else if (instance.slaAlertedAt || isOverDuration) {
    primaryCategory = 'SLA_BREACHED'
    reasonKey = 'aiDiag.jobReasonSla'
    reasonParams = {
      job: instance.jobCode,
      actual: formatDuration(actualDuration),
      expected: formatDuration(expectedDuration),
    }
  } else if (
    instance.retryFlag ||
    (retryingSteps.length > 0 && !SUCCESS_STATUSES.has(instance.instanceStatus))
  ) {
    primaryCategory = 'RETRYING'
    reasonKey = 'aiDiag.jobReasonRetrying'
    reasonParams = { job: instance.jobCode, retries: totalRetries || 1 }
  } else if (WAITING_STATUSES.has(instance.instanceStatus)) {
    primaryCategory = 'WAITING_OR_QUEUED'
    reasonKey = 'aiDiag.jobReasonWaiting'
    reasonParams = { job: instance.jobCode, queue: instance.queueCode || '—' }
  } else if (!SUCCESS_STATUSES.has(instance.instanceStatus)) {
    primaryCategory = 'RUNNING'
    reasonKey = 'aiDiag.jobReasonRunning'
    reasonParams = { job: instance.jobCode, steps: steps.length }
  }

  const comparisonRows: JobMetricComparisonRow[] = [
    {
      id: 'duration',
      metricKey: 'aiDiag.cmpDuration',
      baselineText: formatDuration(expectedDuration),
      actualText: formatDuration(actualDuration),
      tone: isOverDuration ? 'danger' : actualDuration != null ? 'ok' : 'normal',
    },
    {
      id: 'steps',
      metricKey: 'aiDiag.cmpFailedSteps',
      baselineText: `${steps.length}`,
      actualText: `${failedSteps.length}`,
      tone: failedSteps.length > 0 ? 'danger' : 'ok',
    },
    {
      id: 'retries',
      metricKey: 'aiDiag.cmpRetries',
      baselineText: '0',
      actualText: `${totalRetries}`,
      tone: totalRetries > 0 ? 'warn' : 'ok',
    },
  ]

  const stepRows: JobStepComparisonRow[] = [...steps]
    .sort((a, b) => {
      const aFailed = FAILED_STATUSES.has(a.stepStatus) ? 1 : 0
      const bFailed = FAILED_STATUSES.has(b.stepStatus) ? 1 : 0
      if (aFailed !== bFailed) return bFailed - aFailed
      return (b.retryCount || 0) - (a.retryCount || 0)
    })
    .slice(0, 5)
    .map((step) => ({
      id: step.id,
      stepCode: step.stepCode,
      stepStatus: step.stepStatus,
      retryCount: step.retryCount || 0,
      durationSeconds: elapsedSeconds(step.startedAt, step.finishedAt, collectedAt),
      errorCode: step.errorCode || '',
    }))

  const nextActions: DiagnosisNextAction[] = []
  if (instance.traceId) {
    nextActions.push({
      id: 'job-act-trace',
      kind: 'navigate',
      priority: 1,
      labelKey: mobile ? 'aiDiag.actOpenMobileLogs' : 'aiDiag.actOpenTrace',
      to: mobile
        ? `/m/logs?traceId=${encodeURIComponent(instance.traceId)}`
        : `/observability/trace?traceId=${encodeURIComponent(instance.traceId)}`,
    })
  }
  if (primaryCategory === 'STEP_FAILED' || primaryCategory === 'RETRYING') {
    nextActions.push({
      id: 'job-act-prompt-fail',
      kind: 'prompt',
      priority: 2,
      labelKey: 'aiDiag.actAskJobFailure',
      params: {
        job: instance.jobCode,
        errorCode: failedSteps[0]?.errorCode || '—',
      },
      promptKey: 'aiDiag.promptJobFailure',
    })
    nextActions.push({
      id: 'job-act-dlq',
      kind: 'navigate',
      priority: 3,
      labelKey: mobile ? 'aiDiag.actOpenOutbox' : 'aiDiag.actOpenDeadLetters',
      to: mobile ? '/m/outbox' : '/observability/queries?tab=deadLetters',
    })
  } else if (primaryCategory === 'SLA_BREACHED') {
    nextActions.push({
      id: 'job-act-prompt-slow',
      kind: 'prompt',
      priority: 2,
      labelKey: 'aiDiag.actAskJobSlow',
      params: { job: instance.jobCode },
      promptKey: 'aiDiag.promptJobSlow',
    })
    if (!mobile) {
      nextActions.push({
        id: 'job-act-queue',
        kind: 'navigate',
        priority: 3,
        labelKey: 'aiDiag.actCheckQueueSnapshot',
        to: ROUTE_PATHS.schedulerSnapshot,
      })
    }
  } else if (primaryCategory === 'WAITING_OR_QUEUED') {
    if (!mobile) {
      nextActions.push({
        id: 'job-act-wait-snap',
        kind: 'navigate',
        priority: 2,
        labelKey: 'aiDiag.actCheckQueueSnapshot',
        to: ROUTE_PATHS.schedulerSnapshot,
      })
    }
    nextActions.push({
      id: 'job-act-prompt-wait',
      kind: 'prompt',
      priority: 3,
      labelKey: 'aiDiag.actAskJobWait',
      params: { job: instance.jobCode, queue: instance.queueCode || '—' },
      promptKey: 'aiDiag.promptJobWait',
    })
  } else {
    nextActions.push({
      id: 'job-act-prompt-review',
      kind: 'prompt',
      priority: 2,
      labelKey: 'aiDiag.actAskJobReview',
      params: { job: instance.jobCode },
      promptKey: 'aiDiag.promptJobReview',
    })
  }

  if (instance.relatedFileId > 0) {
    nextActions.push({
      id: 'job-act-files',
      kind: 'navigate',
      priority: 4,
      labelKey: 'aiDiag.actCheckFiles',
      to: mobile ? '/m/files' : '/files/list',
    })
  }

  nextActions.sort((a, b) => a.priority - b.priority)

  return {
    jobInstanceId: instance.id,
    jobCode: instance.jobCode,
    bizDate: instance.bizDate || '—',
    instanceStatus: instance.instanceStatus,
    queueCode: instance.queueCode || '—',
    workerGroup: instance.workerGroup || '—',
    collectedAt,
    primaryCategory,
    reasonKey,
    reasonParams,
    failedStepCount: failedSteps.length,
    totalStepCount: steps.length,
    totalRetries,
    comparisonRows,
    stepRows,
    nextActions,
  }
}
