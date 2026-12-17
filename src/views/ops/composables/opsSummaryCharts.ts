/**
 * 运维首页图表配置纯函数映射层（供 useOpsSummary 复用，保持 composable 职责聚焦）。
 */
import type {
  ConsoleRealtimeTrendResponse,
  DashboardBundle,
  WorkerCapacityEntry,
} from '@/api/dashboard'
import type {
  ConsoleOpsSummaryResponse,
  ConsoleSchedulerSnapshotHistoryResponse,
} from '@/types/console-api'
import { fmtClockTime } from '@/utils/datetime'
import {
  buildGaugeOption,
  buildHorizontalStackedStatusOption,
  buildHorizontalTopNOption,
  buildLineOption,
  buildPieOption,
  buildStackBarOption,
  buildStatusBarOption,
  buildStatusColumnOption,
  emptyOption,
  getOpsChartColors,
} from '@/composables/useChartOptions'

export type OpsTrendRangeKey = '1h' | '6h' | '24h' | '7d' | '14d' | '30d'

export interface OpsTrendRangeSpec {
  mode: 'realtime' | 'daily'
  windowHours: number
  bucketMinutes: number
  bundleDays: number
  comparisonDays: number
}

export function resolveTrendRangeSpec(key: OpsTrendRangeKey): OpsTrendRangeSpec {
  switch (key) {
    case '1h':
      return {
        mode: 'realtime',
        windowHours: 1,
        bucketMinutes: 15,
        bundleDays: 7,
        comparisonDays: 1,
      }
    case '6h':
      return {
        mode: 'realtime',
        windowHours: 6,
        bucketMinutes: 15,
        bundleDays: 7,
        comparisonDays: 1,
      }
    case '24h':
      return {
        mode: 'realtime',
        windowHours: 24,
        bucketMinutes: 60,
        bundleDays: 7,
        comparisonDays: 1,
      }
    case '7d':
      return { mode: 'daily', windowHours: 24, bucketMinutes: 60, bundleDays: 7, comparisonDays: 7 }
    case '14d':
      return {
        mode: 'daily',
        windowHours: 24,
        bucketMinutes: 60,
        bundleDays: 14,
        comparisonDays: 14,
      }
    case '30d':
      return {
        mode: 'daily',
        windowHours: 24,
        bucketMinutes: 60,
        bundleDays: 30,
        comparisonDays: 30,
      }
  }
}

type TranslateFn = (key: string, params?: Record<string, unknown>) => string

function jobStatusColor(status: string, palette: ReturnType<typeof getOpsChartColors>): string {
  const upper = status.toUpperCase()
  if (upper === 'SUCCESS' || upper === 'SUCCEEDED' || upper === 'SUCCESS_DRY_RUN') {
    return palette.success
  }
  if (
    upper === 'FAILED' ||
    upper === 'PARTIAL_FAILED' ||
    upper === 'FAILED_DRY_RUN' ||
    upper === 'TIMEOUT'
  ) {
    return palette.danger
  }
  if (upper === 'RUNNING' || upper === 'DISPATCHED' || upper === 'READY') {
    return palette.primary
  }
  if (upper === 'WAITING' || upper === 'CREATED' || upper === 'PAUSED' || upper === 'PENDING') {
    return palette.warning
  }
  return palette.neutral
}

function formatBucketLabel(iso: string): string {
  const formatted = fmtClockTime(iso, undefined, false)
  return formatted && formatted !== '—' ? formatted : iso.slice(11, 16)
}

export function buildTrendChartOptions(params: {
  bundle: DashboardBundle
  realtime: ConsoleRealtimeTrendResponse | null
  summary: ConsoleOpsSummaryResponse | null
  dark: boolean
  t: TranslateFn
}) {
  const { bundle, realtime, summary, dark, t } = params
  const palette = getOpsChartColors(dark)

  if (realtime && realtime.jobs.length > 0) {
    const jobLabels = realtime.jobs.map((b) => formatBucketLabel(b.bucketStart))
    const succeededSeries = realtime.jobs.map((b) => b.succeeded)
    const runningSeries = realtime.jobs.map((b) => b.running)
    const failedSeries = realtime.jobs.map((b) => b.failed)
    const failRateSeries = realtime.jobs.map((b) => {
      const denom = b.succeeded + b.running + b.failed
      return denom > 0 ? Math.round((b.failed / denom) * 10000) / 100 : 0
    })

    const alertLabels = realtime.alerts.map((b) => formatBucketLabel(b.bucketStart))
    const slaLabels = realtime.sla.map((b) => formatBucketLabel(b.bucketStart))

    return {
      jobsTrendOption: buildLineOption({
        x: jobLabels,
        minInterval: 1,
        series: [
          {
            name: t('opsTrendExtra.bucketJobSuccess'),
            data: succeededSeries,
            color: palette.success,
            area: true,
          },
          {
            name: t('opsTrendExtra.bucketJobRunning'),
            data: runningSeries,
            color: palette.primary,
          },
          {
            name: t('opsTrendExtra.bucketJobFailed'),
            data: failedSeries,
            color: palette.danger,
          },
        ],
      }),
      alertsTrendOption: buildStackBarOption({
        x: alertLabels,
        series: [
          { name: 'CRITICAL', data: realtime.alerts.map((b) => b.critical), color: palette.danger },
          { name: 'WARNING', data: realtime.alerts.map((b) => b.warning), color: palette.warning },
          { name: 'INFO', data: realtime.alerts.map((b) => b.info), color: palette.neutral },
        ],
      }),
      slaTrendOption: buildLineOption({
        x: slaLabels,
        minInterval: 1,
        series: [
          {
            name: t('opsSummary.legendSlaOnTime'),
            data: realtime.sla.map((b) => b.onTime),
            color: palette.success,
            area: true,
          },
          {
            name: t('opsSummary.legendSlaViolation'),
            data: realtime.sla.map((b) => b.breached),
            color: palette.danger,
          },
        ],
      }),
      failRateTrendOption: buildLineOption({
        x: jobLabels,
        series: [
          {
            name: t('opsSummary.legendFailRate'),
            data: failRateSeries,
            color: palette.orange,
            area: true,
          },
        ],
        yAxisName: '%',
      }),
    }
  }

  const jobsTrendOption = buildLineOption({
    x: bundle.jobs.labels.length ? bundle.jobs.labels : [t('opsSummary.legendNow')],
    minInterval: 1,
    series: [
      {
        name: t('opsSummary.legendRunning'),
        data: bundle.jobs.series.running.length
          ? bundle.jobs.series.running
          : [Number(summary?.runningJobs ?? 0)],
        color: palette.primary,
        area: true,
      },
      {
        name: t('opsSummary.legendFailed'),
        data: bundle.jobs.series.failed.length
          ? bundle.jobs.series.failed
          : [Number(summary?.failedJobs ?? 0)],
        color: palette.danger,
      },
    ],
  })

  const alertsTrendOption = buildStackBarOption({
    x: bundle.alerts.labels,
    series: [
      { name: 'OPEN', data: bundle.alerts.series.open, color: palette.danger },
      { name: 'ACKED', data: bundle.alerts.series.acked, color: palette.primary },
      { name: 'CLOSED', data: bundle.alerts.series.closed, color: palette.neutral },
    ],
  })

  const slaTrendOption = buildLineOption({
    x: bundle.sla.labels,
    minInterval: 1,
    series: [
      {
        name: t('opsSummary.legendSlaOnTime'),
        data: bundle.sla.series.onTime,
        color: palette.success,
        area: true,
      },
      {
        name: t('opsSummary.legendSlaViolation'),
        data: bundle.sla.series.violation,
        color: palette.danger,
      },
    ],
  })

  const failRateSeries = bundle.jobs.labels.map((_, i) => {
    const r = bundle.jobs.series.running[i] ?? 0
    const f = bundle.jobs.series.failed[i] ?? 0
    const total = r + f
    return total > 0 ? Math.round((f / total) * 10000) / 100 : 0
  })
  const failRateTrendOption =
    bundle.jobs.labels.length === 0
      ? emptyOption(t('common.noData'))
      : buildLineOption({
          x: bundle.jobs.labels,
          series: [
            {
              name: t('opsSummary.legendFailRate'),
              data: failRateSeries,
              color: palette.orange,
              area: true,
            },
          ],
          yAxisName: '%',
        })

  return { jobsTrendOption, alertsTrendOption, slaTrendOption, failRateTrendOption }
}

export function buildSchedulerHistoryChartOption(params: {
  history: ConsoleSchedulerSnapshotHistoryResponse[]
  dark: boolean
  t: TranslateFn
}) {
  const { history, dark, t } = params
  if (!history.length) return emptyOption(t('opsTrendExtra.schedulerHistoryEmpty'))
  const palette = getOpsChartColors(dark)
  const ordered = [...history].sort((a, b) => Date.parse(a.snapshotAt) - Date.parse(b.snapshotAt))
  return buildLineOption({
    x: ordered.map((row) => formatBucketLabel(row.snapshotAt)),
    minInterval: 1,
    series: [
      {
        name: t('opsTrendExtra.schedulerHistoryActiveJobs'),
        data: ordered.map((row) => Number(row.activeJobs ?? 0)),
        color: palette.primary,
        area: true,
      },
      {
        name: t('opsTrendExtra.schedulerHistoryJobCap'),
        data: ordered.map((row) => Number(row.effectiveJobCap ?? row.maxJobsBase ?? 0)),
        color: palette.warning,
        dashed: true,
      },
      {
        name: t('opsTrendExtra.schedulerHistoryActivePartitions'),
        data: ordered.map((row) => Number(row.activePartitions ?? 0)),
        color: palette.teal,
      },
    ],
  })
}

export function buildDistributionAndGaugeOptions(params: {
  bundle: DashboardBundle
  summary: ConsoleOpsSummaryResponse | null
  dark: boolean
  t: TranslateFn
}) {
  const { bundle, summary, dark, t } = params
  const palette = getOpsChartColors(dark)

  const triggerTypeTopNOption =
    bundle.triggerTypes.items.length === 0
      ? emptyOption(t('common.noData'))
      : buildHorizontalTopNOption(bundle.triggerTypes.items, palette.primary)

  const workerLoadTopNOption =
    bundle.workerLoads.items.length === 0
      ? emptyOption(t('common.noData'))
      : buildHorizontalTopNOption(bundle.workerLoads.items, palette.success)

  // A4: 热节点活跃分片排行
  const hotItems = bundle.activePartitionsByWorker?.items ?? []
  const hotWorkersOption =
    hotItems.length === 0
      ? emptyOption(t('common.noData'))
      : buildHorizontalTopNOption(hotItems, palette.teal)

  // C3: Worker 槽位容量使用率（%）
  const capacities: WorkerCapacityEntry[] = bundle.workerCapacities ?? []
  const workerCapacityOption =
    capacities.length === 0
      ? emptyOption(t('opsDistExtra.workerCapacityEmpty'))
      : buildHorizontalTopNOption(
          capacities.map((w) => {
            const pct = Number(w.utilizationPercent ?? 0)
            const color = pct >= 90 ? palette.danger : pct >= 70 ? palette.warning : palette.success
            return {
              name: `${w.workerCode} (${w.currentLoad}/${w.maxConcurrent})`,
              value: pct,
              color,
            }
          }),
          palette.primary,
          '',
          '%',
        )

  // A4: 全量作业状态圆环（优先使用 job-stats.byStatus，空数据时回退实时快照堆叠条）
  const fullStatusItems = bundle.jobByStatus?.items ?? []
  let jobStatusOption: Record<string, unknown>
  if (fullStatusItems.length > 0) {
    jobStatusOption = buildPieOption({
      items: fullStatusItems.map((item) => ({
        name: t(`enum.instanceStatus.${item.name}`, { defaultValue: item.name }),
        value: item.value,
        color: jobStatusColor(item.name, palette),
      })),
      innerRadius: '56%',
      centerLabel: t('opsTrendExtra.compareJobTotal'),
    })
  } else {
    const running = Number(summary?.runningJobs ?? 0)
    const failed = Number(summary?.failedJobs ?? 0)
    const slaBreach = Number(summary?.slaBreaches ?? 0)
    jobStatusOption =
      running + failed + slaBreach === 0
        ? emptyOption(t('common.noData'))
        : buildHorizontalStackedStatusOption([
            { name: t('opsSummary.legendRunning'), value: running, color: palette.primary },
            { name: t('opsSummary.legendFailed'), value: failed, color: palette.danger },
            { name: t('opsSummary.legendSlaViolation'), value: slaBreach, color: palette.orange },
          ])
  }

  const online = Number(summary?.onlineWorkers ?? 0)
  const draining = Number(summary?.drainingWorkers ?? 0)
  const offline = Number(summary?.offlineWorkers ?? 0)
  const workerStatusOption =
    online + draining + offline === 0
      ? emptyOption(t('common.noData'))
      : buildStatusColumnOption([
          { name: t('opsSummary.legendOnline'), value: online, color: palette.success },
          { name: t('opsSummary.legendDraining'), value: draining, color: palette.warning },
          { name: t('opsSummary.legendOffline'), value: offline, color: palette.neutral },
        ])

  const openAlerts = Number(summary?.openAlerts ?? 0)
  const critical = Number(summary?.criticalAlerts ?? 0)
  const otherOpen = Math.max(openAlerts - critical, 0)
  const alertSeverityOption =
    openAlerts === 0
      ? emptyOption(t('opsSummary.noActiveAlerts'))
      : buildStatusBarOption([
          { name: t('opsSummary.legendCritical'), value: critical, color: palette.danger },
          { name: t('opsSummary.legendOtherOpen'), value: otherOpen, color: palette.warning },
        ])

  const retry = Number(summary?.outboxRetryBacklog ?? 0)
  const delivFail = Number(summary?.outboxDeliveryFailures ?? 0)
  const outboxHealthOption =
    retry + delivFail === 0
      ? emptyOption(t('opsSummary.outboxHealthy'), { axes: false })
      : buildPieOption({
          items: [
            { name: t('opsSummary.legendRetryBacklog'), value: retry, color: palette.warning },
            { name: t('opsSummary.legendDeliveryFail'), value: delivFail, color: palette.danger },
          ],
          innerRadius: '56%',
        })

  const onTimeTotal = bundle.sla.onTimeTotal ?? bundle.sla.series.onTime.reduce((a, b) => a + b, 0)
  const totalWithSla = bundle.sla.totalWithSla
  let slaGaugeOption: Record<string, unknown>
  if (totalWithSla === 0) {
    slaGaugeOption = emptyOption(t('opsExtraPanel.noSlaSamples'), { axes: false })
  } else {
    const slaPct = Math.round((onTimeTotal / totalWithSla) * 1000) / 10
    slaGaugeOption = buildGaugeOption({
      value: slaPct,
      max: 100,
      unit: '%',
      subtitle: `${onTimeTotal} / ${totalWithSla}`,
      color: slaPct >= 99 ? palette.success : slaPct >= 95 ? palette.warning : palette.danger,
    })
  }

  return {
    triggerTypeTopNOption,
    workerLoadTopNOption,
    hotWorkersOption,
    workerCapacityOption,
    jobStatusOption,
    workerStatusOption,
    alertSeverityOption,
    outboxHealthOption,
    slaGaugeOption,
  }
}
