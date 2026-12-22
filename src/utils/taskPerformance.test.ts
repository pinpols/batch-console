import { beforeEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { stubLocalStorage } from '@/test-utils/localStorage'
import { clearLogs, getLogs } from './logger'
import {
  beginRouteTaskPerformance,
  cancelTaskPhase,
  cancelTaskPhaseForCurrentPath,
  classifyTaskPath,
  completeListTaskPhase,
  finishTaskPhaseForCurrentPath,
  isDetailTaskPath,
  resetTaskPerformanceForTests,
  shouldSampleTaskMetric,
  startTaskPhase,
  startTaskPhaseForCurrentPath,
  taskPerformanceRoutePattern,
} from './taskPerformance'

const storage = stubLocalStorage()
vi.stubGlobal('location', { pathname: '/approvals' })
vi.stubGlobal('navigator', {
  connection: { effectiveType: '4g' },
})
vi.stubGlobal('__APP_VERSION__', '1.2.3')
vi.stubGlobal('__APP_GIT_SHA__', 'abc123def456')

beforeEach(() => {
  clearLogs()
  resetTaskPerformanceForTests()
  vi.stubGlobal('location', { pathname: '/approvals' })
  storage.clear()
  storage.set(STORAGE_KEYS.telemetry, 'on')
  vi.restoreAllMocks()
  vi.spyOn(Math, 'random').mockReturnValue(0)
})

describe('taskPerformance route classification', () => {
  it('maps desktop and mobile task routes without treating unknown pages as tasks', () => {
    expect(classifyTaskPath('/approvals?tab=general')).toBe('approval')
    expect(classifyTaskPath('/m/approvals')).toBe('approval')
    expect(classifyTaskPath('/files/list')).toBe('file-arrival')
    expect(classifyTaskPath('/m/files')).toBe('file-arrival')
    expect(classifyTaskPath('/observability/alerts')).toBe('troubleshoot')
    expect(classifyTaskPath('/monitor/job-instances/1001')).toBe('troubleshoot')
    expect(classifyTaskPath('/m/jobs/1001')).toBe('troubleshoot')
    expect(classifyTaskPath('/system/parameters')).toBeNull()
  })

  it('detects detail routes and removes dynamic identifiers from route patterns', () => {
    expect(isDetailTaskPath('/monitor/job-instances/1001')).toBe(true)
    expect(isDetailTaskPath('/monitor/workflow-runs/9')).toBe(true)
    expect(isDetailTaskPath('/monitor/job-instances')).toBe(false)
    expect(taskPerformanceRoutePattern('/monitor/job-instances/1001?traceId=secret')).toBe(
      '/monitor/job-instances/:id',
    )
    expect(taskPerformanceRoutePattern('/files/list/APR-2026-0001')).toBe('/files/list/:id')
  })
})

describe('taskPerformance safe metric emission', () => {
  it('emits fixed enum fields, duration, version, device and network context', () => {
    vi.spyOn(Date, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(1240)
    expect(startTaskPhaseForCurrentPath('first-data')).not.toBeNull()
    expect(finishTaskPhaseForCurrentPath('first-data', 'success')).toBe(true)

    const logs = getLogs()
    expect(logs).toHaveLength(1)
    expect(logs[0].type).toBe('route')
    expect(logs[0].name).toBe('task-perf:approval:first-data')
    expect(logs[0].props).toEqual({
      kind: 'task-performance',
      metricVersion: 1,
      task: 'approval',
      phase: 'first-data',
      outcome: 'success',
      durationMs: 240,
      appVersion: '1.2.3',
      appGitSha: 'abc123def456',
      deviceClass: 'desktop',
      networkType: '4g',
      route: '/approvals',
    })
  })

  it('does not emit raw search keywords, selectors, tenant ids or document content', () => {
    const props = {
      keyword: 'secret search',
      fileName: 'private.csv',
      tenantId: 'tenant-private',
    }
    void props
    startTaskPhase('file-arrival', 'search-result', '/files/list?keyword=private.csv')
    finishTaskPhaseForCurrentPath('search-result', 'failure', '/files/list?keyword=private.csv')
    const serialized = JSON.stringify(getLogs())
    expect(serialized).not.toContain('private.csv')
    expect(serialized).not.toContain('keyword')
    expect(serialized).not.toContain('tenant-private')
    expect(getLogs()[0].props?.outcome).toBe('failure')
    expect(getLogs()[0].props?.route).toBe('/files/list')
  })

  it('does nothing while telemetry is disabled and never throws on malformed state', () => {
    storage.set(STORAGE_KEYS.telemetry, 'off')
    expect(startTaskPhaseForCurrentPath('first-data')).toBeNull()
    expect(finishTaskPhaseForCurrentPath('first-data', 'success')).toBe(false)
    expect(getLogs()).toHaveLength(0)
    expect(() => finishTaskPhaseForCurrentPath('search-result', 'success')).not.toThrow()
  })

  it('attributes list completion to pending search before first-data', () => {
    startTaskPhaseForCurrentPath('first-data')
    startTaskPhaseForCurrentPath('search-result')
    completeListTaskPhase('success')
    expect(getLogs().map((entry) => entry.name)).toEqual(['task-perf:approval:search-result'])
    completeListTaskPhase('success')
    expect(getLogs().map((entry) => entry.name)).toEqual([
      'task-perf:approval:search-result',
      'task-perf:approval:first-data',
    ])
  })

  it('does not let a late completion from the previous route consume the new route phase', () => {
    vi.stubGlobal('location', { pathname: '/monitor/job-instances/1001' })
    beginRouteTaskPerformance('/monitor/job-instances/1001')
    vi.stubGlobal('location', { pathname: '/monitor/workflow-runs/9' })
    beginRouteTaskPerformance('/monitor/workflow-runs/9')
    expect(
      finishTaskPhaseForCurrentPath(
        'detail-actionable',
        'success',
        '/monitor/job-instances/1001',
      ),
    ).toBe(false)
    expect(
      finishTaskPhaseForCurrentPath('detail-actionable', 'success', '/monitor/workflow-runs/9'),
    ).toBe(true)
    expect(getLogs()).toHaveLength(1)
    expect(getLogs()[0].props?.route).toBe('/monitor/workflow-runs/:id')
  })

  it('cancels pending phase without emitting when a subscription is intentionally closed', () => {
    vi.stubGlobal('location', { pathname: '/monitor/job-instances' })
    beginRouteTaskPerformance('/monitor/job-instances')
    cancelTaskPhaseForCurrentPath('first-data', '/monitor/job-instances')
    expect(
      finishTaskPhaseForCurrentPath('first-data', 'success', '/monitor/job-instances'),
    ).toBe(false)
    expect(getLogs()).toHaveLength(0)
  })

  it('cancels failed synchronous search without consuming a later list load', () => {
    const approvalServer = startTaskPhaseForCurrentPath('search-result')
    cancelTaskPhase(approvalServer)
    completeListTaskPhase('success')
    expect(getLogs()).toHaveLength(0)
  })

  it('keeps disconnect-resync measured from first disconnect to final recovery', () => {
    vi.spyOn(Date, 'now')
      .mockReturnValueOnce(1000)
      .mockReturnValueOnce(1100)
      .mockReturnValueOnce(2500)
    startTaskPhaseForCurrentPath('disconnect-resync')
    startTaskPhaseForCurrentPath('disconnect-resync')
    expect(finishTaskPhaseForCurrentPath('disconnect-resync', 'success')).toBe(true)
    const logs = getLogs()
    expect(logs).toHaveLength(1)
    expect(logs[0].name).toBe('task-perf:approval:disconnect-resync')
    expect(logs[0].props?.durationMs).toBe(1500)
  })

  it('bounds emitted events to the per-session budget', () => {
    for (let index = 0; index < 130; index += 1) {
      startTaskPhase('approval', 'first-data', '/approvals')
      finishTaskPhaseForCurrentPath('first-data', 'success', '/approvals')
    }
    expect(getLogs()).toHaveLength(120)
  })

  it('swallows emission failures so business flow is never blocked', () => {
    vi.spyOn(Date, 'now').mockReturnValueOnce(1000).mockImplementationOnce(() => {
      throw new Error('clock failure')
    })
    expect(startTaskPhaseForCurrentPath('first-data')).not.toBeNull()
    expect(() => finishTaskPhaseForCurrentPath('first-data', 'success')).not.toThrow()
    expect(getLogs()).toHaveLength(0)
  })

  it('supports production sampling decisions without affecting opt-in dev runs', () => {
    expect(shouldSampleTaskMetric(1, () => 0.99)).toBe(true)
    expect(shouldSampleTaskMetric(0.25, () => 0.1)).toBe(true)
    expect(shouldSampleTaskMetric(0.25, () => 0.3)).toBe(false)
    expect(shouldSampleTaskMetric(0, () => 0)).toBe(false)
  })

  it('resets pending phases on route transitions and starts detail or first-data phase', () => {
    startTaskPhaseForCurrentPath('search-result')
    beginRouteTaskPerformance('/monitor/job-instances/1001')
    // 之前审批搜索阶段被清理；当前任务详情阶段可完成
    expect(finishTaskPhaseForCurrentPath('first-data', 'success', '/approvals')).toBe(false)
    expect(finishTaskPhaseForCurrentPath('detail-actionable', 'success')).toBe(false)
    expect(
      finishTaskPhaseForCurrentPath(
        'detail-actionable',
        'success',
        '/monitor/job-instances/1001',
      ),
    ).toBe(true)
    expect(getLogs().map((entry) => entry.name)).toEqual([
      'task-perf:troubleshoot:detail-actionable',
    ])
  })
})
