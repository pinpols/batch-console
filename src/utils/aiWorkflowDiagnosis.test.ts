import { describe, expect, it } from 'vitest'
import type { WorkflowExecutionProgress } from '@/api/workflowRuns'
import type { CalendarDependencyWait } from '@/api/dependencyWaits'
import { buildWorkflowRunDiagnosis } from './aiWorkflowDiagnosis'

function baseProgress(
  overrides: Partial<WorkflowExecutionProgress> = {},
): WorkflowExecutionProgress {
  return {
    workflowRunId: 88,
    tenantId: 'tenant-a',
    workflowDefinitionId: 12,
    runStatus: 'RUNNING',
    bizDate: '2026-12-10',
    startedAt: '2026-12-10T23:00:00Z',
    finishedAt: null,
    snapshotAvailable: true,
    generatedAt: '2026-12-11T00:15:00Z',
    nodes: [
      {
        nodeCode: 'extract',
        nodeName: '对账抽取',
        nodeType: 'JOB',
        relatedJobCode: 'JOB_EXTRACT',
        nodeStatus: 'SUCCESS',
        activeSteps: [],
        startedAt: '2026-12-10T23:00:05Z',
        finishedAt: '2026-12-10T23:05:00Z',
      },
      {
        nodeCode: 'settle',
        nodeName: '跨日清算',
        nodeType: 'JOB',
        relatedJobCode: 'JOB_SETTLE',
        nodeStatus: 'WAITING_DEPENDENCY',
        activeSteps: [],
      },
      {
        nodeCode: 'report',
        nodeName: '监管报表',
        nodeType: 'JOB',
        relatedJobCode: 'JOB_REPORT',
        nodeStatus: 'PENDING',
        activeSteps: [],
      },
    ],
    edges: [
      { fromNodeCode: 'extract', toNodeCode: 'settle', edgeType: 'ON_SUCCESS' },
      { fromNodeCode: 'settle', toNodeCode: 'report', edgeType: 'ON_SUCCESS' },
    ],
    ...overrides,
  }
}

describe('buildWorkflowRunDiagnosis', () => {
  it('跨日依赖未完成时识别为 CROSS_DAY_DEPENDENCY，计算下游影响并区分已确认与已排除方向', () => {
    const calendarWaits: CalendarDependencyWait[] = [
      {
        id: 501,
        tenantId: 'tenant-a',
        calendarCode: 'CN_TRADING',
        bizDate: '2026-12-10',
        waitStatus: 'WAITING',
        firstWaitingAt: '2026-12-10T23:05:10Z',
        lastCheckedAt: '2026-12-11T00:10:00Z',
        attemptCount: 3,
      },
    ]
    const diag = buildWorkflowRunDiagnosis(baseProgress(), [], calendarWaits, { mobile: false })

    expect(diag.primaryCategory).toBe('CROSS_DAY_DEPENDENCY')
    expect(diag.blockedNodes.map((n) => n.nodeCode)).toEqual(['settle'])
    expect(diag.impactedDownstreamCodes).toEqual(['report'])
    expect(diag.checkDirections.find((d) => d.id === 'dependencyWait')?.status).toBe('confirmed')
    expect(diag.checkDirections.find((d) => d.id === 'workerExecution')?.status).toBe('excluded')
    expect(diag.nextActions.some((a) => a.to === '/scheduler/snapshot')).toBe(true)
    expect(diag.mermaidSource).toContain('flowchart LR')
    expect(diag.mermaidSource).toContain('settle')
  })

  it('Worker 节点执行失败时与跨日依赖给出不同证据和下一步，并适配移动端 /m/* 跳转路径', () => {
    const failedProgress = baseProgress({
      runStatus: 'FAILED',
      nodes: [
        {
          nodeCode: 'extract',
          nodeName: '对账抽取',
          nodeType: 'JOB',
          relatedJobCode: 'JOB_EXTRACT',
          nodeStatus: 'SUCCESS',
          activeSteps: [],
        },
        {
          nodeCode: 'settle',
          nodeName: '核心清算',
          nodeType: 'JOB',
          relatedJobCode: 'JOB_SETTLE',
          nodeStatus: 'FAILED',
          jobInstanceId: 9021,
          errorCode: 'ERR_PARTITION_TIMEOUT',
          activeSteps: [],
          startedAt: '2026-12-10T23:10:00Z',
        },
        {
          nodeCode: 'report',
          nodeName: '监管报表',
          nodeType: 'JOB',
          relatedJobCode: 'JOB_REPORT',
          nodeStatus: 'NOT_EXECUTED',
          activeSteps: [],
        },
      ],
    })

    const desktopDiag = buildWorkflowRunDiagnosis(failedProgress, [], [], { mobile: false })
    expect(desktopDiag.primaryCategory).toBe('NODE_FAILED')
    expect(desktopDiag.reasonKey).toBe('aiDiag.reasonNodeFailedWithCode')
    expect(desktopDiag.nextActions[0].to).toBe('/monitor/job-instances/9021')
    expect(
      desktopDiag.evidences.some((e) => e.to === '/observability/queries?tab=deadLetters'),
    ).toBe(true)

    const mobileDiag = buildWorkflowRunDiagnosis(failedProgress, [], [], { mobile: true })
    expect(mobileDiag.nextActions[0].to).toBe('/m/jobs/9021')
    expect(mobileDiag.evidences.some((e) => e.to === '/m/outbox')).toBe(true)
  })

  it('子作业已终态但工作流节点仍为 READY 时识别为 RESULT_UNCONFIRMED', () => {
    const unconfirmedProgress = baseProgress({
      nodes: [
        {
          nodeCode: 'settle',
          nodeName: '结果回写',
          nodeType: 'JOB',
          nodeStatus: 'READY',
          jobInstanceId: 777,
          jobInstanceStatus: 'SUCCESS',
          activeSteps: [],
        },
      ],
      edges: [],
    })
    const diag = buildWorkflowRunDiagnosis(unconfirmedProgress)
    expect(diag.primaryCategory).toBe('RESULT_UNCONFIRMED')
    expect(diag.checkDirections.find((d) => d.id === 'resultUnconfirmed')?.status).toBe('confirmed')
    expect(diag.timeline.some((item) => item.id === 'result-unconfirmed')).toBe(true)
  })
})
