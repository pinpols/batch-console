// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import aiZh from '@/locales/aiAssistant.zh-CN'
import type { DiagnosisHarnessResponse } from '@/api/aiDiagnosisHarness'
import JobInstanceDiagnosisPanel from './JobInstanceDiagnosisPanel.vue'

const mockGetConfigReleaseDiagnosis = vi.fn()
const mockRankConfigReleaseDiagnosis = vi.fn()
const mockGetDailyHandoverDiagnosis = vi.fn()
const mockRankDailyHandoverDiagnosis = vi.fn()
const mockSubmitFeedback = vi.fn()

vi.mock('@/api/aiDiagnosisHarness', () => ({
  getJobInstanceDiagnosisHarness: vi.fn(),
  requestJobInstanceDiagnosisRanking: vi.fn(),
  getWorkflowRunDiagnosisHarness: vi.fn(),
  requestWorkflowRunDiagnosisRanking: vi.fn(),
  getDeadLetterDiagnosisHarness: vi.fn(),
  requestDeadLetterDiagnosisRanking: vi.fn(),
  getFileRecordDiagnosisHarness: vi.fn(),
  requestFileRecordDiagnosisRanking: vi.fn(),
  getConfigReleaseDiagnosisHarness: (...args: unknown[]) => mockGetConfigReleaseDiagnosis(...args),
  requestConfigReleaseDiagnosisRanking: (...args: unknown[]) =>
    mockRankConfigReleaseDiagnosis(...args),
  getDailyHandoverDiagnosisHarness: (...args: unknown[]) => mockGetDailyHandoverDiagnosis(...args),
  requestDailyHandoverDiagnosisRanking: (...args: unknown[]) =>
    mockRankDailyHandoverDiagnosis(...args),
  submitDiagnosisFeedback: (...args: unknown[]) => mockSubmitFeedback(...args),
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

function makeI18n() {
  return createI18n({
    legacy: false,
    locale: 'zh-CN',
    messages: { 'zh-CN': aiZh },
  })
}

function makePayload(overrides: Partial<DiagnosisHarnessResponse> = {}): DiagnosisHarnessResponse {
  return {
    available: true,
    schemaVersion: '1.0',
    scenario: 'CONFIG_RELEASE_DIFF',
    snapshotRef: 'snap-h08-01',
    collectedAt: '2026-12-16T09:00:00Z',
    validUntil: '2026-12-16T09:05:00Z',
    facts: [
      {
        id: 'E1',
        code: 'CONFIG_DRY_RUN_VALIDATION_PASSED',
        availability: 'KNOWN',
        value: 'false',
        source: 'config_release',
        observedAt: '2026-12-16T09:00:00Z',
        collectedAt: '2026-12-16T09:00:00Z',
        validUntil: '2026-12-16T09:05:00Z',
      },
    ],
    findings: [
      {
        id: 'F1',
        code: 'CONFIG_DRY_RUN_VALIDATION_FAILED',
        evidenceRefs: ['E1'],
        confirmed: true,
      },
    ],
    orderedChecks: [
      {
        id: 'C1',
        code: 'INSPECT_CONFIG_DRY_RUN_VALIDATION',
        requiredRefs: ['F1', 'E1'],
        mandatory: true,
      },
      {
        id: 'C2',
        code: 'REVIEW_CONFIG_PAYLOAD_DIFF',
        requiredRefs: ['E1'],
        mandatory: false,
      },
    ],
    matchedKnowledgeRefs: ['KB-11-CONFIG-DRY-RUN-FAILED'],
    modelInvoked: false,
    degraded: false,
    degradationReason: null,
    ...overrides,
  }
}

function mountPanel(props: Record<string, unknown>) {
  return mount(JobInstanceDiagnosisPanel, {
    props: props as never,
    global: {
      plugins: [createPinia(), makeI18n()],
      stubs: {
        ElAlert: {
          props: ['title', 'type'],
          template: '<div class="el-alert-stub" :data-type="type">{{ title }}<slot /></div>',
        },
        ElButton: {
          props: ['disabled', 'loading'],
          emits: ['click'],
          template:
            '<button type="button" :disabled="disabled || loading" @click="$emit(\'click\', $event)"><slot /></button>',
        },
        ElCard: {
          template: '<div class="el-card-stub"><slot name="header" /><slot /></div>',
        },
        ElSkeleton: { template: '<div class="el-skeleton-stub" />' },
        ElTag: { template: '<span class="el-tag-stub"><slot /></span>' },
      },
    },
  })
}

describe('JobInstanceDiagnosisPanel H08/H09/H10 集成', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('CONFIG_RELEASE 透传 compareReleaseId，且 versionKey 变化时使旧快照失效并重拉', async () => {
    mockGetConfigReleaseDiagnosis
      .mockResolvedValueOnce(makePayload({ snapshotRef: 'snap-h08-v1' }))
      .mockResolvedValueOnce(makePayload({ snapshotRef: 'snap-h08-v2' }))

    const wrapper = mountPanel({
      targetType: 'CONFIG_RELEASE',
      instanceId: '2001',
      tenantId: 'tenant-a',
      compareReleaseId: '2000',
      versionKey: 1,
    })
    await flushPromises()

    expect(mockGetConfigReleaseDiagnosis).toHaveBeenCalledTimes(1)
    expect(mockGetConfigReleaseDiagnosis).toHaveBeenCalledWith(
      '2001',
      { compareReleaseId: '2000', tenantId: 'tenant-a' },
      expect.any(AbortSignal),
    )
    expect(wrapper.text()).toContain('配置差异 / Dry-run')
    expect(wrapper.text()).toContain('配置 Dry-run 契约校验未通过')
    expect(wrapper.text()).toContain('逐项核对 Dry-run 校验报错与字段契约')
    expect(wrapper.text()).toContain('配置发布 Dry-run 预检失败核查指南')

    // 变更 versionKey 触发刷新
    await wrapper.setProps({ versionKey: 2 })
    await flushPromises()

    expect(mockGetConfigReleaseDiagnosis).toHaveBeenCalledTimes(2)
  })

  it('DAILY_REPORT 调用日报交接诊断并支持提交 H10 结构化反馈', async () => {
    mockGetDailyHandoverDiagnosis.mockResolvedValueOnce(
      makePayload({
        scenario: 'DAILY_HANDOVER',
        snapshotRef: 'snap-h09-20261216',
        facts: [
          {
            id: 'E1',
            code: 'DAILY_FAILED_JOBS',
            availability: 'KNOWN',
            value: '2',
            source: 'daily_progress',
            observedAt: '2026-12-16T09:00:00Z',
            collectedAt: '2026-12-16T09:00:00Z',
            validUntil: '2026-12-16T09:05:00Z',
          },
        ],
        findings: [
          {
            id: 'F1',
            code: 'DAILY_FAILED_JOBS_PRESENT',
            evidenceRefs: ['E1'],
            confirmed: true,
          },
        ],
        orderedChecks: [
          {
            id: 'C1',
            code: 'INSPECT_DAILY_FAILED_JOBS',
            requiredRefs: ['F1', 'E1'],
            mandatory: true,
          },
        ],
        matchedKnowledgeRefs: ['KB-12-DAILY-FAILED-AND-SLA'],
      }),
    )
    mockSubmitFeedback.mockResolvedValueOnce({
      recorded: true,
      snapshotRef: 'snap-h09-20261216',
      scenario: 'DAILY_HANDOVER',
      rating: 'HELPFUL',
      reasonCode: 'ACCURATE_ROOT_CAUSE',
      recordedAt: '2026-12-16T09:01:00Z',
    })

    const wrapper = mountPanel({
      targetType: 'DAILY_REPORT',
      instanceId: '2026-12-16',
      tenantId: 'tenant-a',
      bizDate: '2026-12-16',
    })
    await flushPromises()

    expect(mockGetDailyHandoverDiagnosis).toHaveBeenCalledWith(
      { bizDate: '2026-12-16', tenantId: 'tenant-a' },
      expect.any(AbortSignal),
    )
    expect(wrapper.text()).toContain('运行日报交接')
    expect(wrapper.text()).toContain('核查当日失败作业实例的失败分类与重跑前置条件')
    expect(wrapper.text()).toContain('日批失败作业与 SLA 风险核查指南')

    await wrapper.get('[data-testid="diag-feedback-helpful"]').trigger('click')
    await wrapper.get('[data-testid="diag-feedback-reason-ACCURATE_ROOT_CAUSE"]').trigger('click')
    await flushPromises()

    expect(mockSubmitFeedback).toHaveBeenCalledWith(
      {
        scenario: 'DAILY_HANDOVER',
        targetType: 'DAILY_REPORT',
        snapshotRef: 'snap-h09-20261216',
        rating: 'HELPFUL',
        reasonCode: 'ACCURATE_ROOT_CAUSE',
        modelInvoked: false,
        degraded: false,
      },
      'tenant-a',
    )
    expect(wrapper.find('[data-testid="diag-feedback-recorded"]').exists()).toBe(true)
  })
})
