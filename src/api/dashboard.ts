import type { AxiosRequestConfig } from 'axios'
import { get } from '@/api/client'
import type { components } from '@/types/api.generated'

export type DashboardPayload = Record<string, unknown>

export type ConsoleRealtimeTrendResponse = components['schemas']['ConsoleRealtimeTrendResponse']
export type ConsolePeriodComparisonResponse =
  components['schemas']['ConsolePeriodComparisonResponse']
export type WorkerCapacityEntry = components['schemas']['WorkerCapacityEntry']
export type WorkerCapacitySummary = components['schemas']['WorkerCapacitySummary']

export interface DashboardLineMetric {
  labels: string[]
  series: Record<string, number[]>
}

export interface DashboardDistributionMetric {
  items: Array<{ name: string; value: number }>
}

export interface DashboardBundle {
  jobs: DashboardLineMetric
  alerts: DashboardLineMetric
  sla: DashboardLineMetric & {
    totalWithSla: number
    onTimeTotal?: number
    breachedTotal?: number
    avgDurationSeconds?: number | null
  }
  triggerTypes: DashboardDistributionMetric
  workerLoads: DashboardDistributionMetric
  /** 全量作业状态分布（来自 job-stats.byStatus） */
  jobByStatus?: DashboardDistributionMetric
  /** 周期内作业实例总数 */
  jobTotal?: number
  /** 热节点活跃分片排行（来自 worker-load.activePartitionsByWorker） */
  activePartitionsByWorker?: DashboardDistributionMetric
  /** 单节点槽位负载与上限（来自 worker-load.workerCapacities） */
  workerCapacities?: WorkerCapacityEntry[]
  /** 租户整体槽位水位汇总（来自 worker-load.capacitySummary） */
  workerCapacitySummary?: WorkerCapacitySummary | null
}

function asObject(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
}

function pickArray(obj: Record<string, unknown>, candidates: string[]) {
  for (const key of candidates) {
    const value = obj[key]
    if (Array.isArray(value)) return value as Record<string, unknown>[]
  }
  return []
}

function pickNumber(obj: Record<string, unknown>, candidates: string[], fallback = 0) {
  for (const key of candidates) {
    const value = obj[key]
    const n = Number(value)
    if (Number.isFinite(n)) return n
  }
  return fallback
}

function pickNullableNumber(obj: Record<string, unknown>, candidates: string[]): number | null {
  for (const key of candidates) {
    const value = obj[key]
    if (value == null || value === '') continue
    const n = Number(value)
    if (Number.isFinite(n)) return n
  }
  return null
}

function pickString(obj: Record<string, unknown>, candidates: string[], fallback = '') {
  for (const key of candidates) {
    const value = obj[key]
    if (value != null && value !== '') return String(value)
  }
  return fallback
}

function normalizeLabels(rows: Record<string, unknown>[]) {
  return rows.map((row, i) => pickString(row, ['date', 'day', 'label', 'name'], `#${i + 1}`))
}

function normalizeDistribution(
  rows: Record<string, unknown>[],
  nameKeys: string[],
  valueKeys: string[],
): DashboardDistributionMetric {
  const metricCandidates = rows.map((row) => ({
    name: pickString(row, nameKeys),
    value: pickNumber(row, valueKeys),
  }))
  const visibleMetrics = metricCandidates.filter((item) => item.name || item.value > 0)
  return {
    items: visibleMetrics,
  }
}

export function getDashboardJobStats(tenantId: string, days?: number) {
  return get<DashboardPayload>('/api/console/dashboard/job-stats', { tenantId, days })
}

export function getDashboardTriggerStats(tenantId: string, days?: number) {
  return get<DashboardPayload>('/api/console/dashboard/trigger-stats', { tenantId, days })
}

export function getDashboardWorkerLoad(tenantId: string) {
  return get<DashboardPayload>('/api/console/dashboard/worker-load', { tenantId })
}

export function getDashboardAlertTrend(tenantId: string, days?: number) {
  return get<DashboardPayload>('/api/console/dashboard/alert-trend', { tenantId, days })
}

export function getDashboardSlaCompliance(tenantId: string, days?: number) {
  return get<DashboardPayload>('/api/console/dashboard/sla-compliance', { tenantId, days })
}

/** GET /api/console/dashboard/realtime-trends（可选实时增强接口，失败时由上层静默降级不弹全局报错） */
export function getDashboardRealtimeTrends(tenantId: string, windowHours = 24, bucketMinutes = 60) {
  return get<ConsoleRealtimeTrendResponse>(
    '/api/console/dashboard/realtime-trends',
    {
      tenantId,
      windowHours,
      bucketMinutes,
    },
    { _silent: true } as AxiosRequestConfig,
  )
}

/** GET /api/console/dashboard/period-comparison（可选环比增强接口，失败时由上层静默降级不弹全局报错） */
export function getDashboardPeriodComparison(tenantId: string, days = 1) {
  return get<ConsolePeriodComparisonResponse>(
    '/api/console/dashboard/period-comparison',
    {
      tenantId,
      days,
    },
    { _silent: true } as AxiosRequestConfig,
  )
}

function normalizeJobTrend(rows: Record<string, unknown>[]): DashboardLineMetric {
  // 后端 JobStatsResponse.dailyTrend 返回长表 [{ day, status, count }]，按天透视聚合；兼容旧宽表格式
  const isLongFormat = rows.some((row) => typeof row.status === 'string' && 'count' in row)
  if (!isLongFormat) {
    return {
      labels: normalizeLabels(rows),
      series: {
        running: rows.map((row) => pickNumber(row, ['runningJobs', 'running', 'runningCount'])),
        failed: rows.map((row) => pickNumber(row, ['failedJobs', 'failed', 'failedCount'])),
      },
    }
  }
  const byDay = new Map<string, { active: number; failed: number }>()
  for (const row of rows) {
    const day = pickString(row, ['day', 'date', 'label'])
    if (!day) continue
    const bucket = byDay.get(day) ?? { active: 0, failed: 0 }
    const status = String(row.status ?? '').toUpperCase()
    const count = pickNumber(row, ['count', 'value'])
    if (status === 'FAILED' || status === 'PARTIAL_FAILED' || status === 'TIMEOUT') {
      bucket.failed += count
    } else if (status !== 'CANCELLED' && status !== 'SKIPPED') {
      bucket.active += count
    }
    byDay.set(day, bucket)
  }
  const labels = [...byDay.keys()].sort()
  return {
    labels,
    series: {
      running: labels.map((d) => byDay.get(d)?.active ?? 0),
      failed: labels.map((d) => byDay.get(d)?.failed ?? 0),
    },
  }
}

function normalizeJobByStatus(
  jobStatsObject: Record<string, unknown>,
): DashboardDistributionMetric {
  const raw = jobStatsObject.byStatus
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { items: [] }
  const items = Object.entries(raw as Record<string, unknown>)
    .map(([name, value]) => ({ name, value: Number(value) || 0 }))
    .filter((item) => item.value > 0)
  return { items }
}

function normalizeAlertTrend(rows: Record<string, unknown>[]): DashboardLineMetric {
  // 后端 AlertTrendResponse.dailyTrend 返回 [{ day, severity, count }]，按天聚合；兼容旧 open/acked/closed 宽表
  const isLongFormat = rows.some((row) => typeof row.severity === 'string' && 'count' in row)
  if (!isLongFormat) {
    return {
      labels: normalizeLabels(rows),
      series: {
        open: rows.map((row) => pickNumber(row, ['openAlerts', 'open', 'openCount'])),
        acked: rows.map((row) => pickNumber(row, ['ackedAlerts', 'acked', 'acknowledged'])),
        closed: rows.map((row) => pickNumber(row, ['closedAlerts', 'closed'])),
      },
    }
  }
  const byDay = new Map<string, { critical: number; warning: number; info: number }>()
  for (const row of rows) {
    const day = pickString(row, ['day', 'date', 'label'])
    if (!day) continue
    const bucket = byDay.get(day) ?? { critical: 0, warning: 0, info: 0 }
    const sev = String(row.severity ?? '').toUpperCase()
    const count = pickNumber(row, ['count', 'value'])
    if (sev === 'CRITICAL' || sev === 'ERROR' || sev === 'P0') {
      bucket.critical += count
    } else if (sev === 'WARN' || sev === 'WARNING' || sev === 'P1') {
      bucket.warning += count
    } else {
      bucket.info += count
    }
    byDay.set(day, bucket)
  }
  const labels = [...byDay.keys()].sort()
  return {
    labels,
    series: {
      open: labels.map((d) => byDay.get(d)?.critical ?? 0),
      acked: labels.map((d) => byDay.get(d)?.warning ?? 0),
      closed: labels.map((d) => byDay.get(d)?.info ?? 0),
    },
  }
}

function normalizeWorkerDistribution(
  workerStatsObject: Record<string, unknown>,
): DashboardDistributionMetric {
  // 优先解析 OpenAPI 契约的 byWorkerGroup（按 workerGroup 汇总节点数），其次 activePartitionsByWorker，最后兼容旧字段
  const byGroup = pickArray(workerStatsObject, ['byWorkerGroup'])
  if (byGroup.length > 0) {
    const totals = new Map<string, number>()
    for (const row of byGroup) {
      const group = pickString(row, ['workerGroup', 'name'], 'default')
      totals.set(group, (totals.get(group) ?? 0) + pickNumber(row, ['count', 'value']))
    }
    return {
      items: [...totals.entries()]
        .map(([name, value]) => ({ name, value }))
        .filter((x) => x.value > 0),
    }
  }
  const byWorker = pickArray(workerStatsObject, ['activePartitionsByWorker'])
  if (byWorker.length > 0) {
    return normalizeDistribution(
      byWorker,
      ['workerCode', 'name'],
      ['activePartitions', 'count', 'value'],
    )
  }
  const workerGroupRows = pickArray(workerStatsObject, ['groupDistribution'])
  const workerStatusRows = pickArray(workerStatsObject, ['statusDistribution'])
  const workerItemRows = pickArray(workerStatsObject, ['items'])
  return normalizeDistribution(
    [...workerGroupRows, ...workerStatusRows, ...workerItemRows],
    ['workerGroup', 'status', 'name', 'label'],
    ['count', 'value', 'total', 'currentLoad', 'activePartitions'],
  )
}

function normalizeWorkerCapacities(
  workerStatsObject: Record<string, unknown>,
): WorkerCapacityEntry[] {
  const rows = pickArray(workerStatsObject, ['workerCapacities'])
  return rows
    .map((row) => {
      const currentLoad = Math.max(0, pickNumber(row, ['currentLoad']))
      const maxConcurrent = Math.max(0, pickNumber(row, ['maxConcurrent']))
      const fallbackPct =
        maxConcurrent > 0 ? Math.round((currentLoad / maxConcurrent) * 1000) / 10 : 0
      return {
        workerCode: pickString(row, ['workerCode'], 'UNKNOWN'),
        workerGroup: pickString(row, ['workerGroup'], 'default'),
        status: pickString(row, ['status'], 'UNKNOWN'),
        currentLoad,
        maxConcurrent,
        utilizationPercent: pickNumber(row, ['utilizationPercent'], fallbackPct),
      }
    })
    .filter((entry) => entry.workerCode !== '')
}

function normalizeWorkerCapacitySummary(
  workerStatsObject: Record<string, unknown>,
): WorkerCapacitySummary | null {
  const raw = workerStatsObject.capacitySummary
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as Record<string, unknown>
  return {
    totalCurrentLoad: pickNumber(obj, ['totalCurrentLoad']),
    totalMaxConcurrent: pickNumber(obj, ['totalMaxConcurrent']),
    onlineCurrentLoad: pickNumber(obj, ['onlineCurrentLoad']),
    onlineMaxConcurrent: pickNumber(obj, ['onlineMaxConcurrent']),
    utilizationPercent: pickNumber(obj, ['utilizationPercent']),
  }
}

export function normalizeDashboardBundle(input: {
  jobStats: DashboardPayload
  triggerStats: DashboardPayload
  alertStats: DashboardPayload
  workerStats: DashboardPayload
  slaStats: DashboardPayload
}): DashboardBundle {
  const { jobStats, triggerStats, alertStats, workerStats, slaStats } = input
  const jobStatsObject = asObject(jobStats)
  const jobRows = pickArray(jobStatsObject, ['dailyTrend', 'trend', 'items', 'series'])
  const alertStatsObject = asObject(alertStats)
  const alertRows = pickArray(alertStatsObject, ['dailyTrend', 'trend', 'items'])
  const slaStatsObject = asObject(slaStats)
  const slaRows = pickArray(slaStatsObject, ['dailyTrend', 'trend', 'items'])
  const triggerStatsObject = asObject(triggerStats)
  const triggerRows = pickArray(triggerStatsObject, [
    'byTriggerType',
    'triggerTypeDistribution',
    'distribution',
    'items',
  ])
  const workerStatsObject = asObject(workerStats)
  const activePartitionRows = pickArray(workerStatsObject, ['activePartitionsByWorker'])
  const slaOnTimeSeries = slaRows.map((row) =>
    pickNumber(row, ['onTimeCount', 'onTime', 'successCount']),
  )
  const slaViolationSeries = slaRows.map((row) =>
    pickNumber(row, ['breached', 'violationCount', 'violations', 'breachCount']),
  )
  const onTimeSum = slaOnTimeSeries.reduce((a, b) => a + b, 0)
  const breachedSum = slaViolationSeries.reduce((a, b) => a + b, 0)

  return {
    jobs: normalizeJobTrend(jobRows),
    alerts: normalizeAlertTrend(alertRows),
    sla: {
      totalWithSla: pickNumber(slaStatsObject, ['totalWithSla']),
      onTimeTotal: pickNumber(slaStatsObject, ['onTime', 'onTimeCount'], onTimeSum),
      breachedTotal: pickNumber(slaStatsObject, ['breached', 'breachCount'], breachedSum),
      avgDurationSeconds: pickNullableNumber(slaStatsObject, ['avgDurationSeconds']),
      labels: normalizeLabels(slaRows),
      series: {
        onTime: slaOnTimeSeries,
        violation: slaViolationSeries,
      },
    },
    triggerTypes: normalizeDistribution(
      triggerRows,
      ['type', 'triggerType', 'name', 'label'],
      ['count', 'value', 'total'],
    ),
    workerLoads: normalizeWorkerDistribution(workerStatsObject),
    jobByStatus: normalizeJobByStatus(jobStatsObject),
    jobTotal: pickNumber(jobStatsObject, ['total']),
    activePartitionsByWorker: normalizeDistribution(
      activePartitionRows,
      ['workerCode', 'name'],
      ['activePartitions', 'count', 'value'],
    ),
    workerCapacities: normalizeWorkerCapacities(workerStatsObject),
    workerCapacitySummary: normalizeWorkerCapacitySummary(workerStatsObject),
  }
}

/** GET /api/console/dashboard/sla-report */
export function getDashboardSlaReport(tenantId: string, days?: number) {
  return get<DashboardPayload>('/api/console/dashboard/sla-report', { tenantId, days })
}

/** GET /api/console/dashboard/execution-progress */
export function getDashboardExecutionProgress(
  tenantId: string,
  jobCode?: string,
  bizDate?: string,
) {
  return get<DashboardPayload>('/api/console/dashboard/execution-progress', {
    tenantId,
    ...(jobCode ? { jobCode } : {}),
    ...(bizDate ? { bizDate } : {}),
  })
}

/** GET /api/console/dashboard/tenant-usage */
export function getDashboardTenantUsage(tenantId: string, days?: number) {
  return get<DashboardPayload>('/api/console/dashboard/tenant-usage', {
    tenantId,
    ...(days != null ? { days } : {}),
  })
}

/** 今日运行「近 7 天作业量与失败率」专用：只拉作业统计一项，避免首屏为一张迷你图触发整包 5 个聚合接口。 */
export async function getDashboardWeeklyJobs(
  tenantId: string,
  days = 7,
): Promise<DashboardLineMetric> {
  const jobStats = await getDashboardJobStats(tenantId, days)
  const jobRows = pickArray(asObject(jobStats), ['dailyTrend', 'trend', 'items', 'series'])
  return normalizeJobTrend(jobRows)
}

export async function getDashboardBundle(
  tenantId: string,
  days?: number,
): Promise<DashboardBundle> {
  const [jobStats, triggerStats, alertStats, workerStats, slaStats] = await Promise.all([
    getDashboardJobStats(tenantId, days),
    getDashboardTriggerStats(tenantId, days),
    getDashboardAlertTrend(tenantId, days),
    getDashboardWorkerLoad(tenantId),
    getDashboardSlaCompliance(tenantId, days),
  ])

  return normalizeDashboardBundle({
    jobStats,
    triggerStats,
    alertStats,
    workerStats,
    slaStats,
  })
}
