// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import aiZh from '@/locales/aiAssistant.zh-CN'
import type { DiagnosisHarnessResponse } from '@/api/aiDiagnosisHarness'
import JobInstanceDiagnosisPanel from './JobInstanceDiagnosisPanel.vue'

const mockGetDiagnosisHarness = vi.fn()

vi.mock('@/api/aiDiagnosisHarness', () => ({
  getJobInstanceDiagnosisHarness: (...args: unknown[]) => mockGetDiagnosisHarness(...args),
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
  })

  it('以 rankingRequested=false 渲染无模型事实卡、区分缺失/未知/过期态且不按 0 显示，必看检查项固定前置', async () => {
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
      { scenario: 'JOB_FAILED', rankingRequested: false },
      expect.any(AbortSignal),
    )

    expect(wrapper.text()).toContain('无模型规则 · 只读')
    expect(wrapper.text()).toContain('snap-20261212-01')
    expect(wrapper.text()).toContain('2026-12-12 08:30:00')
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
    expect(checkItems).toHaveLength(3)
    expect(checkItems[0].attributes('data-mandatory')).toBe('true')
    expect(checkItems[0].text()).toContain('CHECK_FAILED_PARTITION_LOGS')
    expect(checkItems[0].text()).toContain('必看项')
    expect(checkItems[1].attributes('data-mandatory')).toBe('true')
    expect(checkItems[1].text()).toContain('CHECK_DEAD_LETTER_RECORDS')
    expect(checkItems[2].attributes('data-mandatory')).toBe('false')
    expect(checkItems[2].text()).toContain('CHECK_QUEUE_CONCURRENCY')
    expect(checkItems[2].text()).toContain('可选排查')

    // 仅存在只读刷新操作，不提供重跑/重放等写操作按钮
    const buttonTexts = wrapper.findAll('button').map((btn) => btn.text())
    expect(buttonTexts).toEqual(['刷新诊断'])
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
      { scenario: 'JOB_STUCK', rankingRequested: false },
      expect.any(AbortSignal),
    )

    reqOld.resolve(makePayload({ snapshotRef: 'snap-old-3001' }))
    await flushPromises()
    expect(wrapper.text()).not.toContain('snap-old-3001')

    reqNew.resolve(makePayload({ snapshotRef: 'snap-new-3002', scenario: 'JOB_STUCK' }))
    await flushPromises()
    expect(wrapper.text()).toContain('snap-new-3002')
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
})
