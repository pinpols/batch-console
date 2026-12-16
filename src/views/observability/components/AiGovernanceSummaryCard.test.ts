// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { useTenantStore } from '@/stores/tenant'
import AiGovernanceSummaryCard from './AiGovernanceSummaryCard.vue'

const mockGetSummary = vi.fn()

vi.mock('@/api/aiDiagnosisHarness', () => ({
  getDiagnosisGovernanceSummary: (...args: unknown[]) => mockGetSummary(...args),
}))

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

describe('AiGovernanceSummaryCard', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useTenantStore().setTenantId('ta')
    mockGetSummary.mockReset()
  })

  it('按当前租户展示估算费用、反馈有效率与审计决策聚合，并明确估算口径声明', async () => {
    mockGetSummary.mockResolvedValueOnce({
      month: '2026-12',
      cost: {
        month: '2026-12',
        requestCount: 18,
        promptTokens: 12000,
        completionTokens: 3500,
        estimatedCostUsd: 0.42,
        reservedCostUsd: 0.05,
        monthlyBudgetUsd: 25,
        costBasis: 'ESTIMATED_LOCAL_RATE',
      },
      feedback: {
        totalFeedback: 10,
        helpfulCount: 8,
        notHelpfulCount: 2,
        helpfulRate: 0.8,
        modelInvokedCount: 3,
        degradedCount: 1,
        byScenario: [
          {
            scenario: 'JOB_FAILED',
            totalFeedback: 8,
            helpfulCount: 6,
            notHelpfulCount: 2,
            modelInvokedCount: 3,
            degradedCount: 1,
          },
        ],
        topReasons: [{ reasonCode: 'ACCURATE_ROOT_CAUSE', count: 6 }],
      },
      audit: {
        totalEvents: 18,
        approvedCount: 14,
        rejectedCount: 3,
        failedCount: 1,
        byDecision: [{ decision: 'APPROVED', count: 14 }],
      },
    })

    const wrapper = mount(AiGovernanceSummaryCard, {
      global: {
        stubs: {
          SectionCard: { template: '<section><slot name="header" /><slot /></section>' },
          ElDatePicker: true,
          ElButton: { template: '<button @click="$emit(\'click\')"><slot /></button>' },
        },
        directives: {
          loading: () => undefined,
        },
      },
    })
    await flushPromises()

    expect(mockGetSummary).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'ta' }),
      expect.any(AbortSignal),
    )
    expect(wrapper.text()).toContain('80%')
    expect(wrapper.text()).toContain('aiDiag.governance.costDisclaimer')
    wrapper.unmount()
  })

  it('治理聚合请求失败时局部降级提示，不抛错阻断下方审计列表', async () => {
    mockGetSummary.mockRejectedValueOnce(new Error('503'))

    const wrapper = mount(AiGovernanceSummaryCard, {
      global: {
        stubs: {
          SectionCard: { template: '<section><slot name="header" /><slot /></section>' },
          ElDatePicker: true,
          ElButton: true,
        },
        directives: {
          loading: () => undefined,
        },
      },
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="ai-gov-error"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
