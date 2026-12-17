// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useAppStore } from '@/stores/app'
import DiagnosisFeedbackBar from './DiagnosisFeedbackBar.vue'

const mockSubmitFeedback = vi.fn()

vi.mock('@/api/aiDiagnosisHarness', () => ({
  submitDiagnosisFeedback: (...args: unknown[]) => mockSubmitFeedback(...args),
}))

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

describe('DiagnosisFeedbackBar', () => {
  beforeEach(() => {
    mockSubmitFeedback.mockReset()
  })

  it('仅通过受控评级与有限原因码提交反馈，无自由文本输入框', async () => {
    mockSubmitFeedback.mockResolvedValueOnce({
      recorded: true,
      snapshotRef: 'S-abcdef012345',
      rating: 'HELPFUL',
      reasonCode: 'ACCURATE_ROOT_CAUSE',
      recordedAt: '2026-12-16T12:00:00Z',
    })

    const wrapper = mount(DiagnosisFeedbackBar, {
      props: {
        scenario: 'JOB_FAILED',
        targetType: 'JOB_INSTANCE',
        snapshotRef: 'S-abcdef012345',
        tenantId: 'ta',
        modelInvoked: false,
        degraded: false,
      },
    })

    expect(wrapper.find('textarea').exists()).toBe(false)
    expect(wrapper.find('input').exists()).toBe(false)

    await wrapper.get('[data-testid="diag-feedback-helpful"]').trigger('click')
    expect(wrapper.find('[data-testid="diag-feedback-reasons"]').exists()).toBe(true)

    await wrapper.get('[data-testid="diag-feedback-reason-ACCURATE_ROOT_CAUSE"]').trigger('click')
    await flushPromises()

    expect(mockSubmitFeedback).toHaveBeenCalledWith(
      {
        scenario: 'JOB_FAILED',
        targetType: 'JOB_INSTANCE',
        snapshotRef: 'S-abcdef012345',
        rating: 'HELPFUL',
        reasonCode: 'ACCURATE_ROOT_CAUSE',
        modelInvoked: false,
        degraded: false,
      },
      'ta',
    )
    expect(wrapper.find('[data-testid="diag-feedback-recorded"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('提交失败时展示非阻塞提示且不影响诊断内容继续阅读', async () => {
    mockSubmitFeedback.mockRejectedValueOnce(new Error('network'))

    const wrapper = mount(DiagnosisFeedbackBar, {
      props: {
        scenario: 'CONFIG_RELEASE_DIFF',
        targetType: 'CONFIG_RELEASE',
        snapshotRef: 'S-123456abcdef',
        tenantId: 'ta',
        modelInvoked: false,
        degraded: true,
      },
    })

    await wrapper.get('[data-testid="diag-feedback-not-helpful"]').trigger('click')
    await wrapper.get('[data-testid="diag-feedback-reason-MISSED_EVIDENCE"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="diag-feedback-failed"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('维护期 writesFrozen 生效时禁用反馈按钮并阻止提交', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const app = useAppStore()
    app.maintenance.active = true
    app.maintenance.readOnly = true

    const wrapper = mount(DiagnosisFeedbackBar, {
      props: {
        scenario: 'JOB_FAILED',
        targetType: 'JOB_INSTANCE',
        snapshotRef: 'S-frozen-1',
        tenantId: 'ta',
        modelInvoked: false,
        degraded: false,
      },
      global: { plugins: [pinia] },
    })

    const helpfulBtn = wrapper.get('[data-testid="diag-feedback-helpful"]')
    const notHelpfulBtn = wrapper.get('[data-testid="diag-feedback-not-helpful"]')
    expect(helpfulBtn.attributes('disabled')).toBeDefined()
    expect(notHelpfulBtn.attributes('disabled')).toBeDefined()

    await helpfulBtn.trigger('click')
    expect(wrapper.find('[data-testid="diag-feedback-reasons"]').exists()).toBe(false)
    expect(mockSubmitFeedback).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
