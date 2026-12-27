// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import aiZh from '@/locales/aiAssistant.zh-CN'
import type { DiagnosisHarnessResponse } from '@/api/aiDiagnosisHarness'
import { fmtDatetime } from '@/utils/datetime'
import JobInstanceDiagnosisPanel from './JobInstanceDiagnosisPanel.vue'

const mockGetDiagnosisHarness = vi.fn()
const mockRankDiagnosisHarness = vi.fn()
const mockRouterPush = vi.fn()

vi.mock('@/api/aiDiagnosisHarness', () => ({
  getJobInstanceDiagnosisHarness: (...args: unknown[]) => mockGetDiagnosisHarness(...args),
  requestJobInstanceDiagnosisRanking: (...args: unknown[]) => mockRankDiagnosisHarness(...args),
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: (...args: unknown[]) => mockRouterPush(...args),
  }),
}))

function makeI18n() {
  return createI18n({
    legacy: false,
    locale: 'zh-CN',
    messages: { 'zh-CN': aiZh },
  })
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makePayload(overrides: Partial<DiagnosisHarnessResponse> = {}): DiagnosisHarnessResponse {
  return {
    available: true,
    schemaVersion: '1.0',
    scenario: 'JOB_FAILED',
    snapshotRef: 'snap-20261212-01',
    collectedAt: '2026-12-12T08:30:00Z',
    validUntil: '2026-12-12T08:35:00Z',
    facts: [
      {
        id: 'f-1',
        code: 'FAILED_PARTITION_COUNT',
        availability: 'KNOWN',
        value: '3',
        source: 'job_step_instance',
        observedAt: '2026-12-12T08:29:50Z',
        collectedAt: '2026-12-12T08:30:00Z',
        validUntil: '2026-12-12T08:35:00Z',
      },
      {
        id: 'f-2',
        code: 'SHARED_POOL_ONLINE_WORKERS',
        availability: 'MISSING',
        value: null,
        source: 'worker_registry',
        observedAt: null,
        collectedAt: '2026-12-12T08:30:00Z',
        validUntil: '2026-12-12T08:35:00Z',
      },
      {
        id: 'f-3',
        code: 'FALLBACK_POOL_STATE',
        availability: 'UNKNOWN',
        value: '0',
        source: 'worker_registry',
        observedAt: null,
        collectedAt: '2026-12-12T08:30:00Z',
        validUntil: '2026-12-12T08:35:00Z',
      },
      {
        id: 'f-4',
        code: 'QUEUE_BACKLOG_SNAPSHOT',
        availability: 'EXPIRED',
        value: '0',
        source: 'queue_metrics',
        observedAt: '2026-12-12T07:00:00Z',
        collectedAt: '2026-12-12T08:30:00Z',
        validUntil: '2026-12-12T07:05:00Z',
      },
    ],
    findings: [
      {
        id: 'find-1',
        code: 'PARTITION_EXECUTION_FAILED',
        evidenceRefs: ['job_instance:1001', 'step_log:err-502'],
        confirmed: true,
      },
    ],
    orderedChecks: [
      {
        id: 'chk-opt',
        code: 'CHECK_QUEUE_CONCURRENCY',
        requiredRefs: ['queue:default'],
        mandatory: false,
      },
      {
        id: 'chk-opt-2',
        code: 'CHECK_WORKER_GROUP_CAPACITY',
        requiredRefs: ['worker_group:default'],
        mandatory: false,
      },
      {
        id: 'chk-mand-1',
        code: 'CHECK_FAILED_PARTITION_LOGS',
        requiredRefs: ['job_instance:1001'],
        mandatory: true,
      },
      {
        id: 'chk-mand-2',
        code: 'CHECK_DEAD_LETTER_RECORDS',
        requiredRefs: ['dead_letter:1001'],
        mandatory: true,
      },
    ],
    matchedKnowledgeRefs: ['kb/job-failed-triage.md', 'kb/partition-retry.md'],
    degraded: false,
    degradationReason: null,
    modelInvoked: false,
    ...overrides,
  }
}

function mountPanel(props: {
  instanceId: number | string
  tenantId?: string
  instanceStatus?: string | null
  mobile?: boolean
}) {
  return mount(JobInstanceDiagnosisPanel, {
    props,
    global: {
      plugins: [makeI18n()],
      stubs: {
        SectionCard: {
          template:
            '<section class="section-card-stub"><header><slot name="header" /></header><div><slot /></div></section>',
        },
        ElButton: {
          props: ['loading', 'disabled'],
          emits: ['click'],
          template:
            '<button type="button" class="el-btn-stub" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
        },
        ElSkeleton: {
          template: '<div class="el-skeleton-stub" />',
        },
      },
    },
  })
}

describe('JobInstanceDiagnosisPanel', () => {
  beforeEach(() => {
    mockGetDiagnosisHarness.mockReset()
    mockRankDiagnosisHarness.mockReset()
    mockRouterPush.mockReset()
  })

  it('以只读 GET 渲染无模型事实卡、区分缺失/未知/过期态且不按 0 显示，必看检查项固定前置', async () => {
    mockGetDiagnosisHarness.mockResolvedValueOnce(makePayload())

    const wrapper = mountPanel({
      instanceId: 1001,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    await flushPromises()

    expect(mockGetDiagnosisHarness).toHaveBeenCalledTimes(1)
    expect(mockGetDiagnosisHarness).toHaveBeenCalledWith(
      '1001',
      { tenantId: 'tenant-a', scenario: 'JOB_FAILED' },
      expect.any(AbortSignal),
    )
    expect(mockRankDiagnosisHarness).not.toHaveBeenCalled()

    expect(wrapper.text()).toContain('规则诊断 · 只读')
    expect(wrapper.text()).toContain('snap-20261212-01')
    expect(wrapper.text()).toContain(fmtDatetime('2026-12-12T08:30:00Z'))
    expect(wrapper.text()).toContain('PARTITION_EXECUTION_FAILED')
    expect(wrapper.text()).toContain('kb/job-failed-triage.md')

    // 区分 KNOWN / MISSING / UNKNOWN / EXPIRED，缺失/未知/过期绝不展示为 0
    const knownCard = wrapper.find('[data-availability="KNOWN"]')
    const missingCard = wrapper.find('[data-availability="MISSING"]')
    const unknownCard = wrapper.find('[data-availability="UNKNOWN"]')
    const expiredCard = wrapper.find('[data-availability="EXPIRED"]')

    expect(knownCard.find('.diag-harness__fact-value').text()).toBe('3')
    expect(missingCard.find('.diag-harness__fact-value').text()).toContain('数据缺失')
    expect(missingCard.find('.diag-harness__fact-value').text()).not.toBe('0')
    expect(unknownCard.find('.diag-harness__fact-value').text()).toContain('状态未知')
    expect(unknownCard.find('.diag-harness__fact-value').text()).not.toBe('0')
    expect(expiredCard.find('.diag-harness__fact-value').text()).toContain('快照已过期')
    expect(expiredCard.find('.diag-harness__fact-value').text()).not.toBe('0')

    // 必看检查项固定排在可选检查项之前
    const checkItems = wrapper.findAll('[data-testid="diag-harness-checks"] li')
    expect(checkItems).toHaveLength(4)
    expect(checkItems[0].attributes('data-mandatory')).toBe('true')
    expect(checkItems[0].text()).toContain('CHECK_FAILED_PARTITION_LOGS')
    expect(checkItems[0].text()).toContain('必看项')
    expect(checkItems[1].attributes('data-mandatory')).toBe('true')
    expect(checkItems[1].text()).toContain('CHECK_DEAD_LETTER_RECORDS')
    expect(checkItems[2].attributes('data-mandatory')).toBe('false')
    expect(checkItems[2].text()).toContain('CHECK_QUEUE_CONCURRENCY')
    expect(checkItems[2].text()).toContain('可选排查')
    expect(checkItems[3].attributes('data-mandatory')).toBe('false')
    expect(checkItems[3].text()).toContain('CHECK_WORKER_GROUP_CAPACITY')

    // 默认展示服务端模板顺序，多候选时仅存在只读操作（刷新诊断 + AI 辅助排序）与结构化反馈按钮，不提供重跑/重放等写操作按钮
    expect(wrapper.get('[data-testid="diag-harness-ranking-source"]').text()).toBe('服务端模板顺序')
    const buttonLabels = wrapper
      .findAll('button')
      .map((btn) => btn.text() || btn.attributes('aria-label') || '')
    expect(buttonLabels).toEqual(['刷新诊断', 'AI 辅助排序', '有帮助', '待改进'])
  })

  it('仅 0 或 1 条检查项时不展示 AI 辅助排序按钮', async () => {
    mockGetDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        orderedChecks: [
          {
            id: 'chk-single',
            code: 'CHECK_FAILED_PARTITION_LOGS',
            requiredRefs: ['job_instance:1001'],
            mandatory: true,
          },
        ],
      }),
    )

    const wrapper = mountPanel({
      instanceId: 1002,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="diag-harness-rank-btn"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="diag-harness-ranking-source"]').text()).toBe('服务端模板顺序')
    expect(
      wrapper.findAll('button').map((btn) => btn.text() || btn.attributes('aria-label') || ''),
    ).toEqual(['刷新诊断', '有帮助', '待改进'])
  })

  it('多候选点击 AI 辅助排序调用 CSRF 保护的 POST 排序入口，成功后展示已校验徽标并更新顺序', async () => {
    mockGetDiagnosisHarness.mockResolvedValueOnce(makePayload())
    mockRankDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        modelInvoked: true,
        degraded: false,
        orderedChecks: [
          {
            id: 'chk-mand-2',
            code: 'CHECK_DEAD_LETTER_RECORDS',
            requiredRefs: ['dead_letter:1001'],
            mandatory: true,
          },
          {
            id: 'chk-mand-1',
            code: 'CHECK_FAILED_PARTITION_LOGS',
            requiredRefs: ['job_instance:1001'],
            mandatory: true,
          },
          {
            id: 'chk-opt',
            code: 'CHECK_QUEUE_CONCURRENCY',
            requiredRefs: ['queue:default'],
            mandatory: false,
          },
        ],
      }),
    )

    const wrapper = mountPanel({
      instanceId: 1003,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    await flushPromises()

    await wrapper.get('[data-testid="diag-harness-rank-btn"]').trigger('click')
    await flushPromises()

    expect(mockGetDiagnosisHarness).toHaveBeenCalledTimes(1)
    expect(mockRankDiagnosisHarness).toHaveBeenCalledTimes(1)
    expect(mockRankDiagnosisHarness).toHaveBeenLastCalledWith(
      '1003',
      { tenantId: 'tenant-a', scenario: 'JOB_FAILED' },
      expect.any(AbortSignal),
    )

    expect(wrapper.get('[data-testid="diag-harness-ranking-source"]').text()).toBe(
      'AI 辅助排序（已校验）',
    )
    expect(wrapper.find('[data-testid="diag-harness-ranking-notice"]').exists()).toBe(false)

    const checkItems = wrapper.findAll('[data-testid="diag-harness-checks"] li')
    expect(checkItems[0].text()).toContain('CHECK_DEAD_LETTER_RECORDS')
    expect(checkItems[1].text()).toContain('CHECK_FAILED_PARTITION_LOGS')
  })

  it('排序请求被取消或超时失败时保留完整事实卡与原模板检查项，仅显示局部降级提示', async () => {
    const rankPending = createDeferred<DiagnosisHarnessResponse>()
    let rankSignal: AbortSignal | undefined

    mockGetDiagnosisHarness.mockResolvedValueOnce(makePayload())
    mockRankDiagnosisHarness.mockImplementationOnce((_id, _opts, signal: AbortSignal) => {
      rankSignal = signal
      return rankPending.promise
    })

    const wrapper = mountPanel({
      instanceId: 1004,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    await flushPromises()

    // 触发排序，进入独立 loading 状态并显示“取消排序”按钮
    await wrapper.get('[data-testid="diag-harness-rank-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="diag-harness-rank-cancel-btn"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="diag-harness-facts"]').exists()).toBe(true)

    // 点击取消排序，中止请求并保留原事实卡与模板检查项
    await wrapper.get('[data-testid="diag-harness-rank-cancel-btn"]').trigger('click')
    expect(rankSignal?.aborted).toBe(true)
    expect(wrapper.get('[data-testid="diag-harness-ranking-notice"]').text()).toContain(
      '已取消 AI 辅助排序',
    )
    expect(wrapper.find('[data-testid="diag-harness-error"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('snap-20261212-01')
    expect(wrapper.text()).toContain('PARTITION_EXECUTION_FAILED')
    expect(wrapper.findAll('[data-testid="diag-harness-checks"] li')).toHaveLength(4)

    // 迟到的排序响应必须被丢弃
    rankPending.resolve(makePayload({ modelInvoked: true, snapshotRef: 'snap-late-rank' }))
    await flushPromises()
    expect(wrapper.text()).not.toContain('snap-late-rank')
    expect(wrapper.get('[data-testid="diag-harness-ranking-source"]').text()).toBe('服务端模板顺序')

    // 再次排序遇到超时错误时仅局部降级，不清空整卡
    const timeoutErr = Object.assign(new Error('timeout of 10000ms exceeded'), {
      code: 'ECONNABORTED',
    })
    mockRankDiagnosisHarness.mockRejectedValueOnce(timeoutErr)
    await wrapper.get('[data-testid="diag-harness-rank-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="diag-harness-ranking-notice"]').text()).toContain(
      'AI 辅助排序超时',
    )
    expect(wrapper.find('[data-testid="diag-harness-error"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('snap-20261212-01')
    expect(wrapper.findAll('[data-testid="diag-harness-checks"] li')).toHaveLength(4)
  })

  it('后端排序返回 degraded=true 时映射原因码为友好提示并保持服务端模板顺序', async () => {
    mockGetDiagnosisHarness.mockResolvedValueOnce(makePayload())
    mockRankDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        modelInvoked: false,
        degraded: true,
        degradationReason: 'MODEL_RANKING_DISABLED',
      }),
    )
    mockRankDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        modelInvoked: false,
        degraded: true,
        degradationReason: 'RANKING_CIRCUIT_OPEN',
      }),
    )

    const wrapper = mountPanel({
      instanceId: 1005,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    await flushPromises()

    await wrapper.get('[data-testid="diag-harness-rank-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="diag-harness-ranking-source"]').text()).toBe('服务端模板顺序')
    expect(wrapper.get('[data-testid="diag-harness-ranking-notice"]').text()).toContain(
      '服务端未启用 AI 辅助排序',
    )
    expect(wrapper.find('[data-testid="diag-harness-degraded"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('snap-20261212-01')

    await wrapper.get('[data-testid="diag-harness-rank-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="diag-harness-ranking-notice"]').text()).toContain(
      'AI 排序熔断保护已触发',
    )
    expect(wrapper.get('[data-testid="diag-harness-ranking-source"]').text()).toBe('服务端模板顺序')
  })

  it('排序过程中切换租户或实例时中止排序请求、清除降级提示并丢弃迟到响应', async () => {
    const rankDeferred = createDeferred<DiagnosisHarnessResponse>()
    const tenantBDeferred = createDeferred<DiagnosisHarnessResponse>()
    const instanceDeferred = createDeferred<DiagnosisHarnessResponse>()
    const rankSignals: AbortSignal[] = []

    mockGetDiagnosisHarness.mockResolvedValueOnce(makePayload({ snapshotRef: 'snap-a-init' }))
    mockRankDiagnosisHarness.mockImplementationOnce((_id, _opts, signal: AbortSignal) => {
      rankSignals.push(signal)
      return rankDeferred.promise
    })
    mockGetDiagnosisHarness.mockImplementationOnce(() => tenantBDeferred.promise)
    mockGetDiagnosisHarness.mockImplementationOnce(() => instanceDeferred.promise)

    const wrapper = mountPanel({
      instanceId: 1006,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    await flushPromises()

    await wrapper.get('[data-testid="diag-harness-rank-btn"]').trigger('click')
    expect(rankSignals).toHaveLength(1)
    expect(rankSignals[0].aborted).toBe(false)

    // 切换租户：必须中止在途排序请求
    await wrapper.setProps({ tenantId: 'tenant-b' })
    expect(rankSignals[0].aborted).toBe(true)

    // 迟到的旧租户排序响应必须被丢弃
    rankDeferred.resolve(makePayload({ modelInvoked: true, snapshotRef: 'snap-a-ranked-late' }))
    await flushPromises()
    expect(wrapper.text()).not.toContain('snap-a-ranked-late')

    tenantBDeferred.resolve(makePayload({ snapshotRef: 'snap-b-fresh' }))
    await flushPromises()
    expect(wrapper.text()).toContain('snap-b-fresh')
    expect(wrapper.find('[data-testid="diag-harness-ranking-notice"]').exists()).toBe(false)

    // 切换实例后同样正常切到新实例无模型快照
    await wrapper.setProps({ instanceId: 1007 })
    instanceDeferred.resolve(makePayload({ snapshotRef: 'snap-1007-fresh' }))
    await flushPromises()
    expect(wrapper.text()).toContain('snap-1007-fresh')
    expect(mockGetDiagnosisHarness).toHaveBeenLastCalledWith(
      '1007',
      { tenantId: 'tenant-b', scenario: 'JOB_FAILED' },
      expect.any(AbortSignal),
    )
  })

  it('切租户时立即清空旧视图、中止旧请求并丢弃迟到响应（防 A 切 B 回填）', async () => {
    const reqA = createDeferred<DiagnosisHarnessResponse>()
    const reqB = createDeferred<DiagnosisHarnessResponse>()
    const signals: AbortSignal[] = []

    mockGetDiagnosisHarness.mockImplementation((_id, _opts, signal: AbortSignal) => {
      signals.push(signal)
      return signals.length === 1 ? reqA.promise : reqB.promise
    })

    const wrapper = mountPanel({
      instanceId: 2001,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    expect(signals).toHaveLength(1)
    expect(signals[0].aborted).toBe(false)

    // 先切换到 tenant-b，旧请求必须立刻被 abort，且视图清空
    await wrapper.setProps({ tenantId: 'tenant-b' })
    expect(signals[0].aborted).toBe(true)
    expect(signals).toHaveLength(2)
    expect(signals[1].aborted).toBe(false)
    expect(wrapper.find('[data-testid="diag-harness-body"]').exists()).toBe(false)

    // 旧请求 A 迟到返回，必须被完全忽略
    reqA.resolve(makePayload({ snapshotRef: 'snap-tenant-a-stale' }))
    await flushPromises()
    expect(wrapper.text()).not.toContain('snap-tenant-a-stale')

    // 新请求 B 正常返回后展示 B 的快照
    reqB.resolve(makePayload({ snapshotRef: 'snap-tenant-b-fresh' }))
    await flushPromises()
    expect(wrapper.text()).toContain('snap-tenant-b-fresh')
    expect(wrapper.text()).not.toContain('snap-tenant-a-stale')
  })

  it('切实例时立即清空旧实例结果并丢弃旧实例迟到响应', async () => {
    const reqOld = createDeferred<DiagnosisHarnessResponse>()
    const reqNew = createDeferred<DiagnosisHarnessResponse>()
    const signals: AbortSignal[] = []

    mockGetDiagnosisHarness.mockImplementation((_id, _opts, signal: AbortSignal) => {
      signals.push(signal)
      return signals.length === 1 ? reqOld.promise : reqNew.promise
    })

    const wrapper = mountPanel({
      instanceId: 3001,
      tenantId: 'tenant-a',
      instanceStatus: 'RUNNING',
    })

    await wrapper.setProps({ instanceId: 3002 })
    expect(signals[0].aborted).toBe(true)
    expect(mockGetDiagnosisHarness).toHaveBeenLastCalledWith(
      '3002',
      { tenantId: 'tenant-a', scenario: 'JOB_STUCK' },
      expect.any(AbortSignal),
    )

    reqOld.resolve(makePayload({ snapshotRef: 'snap-old-3001' }))
    await flushPromises()
    expect(wrapper.text()).not.toContain('snap-old-3001')

    reqNew.resolve(makePayload({ snapshotRef: 'snap-new-3002', scenario: 'JOB_STUCK' }))
    await flushPromises()
    expect(wrapper.text()).toContain('snap-new-3002')
  })

  it('同一实例状态从 RUNNING 变为 FAILED 时中止旧请求、清空旧诊断并重新拉取 JOB_FAILED', async () => {
    const reqRunning = createDeferred<DiagnosisHarnessResponse>()
    const reqFailed = createDeferred<DiagnosisHarnessResponse>()
    const reqDryRun = createDeferred<DiagnosisHarnessResponse>()
    const signals: AbortSignal[] = []

    mockGetDiagnosisHarness.mockImplementation((_id, _opts, signal: AbortSignal) => {
      signals.push(signal)
      if (signals.length === 1) return reqRunning.promise
      if (signals.length === 2) return reqFailed.promise
      return reqDryRun.promise
    })

    const wrapper = mountPanel({
      instanceId: 3099,
      tenantId: 'tenant-a',
      instanceStatus: 'RUNNING',
    })
    expect(mockGetDiagnosisHarness).toHaveBeenLastCalledWith(
      '3099',
      { tenantId: 'tenant-a', scenario: 'JOB_STUCK' },
      expect.any(AbortSignal),
    )

    // 同一实例状态推进为 FAILED，必须立即中止旧 RUNNING 请求并重新拉取 JOB_FAILED
    await wrapper.setProps({ instanceStatus: 'FAILED' })
    expect(signals[0].aborted).toBe(true)
    expect(mockGetDiagnosisHarness).toHaveBeenLastCalledWith(
      '3099',
      { tenantId: 'tenant-a', scenario: 'JOB_FAILED' },
      expect.any(AbortSignal),
    )

    // 旧 RUNNING 响应迟到必须被丢弃
    reqRunning.resolve(makePayload({ snapshotRef: 'snap-running-stale', scenario: 'JOB_STUCK' }))
    await flushPromises()
    expect(wrapper.text()).not.toContain('snap-running-stale')

    // 新 FAILED 响应正常展示
    reqFailed.resolve(makePayload({ snapshotRef: 'snap-failed-fresh', scenario: 'JOB_FAILED' }))
    await flushPromises()
    expect(wrapper.text()).toContain('snap-failed-fresh')

    // FAILED_DRY_RUN 同样映射到 JOB_FAILED 场景
    await wrapper.setProps({ instanceStatus: 'FAILED_DRY_RUN' })
    expect(mockGetDiagnosisHarness).toHaveBeenLastCalledWith(
      '3099',
      { tenantId: 'tenant-a', scenario: 'JOB_FAILED' },
      expect.any(AbortSignal),
    )
    reqDryRun.resolve(makePayload({ snapshotRef: 'snap-dry-run-fresh', scenario: 'JOB_FAILED' }))
    await flushPromises()
    expect(wrapper.text()).toContain('snap-dry-run-fresh')
  })

  it('支持手动取消在途请求与超时局部降级提示', async () => {
    const pending = createDeferred<DiagnosisHarnessResponse>()
    let capturedSignal: AbortSignal | undefined
    mockGetDiagnosisHarness.mockImplementationOnce((_id, _opts, signal: AbortSignal) => {
      capturedSignal = signal
      return pending.promise
    })

    const wrapper = mountPanel({
      instanceId: 4001,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })

    // 点击取消按钮立即中止请求并显示局部取消提示
    await wrapper.get('[data-testid="diag-harness-cancel-btn"]').trigger('click')
    expect(capturedSignal?.aborted).toBe(true)
    expect(wrapper.get('[data-testid="diag-harness-error"]').text()).toContain('已取消本次诊断加载')

    // 迟到的旧响应不会覆盖取消状态
    pending.resolve(makePayload({ snapshotRef: 'snap-late-after-cancel' }))
    await flushPromises()
    expect(wrapper.text()).not.toContain('snap-late-after-cancel')

    // 手动刷新遇到超时错误时展示超时局部降级提示
    const timeoutErr = Object.assign(new Error('timeout of 30000ms exceeded'), {
      code: 'ECONNABORTED',
    })
    mockGetDiagnosisHarness.mockRejectedValueOnce(timeoutErr)
    await wrapper.get('[data-testid="diag-harness-refresh-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="diag-harness-error"]').text()).toContain('诊断请求超时')
  })

  it('纯文本安全渲染外部字段，不解释任何原始 HTML', async () => {
    const xssText = '<img src=x onerror=alert(1)>'
    mockGetDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        degraded: true,
        degradationReason: xssText,
        facts: [
          {
            id: 'f-xss',
            code: xssText,
            availability: 'KNOWN',
            value: xssText,
            source: xssText,
            observedAt: null,
            collectedAt: null,
            validUntil: null,
          },
        ],
      }),
    )

    const wrapper = mountPanel({
      instanceId: 5001,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    await flushPromises()

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toContain(xssText)
  })

  it('严格校验检查项 targetRoute 白名单：非法路由不渲染跳转按钮且二次保护绝不调用 router.push，合法内部路由正常跳转', async () => {
    const checksWithRoutes = [
      {
        id: 'chk-safe-job',
        code: 'CHECK_JOB_PARTITIONS',
        requiredRefs: ['job_instance:1001'],
        mandatory: true,
        targetRoute: '/monitor/job-instances/1001?tab=partitions',
      },
      {
        id: 'chk-safe-dlq',
        code: 'CHECK_DEAD_LETTERS',
        requiredRefs: ['dead_letter:9'],
        mandatory: false,
        targetRoute: '/observability/queries?tab=deadLetters&deadLetterId=9',
      },
      {
        id: 'chk-js',
        code: 'CHECK_EVIL_JS',
        requiredRefs: [],
        mandatory: false,
        targetRoute: 'javascript:alert(1)',
      },
      {
        id: 'chk-https',
        code: 'CHECK_EVIL_HTTPS',
        requiredRefs: [],
        mandatory: false,
        targetRoute: 'https://evil.example/phish',
      },
      {
        id: 'chk-proto-rel',
        code: 'CHECK_EVIL_PROTO_REL',
        requiredRefs: [],
        mandatory: false,
        targetRoute: '//evil.example',
      },
      {
        id: 'chk-unknown',
        code: 'CHECK_EVIL_UNKNOWN',
        requiredRefs: [],
        mandatory: false,
        targetRoute: '/unknown/evil',
      },
      {
        id: 'chk-traversal',
        code: 'CHECK_EVIL_TRAVERSAL',
        requiredRefs: [],
        mandatory: false,
        targetRoute: '../admin',
      },
      {
        id: 'chk-nested-traversal',
        code: 'CHECK_EVIL_NESTED_TRAVERSAL',
        requiredRefs: [],
        mandatory: false,
        targetRoute: '/monitor/job-instances/../admin',
      },
      {
        id: 'chk-space',
        code: 'CHECK_EVIL_SPACE',
        requiredRefs: [],
        mandatory: false,
        targetRoute: '/ops/summary?a=1 b=2',
      },
      {
        id: 'chk-wizard',
        code: 'CHECK_DISALLOWED_WIZARD',
        requiredRefs: [],
        mandatory: false,
        targetRoute: '/jobs/definitions/new',
      },
    ]

    mockGetDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        orderedChecks: checksWithRoutes as DiagnosisHarnessResponse['orderedChecks'],
      }),
    )

    const wrapper = mountPanel({
      instanceId: 6001,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    await flushPromises()

    // 所有非法路由均不渲染跳转按钮
    const forbiddenIds = [
      'chk-js',
      'chk-https',
      'chk-proto-rel',
      'chk-unknown',
      'chk-traversal',
      'chk-nested-traversal',
      'chk-space',
      'chk-wizard',
    ]
    for (const id of forbiddenIds) {
      expect(wrapper.find(`[data-testid="diag-harness-check-link-${id}"]`).exists()).toBe(false)
    }

    // 直接调用点击保护函数也必须拦截非法路由，绝不触发 router.push
    const vm = wrapper.vm as unknown as {
      navigateToCheckRoute: (route?: string | null) => void
    }
    vm.navigateToCheckRoute('javascript:alert(1)')
    vm.navigateToCheckRoute('https://evil.example/phish')
    vm.navigateToCheckRoute('//evil.example')
    vm.navigateToCheckRoute('/unknown/evil')
    vm.navigateToCheckRoute('../admin')
    vm.navigateToCheckRoute('data:text/html,<script>alert(1)</script>')
    expect(mockRouterPush).not.toHaveBeenCalled()

    // 合法内部只读路由渲染按钮并正常调用 router.push
    await wrapper.get('[data-testid="diag-harness-check-link-chk-safe-job"]').trigger('click')
    expect(mockRouterPush).toHaveBeenCalledTimes(1)
    expect(mockRouterPush).toHaveBeenLastCalledWith('/monitor/job-instances/1001?tab=partitions')

    await wrapper.get('[data-testid="diag-harness-check-link-chk-safe-dlq"]').trigger('click')
    expect(mockRouterPush).toHaveBeenCalledTimes(2)
    expect(mockRouterPush).toHaveBeenLastCalledWith(
      '/observability/queries?tab=deadLetters&deadLetterId=9',
    )
  })

  it('未知或伪造 degradedReason 及原始异常正文不泄露到 DOM，统一回退受控兜底文案', async () => {
    mockGetDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        degraded: true,
        degradationReason: 'RAW_SQL_LEAK_SECRET: SELECT * FROM api_keys',
      }),
    )
    mockRankDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        degraded: true,
        degradationReason: 'RAW_SQL_LEAK_SECRET_RANKING_STACK',
        modelInvoked: false,
      }),
    )
    mockGetDiagnosisHarness.mockRejectedValueOnce(
      new Error('RAW_SQL_LEAK_SECRET_NET_ERR at internal.pool'),
    )

    const wrapper = mountPanel({
      instanceId: 6002,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    await flushPromises()

    // 顶部降级提示回退受控通用文案，不渲染原始 reason
    const topNotice = wrapper.get('[data-testid="diag-harness-degraded"]').text()
    expect(topNotice).toContain('部分诊断事实暂不可用')
    expect(wrapper.text()).not.toContain('RAW_SQL_LEAK_SECRET')

    // 排序返回未知降级原因码时同样回退受控兜底文案
    await wrapper.get('[data-testid="diag-harness-rank-btn"]').trigger('click')
    await flushPromises()
    const rankNotice = wrapper.get('[data-testid="diag-harness-ranking-notice"]').text()
    expect(rankNotice).toContain('AI 辅助排序已局部降级，当前保持服务端模板顺序')
    expect(wrapper.text()).not.toContain('RAW_SQL_LEAK_SECRET_RANKING_STACK')

    // 网络错误也不把原始 Error.message 渲染到 DOM
    await wrapper.get('[data-testid="diag-harness-refresh-btn"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="diag-harness-error"]').text()).toContain('诊断服务暂不可用')
    expect(wrapper.text()).not.toContain('RAW_SQL_LEAK_SECRET_NET_ERR')
  })

  it('切换到 available=false 时完整清空旧实例事实卡、检查项与排序状态，页面零残留', async () => {
    mockGetDiagnosisHarness.mockResolvedValueOnce(
      makePayload({ snapshotRef: 'snap-before-revoke' }),
    )
    // 先触发一次排序降级，确保排序降级提示存在
    mockRankDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        snapshotRef: 'snap-before-revoke',
        degraded: true,
        degradationReason: 'RANKING_CIRCUIT_OPEN',
        modelInvoked: false,
      }),
    )
    // 随后刷新返回 available=false（撤权/不可用）
    mockGetDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        available: false,
        snapshotRef: 'snap-should-not-leak',
        degraded: true,
        degradationReason: 'RAW_SECRET_UNAVAILABLE',
      }),
    )

    const wrapper = mountPanel({
      instanceId: 6003,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    await flushPromises()
    expect(wrapper.text()).toContain('snap-before-revoke')

    await wrapper.get('[data-testid="diag-harness-rank-btn"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="diag-harness-ranking-notice"]').exists()).toBe(true)

    // 刷新收到 available=false 后，仅显示统一不可用提示，所有旧态零残留
    await wrapper.get('[data-testid="diag-harness-refresh-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="diag-harness-unavailable"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="diag-harness-body"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="diag-harness-facts"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="diag-harness-findings"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="diag-harness-checks"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="diag-harness-ranking-notice"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="diag-harness-degraded"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('snap-before-revoke')
    expect(wrapper.text()).not.toContain('snap-should-not-leak')
    expect(wrapper.text()).not.toContain('PARTITION_EXECUTION_FAILED')
    expect(wrapper.text()).not.toContain('CHECK_FAILED_PARTITION_LOGS')
    expect(wrapper.text()).not.toContain('RAW_SECRET_UNAVAILABLE')

    // 若在已有视图上点击排序时服务端返回 available=false，同样清空全部旧态
    mockGetDiagnosisHarness.mockResolvedValueOnce(makePayload({ snapshotRef: 'snap-restored' }))
    mockRankDiagnosisHarness.mockResolvedValueOnce(
      makePayload({ available: false, snapshotRef: 'snap-rank-revoked' }),
    )
    await wrapper.get('[data-testid="diag-harness-refresh-btn"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('snap-restored')

    await wrapper.get('[data-testid="diag-harness-rank-btn"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="diag-harness-unavailable"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="diag-harness-body"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('snap-restored')
    expect(wrapper.text()).not.toContain('snap-rank-revoked')
  })

  it('手动连续刷新、排序与切租户并发竞态下，所有迟到响应全部丢弃', async () => {
    const rankDeferred = createDeferred<DiagnosisHarnessResponse>()
    const refresh1Deferred = createDeferred<DiagnosisHarnessResponse>()
    const refresh2Deferred = createDeferred<DiagnosisHarnessResponse>()
    const tenantBDeferred = createDeferred<DiagnosisHarnessResponse>()
    const signals: AbortSignal[] = []

    mockGetDiagnosisHarness
      .mockResolvedValueOnce(makePayload({ snapshotRef: 'snap-init-a' }))
      .mockImplementationOnce((_id, _opts, signal: AbortSignal) => {
        signals.push(signal)
        return refresh1Deferred.promise
      })
      .mockImplementationOnce((_id, _opts, signal: AbortSignal) => {
        signals.push(signal)
        return refresh2Deferred.promise
      })
      .mockImplementationOnce((_id, _opts, signal: AbortSignal) => {
        signals.push(signal)
        return tenantBDeferred.promise
      })
    mockRankDiagnosisHarness.mockImplementationOnce((_id, _opts, signal: AbortSignal) => {
      signals.push(signal)
      return rankDeferred.promise
    })

    const wrapper = mountPanel({
      instanceId: 6004,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    await flushPromises()
    expect(wrapper.text()).toContain('snap-init-a')

    // 1. 发起排序
    await wrapper.get('[data-testid="diag-harness-rank-btn"]').trigger('click')
    // 2. 排序未完成时连续点击刷新 2 次
    await wrapper.get('[data-testid="diag-harness-refresh-btn"]').trigger('click')
    await wrapper.get('[data-testid="diag-harness-refresh-btn"]').trigger('click')
    // 3. 在途刷新期间切换租户到 tenant-b
    await wrapper.setProps({ tenantId: 'tenant-b' })

    expect(signals).toHaveLength(4)
    expect(signals[0].aborted).toBe(true)
    expect(signals[1].aborted).toBe(true)
    expect(signals[2].aborted).toBe(true)
    expect(signals[3].aborted).toBe(false)

    // 迟到的旧排序与两次旧刷新乱序返回，必须全部被丢弃
    refresh2Deferred.resolve(makePayload({ snapshotRef: 'snap-stale-refresh-2' }))
    rankDeferred.resolve(makePayload({ snapshotRef: 'snap-stale-rank', modelInvoked: true }))
    refresh1Deferred.resolve(makePayload({ snapshotRef: 'snap-stale-refresh-1' }))
    await flushPromises()

    expect(wrapper.text()).not.toContain('snap-stale-rank')
    expect(wrapper.text()).not.toContain('snap-stale-refresh-1')
    expect(wrapper.text()).not.toContain('snap-stale-refresh-2')

    // 仅新租户响应生效
    tenantBDeferred.resolve(makePayload({ snapshotRef: 'snap-tenant-b-winner' }))
    await flushPromises()
    expect(wrapper.text()).toContain('snap-tenant-b-winner')
    expect(wrapper.text()).not.toContain('snap-stale-rank')
    expect(wrapper.text()).not.toContain('snap-stale-refresh-1')
    expect(wrapper.text()).not.toContain('snap-stale-refresh-2')
  })

  it('准确映射后端 NOT_COLLECTED / TIMED_OUT / STALE / CONFLICT 状态并展示可读中文标签与引用解析', async () => {
    mockGetDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        facts: [
          {
            id: 'E3',
            code: 'FAILURE_CLASS',
            availability: 'KNOWN',
            value: 'UNKNOWN',
            source: 'job_instance',
            observedAt: '2026-12-13T15:00:00Z',
            collectedAt: '2026-12-13T15:00:00Z',
            validUntil: '2026-12-13T15:01:00Z',
          },
          {
            id: 'E10',
            code: 'EXPIRED_LEASE_COUNT',
            availability: 'NOT_COLLECTED',
            value: null,
            source: 'cluster_diagnostic',
            observedAt: '2026-12-13T15:00:00Z',
            collectedAt: '2026-12-13T15:00:00Z',
            validUntil: '2026-12-13T15:01:00Z',
          },
          {
            id: 'E11',
            code: 'OUTBOX_PENDING_COUNT',
            availability: 'TIMED_OUT',
            value: null,
            source: 'cluster_diagnostic',
            observedAt: '2026-12-13T15:00:00Z',
            collectedAt: '2026-12-13T15:00:00Z',
            validUntil: '2026-12-13T15:01:00Z',
          },
          {
            id: 'E12',
            code: 'OUTBOX_FAILED_COUNT',
            availability: 'CONFLICT',
            value: null,
            source: 'cluster_diagnostic',
            observedAt: '2026-12-13T15:00:00Z',
            collectedAt: '2026-12-13T15:00:00Z',
            validUntil: '2026-12-13T15:01:00Z',
          },
        ],
        findings: [
          {
            id: 'F1',
            code: 'FAILURE_CLASS_EXPLICIT_UNKNOWN',
            evidenceRefs: ['E3'],
            confirmed: true,
          },
        ],
        orderedChecks: [
          {
            id: 'C1',
            code: 'INSPECT_EXECUTION_LOGS',
            requiredRefs: ['F1', 'E3'],
            mandatory: true,
          },
        ],
        matchedKnowledgeRefs: ['KB-06-UNKNOWN'],
      }),
    )

    const wrapper = mountPanel({
      instanceId: 7001,
      tenantId: 'dev-console-demo',
      instanceStatus: 'FAILED',
    })
    await flushPromises()

    const notCollectedCard = wrapper.get('[data-availability="NOT_COLLECTED"]')
    expect(notCollectedCard.text()).toContain('未采集')
    expect(notCollectedCard.text()).not.toContain('已过期')
    expect(notCollectedCard.find('.diag-harness__fact-value').text()).toContain('当前场景未采集')

    const timedOutCard = wrapper.get('[data-availability="TIMED_OUT"]')
    expect(timedOutCard.text()).toContain('采集超时')
    expect(timedOutCard.find('.diag-harness__fact-value').text()).toContain('采集超时')

    const conflictCard = wrapper.get('[data-availability="CONFLICT"]')
    expect(conflictCard.text()).toContain('状态冲突')

    // 规则发现、检查项、知识引用及 E3/F1 芯片均展示可读中文标题
    expect(wrapper.get('[data-testid="diag-harness-findings"]').text()).toContain(
      '失败分类标记为未知，需结合日志定位',
    )
    expect(wrapper.get('[data-testid="diag-harness-findings"]').text()).toContain(
      '失败分类 UNKNOWN',
    )
    expect(wrapper.get('[data-testid="diag-harness-checks"]').text()).toContain(
      '排查执行日志与错误堆栈',
    )
    expect(wrapper.get('[data-testid="diag-harness-checks"]').text()).toContain(
      '失败分类标记为未知，需结合日志定位',
    )
    expect(wrapper.get('[data-testid="diag-harness-knowledge"]').text()).toContain(
      '未知失败分类排查指南',
    )
  })

  it('仅有 1 必看 + 1 可选检查项时不渲染无效的 AI 辅助排序按钮', async () => {
    mockGetDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        orderedChecks: [
          {
            id: 'chk-mand-only',
            code: 'INSPECT_EXECUTION_LOGS',
            requiredRefs: ['E1'],
            mandatory: true,
          },
          {
            id: 'chk-opt-only',
            code: 'CHECK_QUEUE_CONCURRENCY',
            requiredRefs: ['E2'],
            mandatory: false,
          },
        ],
      }),
    )

    const wrapper = mountPanel({
      instanceId: 7101,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="diag-harness-rank-btn"]').exists()).toBe(false)
    expect(mockRankDiagnosisHarness).not.toHaveBeenCalled()
  })

  it('将后端新增的 5 个降级/门控/冲突原因码映射为可读中文提示', async () => {
    const cases: Array<[string, string]> = [
      ['AI_ASSISTANT_DISABLED', 'AI 助手服务未启用'],
      ['AI_ASSISTANT_ACCESS_NOT_GRANTED', '未开通 AI 助手权限'],
      ['AI_MONTHLY_BUDGET_EXCEEDED', '本月 AI 预算已用尽'],
      ['AI_BUDGET_UNAVAILABLE', 'AI 预算服务暂不可用'],
      ['ATTEMPT_CONFLICT_REFRESH_REQUIRED', '刷新诊断快照后重试'],
    ]

    for (const [reasonCode, expectedSnippet] of cases) {
      mockGetDiagnosisHarness.mockResolvedValueOnce(makePayload())
      mockRankDiagnosisHarness.mockResolvedValueOnce(
        makePayload({
          degraded: true,
          degradationReason: reasonCode,
          modelInvoked: false,
        }),
      )

      const wrapper = mountPanel({
        instanceId: 7102,
        tenantId: 'tenant-a',
        instanceStatus: 'FAILED',
      })
      await flushPromises()
      await wrapper.get('[data-testid="diag-harness-rank-btn"]').trigger('click')
      await flushPromises()

      expect(wrapper.get('[data-testid="diag-harness-ranking-notice"]').text()).toContain(
        expectedSnippet,
      )
      wrapper.unmount()
    }
  })

  it('移动端嵌入模式下将桌面路由安全映射为 /m/*，无对应移动页的桌面路由隐藏跳转按钮', async () => {
    const checksWithRoutes = [
      {
        id: 'chk-job-route',
        code: 'INSPECT_LATEST_ATTEMPT',
        requiredRefs: [],
        mandatory: true,
        targetRoute: '/monitor/job-instances/2048?tab=steps',
      },
      {
        id: 'chk-wf-route',
        code: 'INSPECT_WORKFLOW_FAILED_NODES',
        requiredRefs: [],
        mandatory: false,
        targetRoute: '/monitor/workflow-runs/99',
      },
      {
        id: 'chk-desktop-only',
        code: 'VERIFY_JOB_AND_CHANNEL_CONFIG',
        requiredRefs: [],
        mandatory: false,
        targetRoute: '/observability/trace?traceId=tr-1',
      },
    ]
    mockGetDiagnosisHarness.mockResolvedValueOnce(
      makePayload({
        orderedChecks: checksWithRoutes as DiagnosisHarnessResponse['orderedChecks'],
      }),
    )

    const wrapper = mountPanel({
      instanceId: 7103,
      tenantId: 'tenant-a',
      instanceStatus: 'FAILED',
      mobile: true,
    })
    await flushPromises()

    await wrapper.get('[data-testid="diag-harness-check-link-chk-job-route"]').trigger('click')
    expect(mockRouterPush).toHaveBeenLastCalledWith('/m/jobs/2048?tab=steps')

    await wrapper.get('[data-testid="diag-harness-check-link-chk-wf-route"]').trigger('click')
    expect(mockRouterPush).toHaveBeenLastCalledWith('/m/workflow/run/99')

    expect(wrapper.find('[data-testid="diag-harness-check-link-chk-desktop-only"]').exists()).toBe(
      false,
    )
    wrapper.unmount()
  })
})
