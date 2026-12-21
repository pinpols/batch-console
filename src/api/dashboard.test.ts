import { describe, expect, it, vi } from 'vitest'
import { getDashboardWeeklyJobs, normalizeDashboardBundle } from './dashboard'
import { get } from './client'

vi.mock('./client', () => ({
  get: vi.fn(),
}))

const mockedGet = vi.mocked(get)

describe('normalizeDashboardBundle', () => {
  it('preserves the SLA denominator when a terminal row has no finish time', () => {
    const bundle = normalizeDashboardBundle({
      jobStats: {},
      triggerStats: {},
      alertStats: {},
      workerStats: {},
      slaStats: {
        onTime: 1,
        breached: 1,
        totalWithSla: 3,
        dailyTrend: [{ day: '2026-10-26', onTime: 1, breached: 1 }],
      },
    })

    expect(bundle.sla.totalWithSla).toBe(3)
    expect(bundle.sla.series.onTime).toEqual([1])
    expect(bundle.sla.series.violation).toEqual([1])
  })

  it('parses OpenAPI long-table trends and distributions for jobs, alerts, triggers and workers', () => {
    const bundle = normalizeDashboardBundle({
      jobStats: {
        dailyTrend: [
          { day: '2026-12-09', status: 'SUCCESS', count: 12 },
          { day: '2026-12-09', status: 'RUNNING', count: 2 },
          { day: '2026-12-09', status: 'FAILED', count: 1 },
          { day: '2026-12-10', status: 'SUCCESS', count: 18 },
        ],
      },
      alertStats: {
        dailyTrend: [
          { day: '2026-12-09', severity: 'CRITICAL', count: 2 },
          { day: '2026-12-09', severity: 'WARNING', count: 3 },
          { day: '2026-12-10', severity: 'INFO', count: 1 },
        ],
      },
      triggerStats: {
        byTriggerType: [
          { type: 'SCHEDULED', count: 40 },
          { type: 'MANUAL', count: 5 },
        ],
      },
      workerStats: {
        byWorkerGroup: [
          { workerGroup: 'core', status: 'ONLINE', count: 3 },
          { workerGroup: 'core', status: 'DRAINING', count: 1 },
          { workerGroup: 'edge', status: 'ONLINE', count: 2 },
        ],
      },
      slaStats: {},
    })

    expect(bundle.jobs.labels).toEqual(['2026-12-09', '2026-12-10'])
    expect(bundle.jobs.series.running).toEqual([14, 18])
    expect(bundle.jobs.series.failed).toEqual([1, 0])
    expect(bundle.alerts.labels).toEqual(['2026-12-09', '2026-12-10'])
    expect(bundle.alerts.series.open).toEqual([2, 0])
    expect(bundle.alerts.series.acked).toEqual([3, 0])
    expect(bundle.alerts.series.closed).toEqual([0, 1])
    expect(bundle.triggerTypes.items).toEqual([
      { name: 'SCHEDULED', value: 40 },
      { name: 'MANUAL', value: 5 },
    ])
    expect(bundle.workerLoads.items).toEqual([
      { name: 'core', value: 4 },
      { name: 'edge', value: 2 },
    ])
  })

  it('preserves full jobByStatus, activePartitionsByWorker, workerCapacities, and SLA averages for A4/A5/C3', () => {
    const bundle = normalizeDashboardBundle({
      jobStats: {
        total: 42,
        byStatus: { SUCCESS: 35, RUNNING: 4, FAILED: 3 },
        dailyTrend: [],
      },
      triggerStats: {},
      alertStats: {},
      workerStats: {
        byWorkerGroup: [{ workerGroup: 'IMPORT', status: 'ONLINE', count: 2 }],
        activePartitionsByWorker: [{ workerCode: 'w-hot', activePartitions: 9 }],
        workerCapacities: [
          {
            workerCode: 'w-hot',
            workerGroup: 'IMPORT',
            status: 'ONLINE',
            currentLoad: 6,
            maxConcurrent: 8,
            utilizationPercent: 75,
          },
        ],
        capacitySummary: {
          totalCurrentLoad: 6,
          totalMaxConcurrent: 8,
          onlineCurrentLoad: 6,
          onlineMaxConcurrent: 8,
          utilizationPercent: 75,
        },
      },
      slaStats: {
        onTime: 18,
        breached: 2,
        totalWithSla: 20,
        avgDurationSeconds: 45.6,
        dailyTrend: [],
      },
    })

    expect(bundle.jobTotal).toBe(42)
    expect(bundle.jobByStatus?.items).toEqual([
      { name: 'SUCCESS', value: 35 },
      { name: 'RUNNING', value: 4 },
      { name: 'FAILED', value: 3 },
    ])
    expect(bundle.activePartitionsByWorker?.items).toEqual([{ name: 'w-hot', value: 9 }])
    expect(bundle.workerCapacities).toHaveLength(1)
    expect(bundle.workerCapacities?.[0].utilizationPercent).toBe(75)
    expect(bundle.workerCapacitySummary?.onlineMaxConcurrent).toBe(8)
    expect(bundle.sla.onTimeTotal).toBe(18)
    expect(bundle.sla.breachedTotal).toBe(2)
    expect(bundle.sla.avgDurationSeconds).toBe(45.6)
  })
})

describe('getDashboardWeeklyJobs', () => {
  it('只拉取作业统计接口并归一化为近 7 天趋势', async () => {
    mockedGet.mockReset()
    mockedGet.mockResolvedValue({
      dailyTrend: [
        { day: '2026-12-09', status: 'SUCCESS', count: 4 },
        { day: '2026-12-09', status: 'FAILED', count: 1 },
        { day: '2026-12-10', status: 'SUCCESS', count: 6 },
      ],
    })

    const metric = await getDashboardWeeklyJobs('tenant-a')

    expect(mockedGet).toHaveBeenCalledTimes(1)
    expect(mockedGet).toHaveBeenCalledWith('/api/console/dashboard/job-stats', {
      tenantId: 'tenant-a',
      days: 7,
    })
    expect(metric).toEqual({
      labels: ['2026-12-09', '2026-12-10'],
      series: { running: [4, 6], failed: [1, 0] },
    })
  })
})
