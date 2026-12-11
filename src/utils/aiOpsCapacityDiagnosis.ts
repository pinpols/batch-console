import { ROUTE_PATHS } from '@/constants/routes'
import type { DashboardBundle } from '@/api/dashboard'
import type {
  ConsoleOpsSummaryResponse,
  ConsoleSchedulerSnapshotResponse,
  ConsoleWorkflowRunResponse,
} from '@/types/console-api'
import type { DiagnosisNextAction } from '@/utils/aiWorkflowDiagnosis'

export type OpsCapacityCategory =
  'FAILURE_SPIKE' | 'CAPACITY_SATURATED' | 'SLA_PRESSURE' | 'HEALTHY'

export interface OpsTrendPoint {
  label: string
  total: number
  failed: number
  failRate: number
  barHeightPercent: number
}

export interface OpsCapacityBar {
  id: string
  labelKey: string
  params?: Record<string, string | number>
  percent: number
  valueText: string
  tone: 'ok' | 'warn' | 'danger'
}

export interface SelectableWorkflowRun {
  id: number
  bizDate: string
  runStatus: string
  currentNodeCode: string
}

export interface OpsCapacityDiagnosis {
  collectedAt: string
  primaryCategory: OpsCapacityCategory
  reasonKey: string
  reasonParams: Record<string, string | number>
  failedJobs: number
  runningJobs: number
  slaBreaches: number
  openAlerts: number
  waitingPartitions: number
  workerUtilizationPercent: number | null
  trendPoints: OpsTrendPoint[]
  capacityBars: OpsCapacityBar[]
  selectableRuns: SelectableWorkflowRun[]
  nextActions: DiagnosisNextAction[]
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  const rounded = Math.round(value)
  const capped = Math.min(100, rounded)
  return Math.max(0, capped)
}

function seriesValues(bundle: DashboardBundle | null, keys: readonly string[]): number[] {
  const series = bundle?.jobs?.series ?? {}
  for (const key of keys) {
    if (Array.isArray(series[key])) return series[key]
  }
  return []
}

function buildTrendPoints(bundle: DashboardBundle | null): OpsTrendPoint[] {
  const labels = bundle?.jobs?.labels ?? []
  if (!labels.length) return []
  const failedSeries = seriesValues(bundle, ['failed', 'FAILED'])
  const succeededSeries = seriesValues(bundle, ['succeeded', 'SUCCESS', 'success'])
  const totalSeries = seriesValues(bundle, ['total', 'count'])
  const rows = labels.slice(-7).map((label, idx) => {
    const offset = Math.max(0, labels.length - 7) + idx
    const failed = failedSeries[offset] ?? 0
    const succeeded = succeededSeries[offset] ?? 0
    const total = totalSeries[offset] ?? failed + succeeded
    const failRate = total > 0 ? Math.round((failed * 100) / total) : 0
    return {
      label: label.length > 5 ? label.slice(-5) : label,
      total,
      failed,
      failRate,
      barHeightPercent: 0,
    }
  })
  const maxTotal = Math.max(1, ...rows.map((r) => r.total))
  return rows.map((row) => ({
    ...row,
    barHeightPercent: row.total > 0 ? Math.max(14, Math.round((row.total * 100) / maxTotal)) : 6,
  }))
}

function selectCandidateRuns(runs: readonly ConsoleWorkflowRunResponse[]): SelectableWorkflowRun[] {
  const priority = (status: string) => {
    if (status === 'FAILED' || status === 'TERMINATED') return 0
    if (status === 'WAITING' || status === 'WAITING_DEPENDENCY' || status === 'PAUSED') return 1
    if (status === 'RUNNING') return 2
    return 3
  }
  return [...runs]
    .sort((a, b) => priority(a.runStatus) - priority(b.runStatus) || b.id - a.id)
    .slice(0, 4)
    .map((run) => ({
      id: run.id,
      bizDate: run.bizDate || '—',
      runStatus: run.runStatus,
      currentNodeCode: run.currentNodeCode || '—',
    }))
}

/**
 * 基于后端已授权的运维概览、7 日趋势与调度队列快照，构建 P2 趋势与容量诊断视图。
 */
export function buildOpsCapacityDiagnosis(
  summary: ConsoleOpsSummaryResponse | null,
  bundle: DashboardBundle | null,
  snapshot: ConsoleSchedulerSnapshotResponse | null,
  recentRuns: readonly ConsoleWorkflowRunResponse[] = [],
  options: { mobile?: boolean; collectedAt?: string } = {},
): OpsCapacityDiagnosis {
  const mobile = Boolean(options.mobile)
  const collectedAt = snapshot?.generatedAt || options.collectedAt || new Date().toISOString()
  const failedJobs = summary?.failedJobs ?? 0
  const runningJobs = summary?.runningJobs ?? 0
  const slaBreaches = summary?.slaBreaches ?? 0
  const openAlerts = summary?.openAlerts ?? 0
  const outboxFailures = summary?.outboxDeliveryFailures ?? 0
  const queues = snapshot?.queues ?? []
  const waitingPartitions = queues.reduce((sum, q) => sum + (q.waitingPartitions ?? 0), 0)
  const busiestQueue = [...queues].sort((a, b) => {
    const aRatio = a.effectiveMaxRunningJobs > 0 ? a.activeJobs / a.effectiveMaxRunningJobs : 0
    const bRatio = b.effectiveMaxRunningJobs > 0 ? b.activeJobs / b.effectiveMaxRunningJobs : 0
    return (b.waitingPartitions ?? 0) - (a.waitingPartitions ?? 0) || bRatio - aRatio
  })[0]
  const workerSummary = bundle?.workerCapacitySummary ?? null
  const workerUtilizationPercent =
    workerSummary && Number.isFinite(workerSummary.utilizationPercent)
      ? clampPercent(workerSummary.utilizationPercent)
      : null

  let primaryCategory: OpsCapacityCategory = 'HEALTHY'
  let reasonKey = 'aiDiag.opsReasonHealthy'
  let reasonParams: Record<string, string | number> = { running: runningJobs }

  if (failedJobs > 0 || (summary?.criticalAlerts ?? 0) > 0 || outboxFailures > 0) {
    primaryCategory = 'FAILURE_SPIKE'
    reasonKey = 'aiDiag.opsReasonFailure'
    reasonParams = { failed: failedJobs, alerts: openAlerts, outbox: outboxFailures }
  } else if ((workerUtilizationPercent ?? 0) >= 80 || waitingPartitions > 0) {
    primaryCategory = 'CAPACITY_SATURATED'
    reasonKey = 'aiDiag.opsReasonCapacity'
    reasonParams = {
      util: workerUtilizationPercent ?? 0,
      waiting: waitingPartitions,
      queue: busiestQueue?.queueCode ?? '—',
    }
  } else if (slaBreaches > 0) {
    primaryCategory = 'SLA_PRESSURE'
    reasonKey = 'aiDiag.opsReasonSla'
    reasonParams = { sla: slaBreaches }
  }

  const capacityBars: OpsCapacityBar[] = []
  if (workerSummary && workerSummary.onlineMaxConcurrent > 0) {
    const pct = clampPercent(workerSummary.utilizationPercent)
    capacityBars.push({
      id: 'worker-slots',
      labelKey: 'aiDiag.capWorkerSlots',
      percent: pct,
      valueText: `${workerSummary.onlineCurrentLoad}/${workerSummary.onlineMaxConcurrent} (${pct}%)`,
      tone: pct >= 85 ? 'danger' : pct >= 65 ? 'warn' : 'ok',
    })
  }
  if (busiestQueue && busiestQueue.effectiveMaxRunningJobs > 0) {
    const pct = clampPercent((busiestQueue.activeJobs * 100) / busiestQueue.effectiveMaxRunningJobs)
    capacityBars.push({
      id: 'busiest-queue',
      labelKey: 'aiDiag.capBusiestQueue',
      params: { queue: busiestQueue.queueCode },
      percent: pct,
      valueText: `${busiestQueue.activeJobs}/${busiestQueue.effectiveMaxRunningJobs}`,
      tone: pct >= 85 || busiestQueue.waitingPartitions > 0 ? 'danger' : pct >= 65 ? 'warn' : 'ok',
    })
  }
  if (summary && (summary.outboxRetryBacklog > 0 || summary.outboxDeliveryFailures > 0)) {
    capacityBars.push({
      id: 'outbox-backlog',
      labelKey: 'aiDiag.capOutbox',
      percent: Math.min(100, (summary.outboxRetryBacklog + summary.outboxDeliveryFailures) * 10),
      valueText: `${summary.outboxRetryBacklog} / ${summary.outboxDeliveryFailures}`,
      tone: summary.outboxDeliveryFailures > 0 ? 'danger' : 'warn',
    })
  }

  const nextActions: DiagnosisNextAction[] = []
  if (failedJobs > 0) {
    nextActions.push({
      id: 'ops-act-failed-jobs',
      kind: 'navigate',
      priority: 1,
      labelKey: 'aiDiag.actOpenFailedJobsList',
      params: { count: failedJobs },
      to: mobile ? '/m/jobs' : '/monitor/job-instances?statuses=FAILED,PARTIAL_FAILED&range=all',
    })
  }
  if (waitingPartitions > 0 || (workerUtilizationPercent ?? 0) >= 75) {
    nextActions.push({
      id: 'ops-act-capacity',
      kind: 'navigate',
      priority: 2,
      labelKey: mobile ? 'aiDiag.actOpenWorkers' : 'aiDiag.actCheckQueueSnapshot',
      to: mobile ? '/m/workers' : ROUTE_PATHS.schedulerSnapshot,
    })
  }
  if (openAlerts > 0) {
    nextActions.push({
      id: 'ops-act-alerts',
      kind: 'navigate',
      priority: 3,
      labelKey: 'aiDiag.actOpenAlerts',
      params: { count: openAlerts },
      to: mobile ? '/m/alerts' : '/observability/alerts?status=OPEN',
    })
  }
  nextActions.push({
    id: 'ops-act-prompt-slow',
    kind: 'prompt',
    priority: 4,
    labelKey: 'aiDiag.actAskSlowTrend',
    promptKey: 'aiDiag.promptSlowTrend',
    params: {
      failed: failedJobs,
      waiting: waitingPartitions,
      util: workerUtilizationPercent ?? 0,
    },
  })
  nextActions.sort((a, b) => a.priority - b.priority)

  return {
    collectedAt,
    primaryCategory,
    reasonKey,
    reasonParams,
    failedJobs,
    runningJobs,
    slaBreaches,
    openAlerts,
    waitingPartitions,
    workerUtilizationPercent,
    trendPoints: buildTrendPoints(bundle),
    capacityBars,
    selectableRuns: selectCandidateRuns(recentRuns),
    nextActions,
  }
}
