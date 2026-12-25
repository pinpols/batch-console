import { describe, expect, it } from 'vitest'
import {
  buildDistributionAndGaugeOptions,
  buildSchedulerHistoryChartOption,
  buildTrendChartOptions,
  resolveTrendRangeSpec,
} from './opsSummaryCharts'

const t = (key: string) => key

describe('opsSummaryCharts (A4/B2/C1/C3)', () => {
  it('maps sub-day and daily trend ranges to accurate bucket and day granularities', () => {
    expect(resolveTrendRangeSpec('1h')).toEqual({
      mode: 'realtime',
      windowHours: 1,
      bucketMinutes: 15,
      bundleDays: 7,
      comparisonDays: 1,
    })
    expect(resolveTrendRangeSpec('6h')).toMatchObject({
      mode: 'realtime',
      windowHours: 6,
      bucketMinutes: 15,
    })
    expect(resolveTrendRangeSpec('24h')).toMatchObject({
      mode: 'realtime',
      windowHours: 24,
      bucketMinutes: 60,
    })
    expect(resolveTrendRangeSpec('7d')).toMatchObject({
      mode: 'daily',
      bundleDays: 7,
      comparisonDays: 7,
    })
    expect(resolveTrendRangeSpec('30d')).toMatchObject({
      mode: 'daily',
      bundleDays: 30,
      comparisonDays: 30,
    })
  })

  it('uses C1 realtime bucket series when provided and computes per-bucket failure rate', () => {
    const result = buildTrendChartOptions({
      bundle: {
        jobs: { labels: [], series: { running: [], failed: [] } },
        alerts: { labels: [], series: { open: [], acked: [], closed: [] } },
        sla: { labels: [], series: { onTime: [], violation: [] }, totalWithSla: 0 },
        triggerTypes: { items: [] },
        workerLoads: { items: [] },
      },
      realtime: {
        windowHours: 6,
        bucketMinutes: 15,
        jobs: [
          { bucketStart: '2026-12-10T02:00:00Z', succeeded: 8, running: 1, failed: 1, other: 0 },
          { bucketStart: '2026-12-10T02:15:00Z', succeeded: 10, running: 0, failed: 0, other: 0 },
        ],
        alerts: [
          { bucketStart: '2026-12-10T02:00:00Z', critical: 1, warning: 2, info: 0 },
          { bucketStart: '2026-12-10T02:15:00Z', critical: 0, warning: 0, info: 1 },
        ],
        sla: [
          { bucketStart: '2026-12-10T02:00:00Z', onTime: 7, breached: 1 },
          { bucketStart: '2026-12-10T02:15:00Z', onTime: 10, breached: 0 },
        ],
      },
      summary: null,
      dark: false,
      t,
    })

    const jobsOpt = result.jobsTrendOption as { series: Array<{ data: number[] }> }
    expect(jobsOpt.series).toHaveLength(3)
    expect(jobsOpt.series[0].data).toEqual([8, 10])
    expect(jobsOpt.series[2].data).toEqual([1, 0])
    const failRateOpt = result.failRateTrendOption as { series: Array<{ data: number[] }> }
    expect(failRateOpt.series[0].data).toEqual([10, 0])
  })

  it('builds A4 job status donut, hot workers chart, and C3 worker capacity chart', () => {
    const dist = buildDistributionAndGaugeOptions({
      bundle: {
        jobs: { labels: [], series: { running: [], failed: [] } },
        alerts: { labels: [], series: { open: [], acked: [], closed: [] } },
        sla: {
          labels: [],
          series: { onTime: [9], violation: [1] },
          totalWithSla: 10,
          onTimeTotal: 9,
        },
        triggerTypes: { items: [{ name: 'CRON', value: 12 }] },
        workerLoads: { items: [{ name: 'IMPORT', value: 3 }] },
        jobByStatus: {
          items: [
            { name: 'SUCCESS', value: 20 },
            { name: 'FAILED', value: 2 },
          ],
        },
        activePartitionsByWorker: { items: [{ name: 'w-1', value: 7 }] },
        workerCapacities: [
          {
            workerCode: 'w-1',
            workerGroup: 'IMPORT',
            status: 'ONLINE',
            currentLoad: 7,
            maxConcurrent: 8,
            utilizationPercent: 87.5,
          },
        ],
      },
      summary: null,
      dark: true,
      t,
    })

    const jobStatus = dist.jobStatusOption as { series: Array<{ type: string; data: unknown[] }> }
    expect(jobStatus.series[0].type).toBe('pie')
    expect(jobStatus.series[0].data).toHaveLength(2)
    const cap = dist.workerCapacityOption as { yAxis: { data: string[] } }
    expect(cap.yAxis.data).toEqual(['w-1 (7/8)'])
    const hot = dist.hotWorkersOption as { yAxis: { data: string[] } }
    expect(hot.yAxis.data).toEqual(['w-1'])
  })

  it('builds B2 scheduler concurrency vs effective cap line chart in chronological order', () => {
    const opt = buildSchedulerHistoryChartOption({
      history: [
        {
          id: 2,
          tenantId: 'ta',
          snapshotAt: '2026-12-10T03:00:00Z',
          fairShareGroup: 'default',
          policyCode: 'p1',
          activeJobs: 6,
          activePartitions: 18,
          maxJobsBase: 8,
          burstLimit: 2,
          effectiveJobCap: 10,
          groupActiveJobs: 6,
          groupMaxJobs: 10,
          quotaResetPolicy: 'DAILY',
          onlineWorkers: 4,
          detailJson: '{}',
        },
        {
          id: 1,
          tenantId: 'ta',
          snapshotAt: '2026-12-10T02:00:00Z',
          fairShareGroup: 'default',
          policyCode: 'p1',
          activeJobs: 4,
          activePartitions: 12,
          maxJobsBase: 8,
          burstLimit: 2,
          effectiveJobCap: 10,
          groupActiveJobs: 4,
          groupMaxJobs: 10,
          quotaResetPolicy: 'DAILY',
          onlineWorkers: 4,
          detailJson: '{}',
        },
      ],
      dark: false,
      t,
    }) as { series: Array<{ data: number[] }> }

    expect(opt.series[0].data).toEqual([4, 6])
    expect(opt.series[1].data).toEqual([10, 10])
    expect(opt.series[2].data).toEqual([12, 18])
  })

  it('renders 0-value charts instead of empty placeholders for fixed-dimension panels when counts are zero', () => {
    const dist = buildDistributionAndGaugeOptions({
      bundle: {
        jobs: { labels: [], series: { running: [], failed: [] } },
        alerts: { labels: [], series: { open: [], acked: [], closed: [] } },
        sla: { labels: [], series: { onTime: [], violation: [] }, totalWithSla: 0 },
        triggerTypes: { items: [] },
        workerLoads: { items: [] },
      },
      summary: null,
      dark: false,
      t,
    })

    const slaGauge = dist.slaGaugeOption as {
      series: Array<{ type: string; data: Array<{ value: number; name: string }> }>
    }
    expect(slaGauge.series[0].type).toBe('gauge')
    expect(slaGauge.series[0].data[0]).toEqual({ value: 0, name: '0 / 0' })

    const jobStatus = dist.jobStatusOption as { series: Array<{ data: number[] }> }
    expect(jobStatus.series).toHaveLength(3)
    expect(jobStatus.series.every((s) => s.data[0] === 0)).toBe(true)

    const workerStatus = dist.workerStatusOption as {
      series: Array<{ data: Array<{ value: number }> }>
    }
    expect(workerStatus.series[0].data.map((d) => d.value)).toEqual([0, 0, 0])

    const alertSeverity = dist.alertSeverityOption as {
      series: Array<{ data: Array<{ value: number }> }>
    }
    expect(alertSeverity.series[0].data.map((d) => d.value)).toEqual([0, 0])

    const outboxHealth = dist.outboxHealthOption as {
      title: { text: string; subtext: string }
      series: Array<{ type: string }>
    }
    expect(outboxHealth.series[0].type).toBe('pie')
    expect(outboxHealth.title.text).toBe('0')
    expect(outboxHealth.title.subtext).toBe('opsSummary.outboxHealthy')
  })
})
