// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { buildWorkflowRunDiagnosis } from '@/utils/aiWorkflowDiagnosis'
import type { WorkflowExecutionProgress } from '@/api/workflowRuns'
import AiWorkflowDiagnosisCard from './AiWorkflowDiagnosisCard.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

const sampleProgress: WorkflowExecutionProgress = {
  workflowRunId: 55,
  tenantId: 'tenant-a',
  workflowDefinitionId: 9,
  runStatus: 'FAILED',
  bizDate: '2026-12-10',
  startedAt: '2026-12-10T23:00:00Z',
  finishedAt: null,
  snapshotAvailable: true,
  generatedAt: '2026-12-11T00:05:00Z',
  nodes: [
    {
      nodeCode: 'n1',
      nodeName: '清算节点',
      nodeType: 'JOB',
      nodeStatus: 'FAILED',
      jobInstanceId: 301,
      errorCode: 'ERR_IO',
      activeSteps: [],
      startedAt: '2026-12-10T23:01:00Z',
    },
    {
      nodeCode: 'n2',
      nodeName: '报表汇总',
      nodeType: 'JOB',
      nodeStatus: 'NOT_EXECUTED',
      activeSteps: [],
    },
  ],
  edges: [{ fromNodeCode: 'n1', toNodeCode: 'n2', edgeType: 'ON_SUCCESS' }],
}

describe('AiWorkflowDiagnosisCard', () => {
  it('桌面端默认展开时间线并支持跳转业务页与发送追问', async () => {
    const diagnosis = buildWorkflowRunDiagnosis(sampleProgress, [], [], { mobile: false })
    const wrapper = mount(AiWorkflowDiagnosisCard, {
      props: { diagnosis, mobile: false },
      global: { stubs: { AiMermaidBlock: true } },
    })

    expect(wrapper.find('.ai-diag-timeline').exists()).toBe(true)
    const actions = wrapper.findAll('.ai-diag-action')
    expect(actions.length).toBeGreaterThanOrEqual(2)

    await actions[0].trigger('click')
    expect(wrapper.emitted('navigate')?.[0]).toEqual(['/monitor/job-instances/301'])

    await actions[1].trigger('click')
    expect(wrapper.emitted('prompt')?.[0]).toEqual(['aiDiag.promptFailureFix'])
    wrapper.unmount()
  })

  it('移动端默认折叠时间线以突出阻塞节点与前 3 项下一步入口', async () => {
    const diagnosis = buildWorkflowRunDiagnosis(sampleProgress, [], [], { mobile: true })
    const wrapper = mount(AiWorkflowDiagnosisCard, {
      props: { diagnosis, mobile: true },
      global: { stubs: { AiMermaidBlock: true } },
    })

    expect(wrapper.classes()).toContain('ai-diag-card--mobile')
    expect(wrapper.find('.ai-diag-timeline').exists()).toBe(false)
    expect(wrapper.findAll('.ai-diag-action').length).toBeLessThanOrEqual(3)
    expect(wrapper.findAll('.ai-diag-evidence-chip').length).toBeLessThanOrEqual(3)

    await wrapper.find('.ai-diag-action').trigger('click')
    expect(wrapper.emitted('navigate')?.[0]).toEqual(['/m/jobs/301'])
    wrapper.unmount()
  })
})
