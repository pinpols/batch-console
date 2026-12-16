import { beforeEach, describe, expect, it } from 'vitest'
import {
  isAiQuotaExhausted,
  resolveAiDiagnosisTargetRoute,
  resolveAiReferenceRoute,
  useAiAssistantStore,
} from './aiAssistant'

describe('useAiAssistantStore', () => {
  beforeEach(() => {
    useAiAssistantStore().resetAll()
  })

  it('支持写入白名单对象引用递增序号，并在清理后置空', () => {
    const store = useAiAssistantStore()
    const before = store.requestSeq

    store.openWithReference({
      objectType: 'DEAD_LETTER',
      objectId: '77',
      label: '死信任务 #77',
      prompt: '排查死信 #77',
    })

    expect(store.requestSeq).toBe(before + 1)
    expect(store.activeReference).toEqual({
      objectType: 'DEAD_LETTER',
      objectId: '77',
      label: '死信任务 #77',
      prompt: '排查死信 #77',
    })

    store.clearReference()
    expect(store.activeReference).toBeNull()
  })

  it('按桌面与移动端解析系统对象规范跳转路由', () => {
    expect(
      resolveAiReferenceRoute({ objectType: 'WORKFLOW_RUN', objectId: '1024', label: 'r' }, false),
    ).toBe('/monitor/workflow-runs/1024')
    expect(
      resolveAiReferenceRoute({ objectType: 'WORKFLOW_RUN', objectId: '1024', label: 'r' }, true),
    ).toBe('/m/workflow/run/1024')
    expect(
      resolveAiReferenceRoute({ objectType: 'JOB_INSTANCE', objectId: '2048', label: 'j' }, true),
    ).toBe('/m/jobs/2048')
    expect(
      resolveAiReferenceRoute({ objectType: 'DEAD_LETTER', objectId: '88', label: 'd' }, false),
    ).toBe('/observability/queries?tab=deadLetters&deadLetterId=88')
    expect(
      resolveAiReferenceRoute({ objectType: 'DEAD_LETTER', objectId: '88', label: 'd' }, true),
    ).toBe('/m/outbox')
  })

  it('支持抽屉到完整页的一次性交接消费与切租户重置', () => {
    const store = useAiAssistantStore()
    store.handoffToFullPage({
      sessionId: 'sess-1',
      prompt: '继续分析',
      sourcePath: '/monitor/workflow-runs/1024',
      sourceLabel: '工作流运行 #1024',
      reference: { objectType: 'WORKFLOW_RUN', objectId: '1024', label: '工作流运行 #1024' },
      preserveLiveStream: true,
    })

    const handoff = store.consumeFullPageHandoff()
    expect(handoff?.sessionId).toBe('sess-1')
    expect(handoff?.sourcePath).toBe('/monitor/workflow-runs/1024')
    expect(handoff?.preserveLiveStream).toBe(true)
    expect(store.consumeFullPageHandoff()).toBeNull()
  })

  it('预算耗尽或禁用时标记不可用并阻止静默打开', () => {
    const store = useAiAssistantStore()
    expect(
      isAiQuotaExhausted({
        month: '2026-12',
        requestCount: 10,
        promptTokens: 1000,
        completionTokens: 500,
        estimatedCostUsd: 9.5,
        reservedCostUsd: 0.6,
        monthlyBudgetUsd: 10,
      }),
    ).toBe(true)

    store.syncCostSummary({
      month: '2026-12',
      requestCount: 10,
      promptTokens: 1000,
      completionTokens: 500,
      estimatedCostUsd: 10,
      reservedCostUsd: 0,
      monthlyBudgetUsd: 10,
    })
    expect(store.available).toBe(false)
    expect(store.availability).toBe('quota_exhausted')
    expect(store.quotaPercent).toBe(100)

    const before = store.requestSeq
    store.openWithReference({ objectType: 'JOB_INSTANCE', objectId: '1', label: 'j' })
    expect(store.requestSeq).toBe(before)

    store.syncActiveSession('sess-resume-9')
    expect(store.activeSessionId).toBe('sess-resume-9')
    store.resetAll()
    expect(store.activeSessionId).toBe('')
    expect(store.quotaPercent).toBeNull()
  })

  it('诊断目标缺少主键时回退到对象列表，依赖等待回退到调度快照', () => {
    expect(resolveAiDiagnosisTargetRoute('JOB_INSTANCE', null, false)).toBe(
      '/monitor/job-instances',
    )
    expect(resolveAiDiagnosisTargetRoute('DEPENDENCY_WAIT', null, false)).toBe(
      '/scheduler/snapshot',
    )
  })
})
