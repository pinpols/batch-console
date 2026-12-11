import { describe, expect, it } from 'vitest'
import type {
  ConsoleJobInstanceResponse,
  ConsoleJobStepInstanceResponse,
} from '@/types/console-api'
import { buildJobInstanceDiagnosis } from './aiJobDiagnosis'

function baseInstance(
  overrides: Partial<ConsoleJobInstanceResponse> = {},
): ConsoleJobInstanceResponse {
  return {
    id: 301,
    tenantId: 'tenant-a',
    jobCode: 'JOB_DAILY_SETTLE',
    instanceNo: 'INST-301',
    bizDate: '2026-12-10',
    triggerType: 'SCHEDULE',
    instanceStatus: 'FAILED',
    batchNo: 'B01',
    operatorId: 'system',
    rerunFlag: false,
    retryFlag: true,
    rerunReason: '',
    relatedFileId: 19,
    parentInstanceId: 0,
    queueCode: 'Q_CORE',
    workerGroup: 'WG_A',
    priority: 5,
    traceId: 'trace-xyz-1',
    paramsSnapshot: '{}',
    resultSummary: '',
    deadlineAt: '',
    expectedDurationSeconds: 120,
    slaAlertedAt: '',
    startedAt: '2026-12-10T23:00:00Z',
    finishedAt: '2026-12-10T23:05:00Z',
    ...overrides,
  }
}

describe('buildJobInstanceDiagnosis', () => {
  it('识别步骤失败、生成耗时/重试对比表，并按桌面与移动端分别映射日志和死信跳转', () => {
    const steps: ConsoleJobStepInstanceResponse[] = [
      {
        id: 1,
        tenantId: 'tenant-a',
        jobInstanceId: 301,
        jobPartitionId: 10,
        jobTaskId: 100,
        stepCode: 'STEP_LOAD',
        stepType: 'READ',
        stepStatus: 'SUCCESS',
        retryCount: 0,
        relatedFileId: 0,
        resultSummary: '',
        errorCode: '',
        errorMessage: '',
        startedAt: '2026-12-10T23:00:00Z',
        finishedAt: '2026-12-10T23:01:00Z',
      },
      {
        id: 2,
        tenantId: 'tenant-a',
        jobInstanceId: 301,
        jobPartitionId: 11,
        jobTaskId: 101,
        stepCode: 'STEP_CALC',
        stepType: 'PROCESS',
        stepStatus: 'FAILED',
        retryCount: 2,
        relatedFileId: 0,
        resultSummary: '',
        errorCode: 'ERR_LOCK_TIMEOUT',
        errorMessage: 'lock wait timeout',
        startedAt: '2026-12-10T23:01:00Z',
        finishedAt: '2026-12-10T23:05:00Z',
      },
    ]

    const desktop = buildJobInstanceDiagnosis(baseInstance(), steps, {
      mobile: false,
      collectedAt: '2026-12-11T00:00:00Z',
    })
    expect(desktop.primaryCategory).toBe('STEP_FAILED')
    expect(desktop.totalRetries).toBe(2)
    expect(desktop.comparisonRows[0]).toMatchObject({
      id: 'duration',
      baselineText: '2m',
      actualText: '5m',
      tone: 'danger',
    })
    expect(desktop.stepRows[0].stepCode).toBe('STEP_CALC')
    expect(desktop.nextActions[0].to).toBe('/observability/trace?traceId=trace-xyz-1')
    expect(desktop.nextActions.some((a) => a.to === '/observability/queries?tab=deadLetters')).toBe(
      true,
    )

    const mobile = buildJobInstanceDiagnosis(baseInstance(), steps, {
      mobile: true,
      collectedAt: '2026-12-11T00:00:00Z',
    })
    expect(mobile.nextActions[0].to).toBe('/m/logs?traceId=trace-xyz-1')
    expect(mobile.nextActions.some((a) => a.to === '/m/outbox')).toBe(true)
  })

  it('无失败步骤但实际耗时超过预期时识别为 SLA_BREACHED', () => {
    const slow = baseInstance({
      instanceStatus: 'RUNNING',
      retryFlag: false,
      finishedAt: '',
      expectedDurationSeconds: 60,
      startedAt: '2026-12-10T23:00:00Z',
    })
    const diag = buildJobInstanceDiagnosis(slow, [], {
      collectedAt: '2026-12-10T23:05:00Z',
    })
    expect(diag.primaryCategory).toBe('SLA_BREACHED')
  })
})
