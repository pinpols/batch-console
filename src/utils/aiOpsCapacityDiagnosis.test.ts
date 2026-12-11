import { describe, expect, it } from 'vitest'
import type { DashboardBundle } from '@/api/dashboard'
import type {
  ConsoleOpsSummaryResponse,
  ConsoleSchedulerSnapshotResponse,
  ConsoleWorkflowRunResponse,
} from '@/types/console-api'
import { buildOpsCapacityDiagnosis } from './aiOpsCapacityDiagnosis'

const sampleSummary: ConsoleOpsSummaryResponse = {
  tenantId: 'tenant-a',
  pendingApprovals: 1,
  openAlerts: 3,
  criticalAlerts: 0,
  runningJobs: 8,
  failedJobs: 0,
  slaBreaches: 1,
  onlineWorkers: 4,
  drainingWorkers: 0,
  offlineWorkers: 0,
  outboxRetryBacklog: 2,
  outboxDeliveryFailures: 0,
}

const sampleBundle = {
  jobs: {
    labels: ['12-05', '12-06', '12-07', '12-08', '12-09', '12-10', '12-11'],
    series: {
      succeeded: [10, 12, 11, 14, 15, 13, 9],
      failed: [0, 0, 1, 0, 0, 2, 1],
    },
  },
  workerCapacitySummary: {
    totalCurrentLoad: 18,
    totalMaxConcurrent: 20,
    onlineCurrentLoad: 18,
    onlineMaxConcurrent: 20,
    utilizationPercent: 90,
  },
} as unknown as DashboardBundle

const sampleSnapshot = {
  generatedAt: '2026-12-11T01:00:00Z',
  tenantId: 'tenant-a',
  policies: [],
  workers: [],
  queues: [
    {
      queueCode: 'Q_HEAVY',
      activeJobs: 9,
      effectiveMaxRunningJobs: 10,
      waitingPartitions: 14,
    },
  ],
} as unknown as ConsoleSchedulerSnapshotResponse

const sampleRuns: ConsoleWorkflowRunResponse[] = [
  {
    id: 101,
    tenantId: 'tenant-a',
    workflowDefinitionId: 1,
    relatedJobInstanceId: 0,
    bizDate: '2026-12-10',
    runStatus: 'SUCCESS',
    currentNodeCode: 'end',
    traceId: 't1',
    startedAt: '',
    finishedAt: '',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 102,
    tenantId: 'tenant-a',
    workflowDefinitionId: 1,
    relatedJobInstanceId: 0,
    bizDate: '2026-12-10',
    runStatus: 'FAILED',
    currentNodeCode: 'settle',
    traceId: 't2',
    startedAt: '',
    finishedAt: '',
    createdAt: '',
    updatedAt: '',
  },
]

describe('buildOpsCapacityDiagnosis', () => {
  it('识别高饱和度与排队分片、输出 7 日趋势和容量条，并将失败工作流实例置顶供选择', () => {
    const desktop = buildOpsCapacityDiagnosis(
      sampleSummary,
      sampleBundle,
      sampleSnapshot,
      sampleRuns,
      { mobile: false },
    )
    expect(desktop.primaryCategory).toBe('CAPACITY_SATURATED')
    expect(desktop.workerUtilizationPercent).toBe(90)
    expect(desktop.waitingPartitions).toBe(14)
    expect(desktop.trendPoints).toHaveLength(7)
    expect(desktop.capacityBars.length).toBeGreaterThanOrEqual(2)
    expect(desktop.selectableRuns[0].id).toBe(102)
    expect(desktop.nextActions.some((a) => a.to === '/scheduler/snapshot')).toBe(true)

    const mobile = buildOpsCapacityDiagnosis(
      sampleSummary,
      sampleBundle,
      sampleSnapshot,
      sampleRuns,
      { mobile: true },
    )
    expect(mobile.nextActions.some((a) => a.to === '/m/workers')).toBe(true)
    expect(mobile.nextActions.some((a) => a.to === '/m/alerts')).toBe(true)
  })
})
