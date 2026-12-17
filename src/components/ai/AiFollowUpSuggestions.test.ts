// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { buildWorkflowRunDiagnosis } from '@/utils/aiWorkflowDiagnosis'
import type { WorkflowExecutionProgress } from '@/api/workflowRuns'
import type { AiChatMessage } from '@/composables/useAiChatSession'
import AiFollowUpSuggestions from './AiFollowUpSuggestions.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

const approvedTurn: AiChatMessage[] = [
  { id: 'u1', role: 'user', content: '昨晚日批为什么没跑完？' },
  {
    id: 'a1',
    role: 'assistant',
    content: '正在汇总排查方向',
    status: 'COMPLETE',
    decision: 'APPROVED',
  },
]

describe('AiFollowUpSuggestions 三层情境引导', () => {
  it('L2 证据不足时沿 4 个排查方向展开，移动端收敛为 3 项', async () => {
    const desktop = mount(AiFollowUpSuggestions, {
      props: { messages: approvedTurn, mobile: false },
    })
    expect(desktop.findAll('.ai-follow-up-chip')).toHaveLength(4)
    desktop.unmount()

    const mobile = mount(AiFollowUpSuggestions, {
      props: { messages: approvedTurn, mobile: true },
    })
    expect(mobile.findAll('.ai-follow-up-chip')).toHaveLength(3)
    mobile.unmount()
  })

  it('L3 具备工作流实态诊断证据时，收敛为业务直达与针对性追问', async () => {
    const progress: WorkflowExecutionProgress = {
      workflowRunId: 71,
      tenantId: 'tenant-a',
      workflowDefinitionId: 4,
      runStatus: 'FAILED',
      bizDate: '2026-12-10',
      snapshotAvailable: true,
      generatedAt: '2026-12-11T00:01:00Z',
      nodes: [
        {
          nodeCode: 'calc',
          nodeName: '计息',
          nodeType: 'JOB',
          nodeStatus: 'FAILED',
          jobInstanceId: 505,
          errorCode: 'ERR_DB',
          activeSteps: [],
        },
      ],
      edges: [],
    }
    const diagnosis = buildWorkflowRunDiagnosis(progress, [], [], { mobile: false })
    const wrapper = mount(AiFollowUpSuggestions, {
      props: { messages: approvedTurn, diagnosis, mobile: false },
    })

    const chips = wrapper.findAll('.ai-follow-up-chip')
    expect(chips[0].classes()).toContain('ai-follow-up-chip--nav')
    await chips[0].trigger('click')
    expect(wrapper.emitted('navigate')?.[0]).toEqual(['/monitor/job-instances/505'])

    await chips[1].trigger('click')
    expect(wrapper.emitted('select')?.[0]).toEqual(['aiDiag.promptFailureFix'])
    wrapper.unmount()
  })

  it('支持单选切换高亮与逐项独立 × 移除，不提供多选与全删', async () => {
    const wrapper = mount(AiFollowUpSuggestions, {
      props: { messages: approvedTurn, hasDraft: false, mobile: false },
    })
    const chips = wrapper.findAll('.ai-follow-up-chip')
    expect(chips).toHaveLength(4)
    expect(wrapper.find('.ai-follow-ups__close').exists()).toBe(false)

    // 单选：先选第 4 项，再选第 1 项时仅保留第 1 项选中
    await chips[3].trigger('click')
    await wrapper.setProps({ hasDraft: true })
    expect(wrapper.findAll('.ai-follow-up-chip.is-selected')).toHaveLength(1)
    expect(wrapper.findAll('.ai-follow-up-chip')[3].classes()).toContain('is-selected')

    await wrapper.findAll('.ai-follow-up-chip')[0].trigger('click')
    expect(wrapper.findAll('.ai-follow-up-chip.is-selected')).toHaveLength(1)
    expect(wrapper.findAll('.ai-follow-up-chip')[0].classes()).toContain('is-selected')
    expect(wrapper.findAll('.ai-follow-up-chip')[3].classes()).not.toContain('is-selected')

    // 逐项删除：仅移除被点击的单个建议项，其余项保留
    await wrapper.findAll('.ai-follow-up-chip__remove')[0].trigger('click')
    expect(wrapper.findAll('.ai-follow-up-chip')).toHaveLength(3)
    wrapper.unmount()
  })
})
