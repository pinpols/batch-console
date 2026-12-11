// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { buildOpsCapacityDiagnosis } from '@/utils/aiOpsCapacityDiagnosis'
import type { ConsoleOpsSummaryResponse, ConsoleWorkflowRunResponse } from '@/types/console-api'
import AiOpsCapacityCard from './AiOpsCapacityCard.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

const summary: ConsoleOpsSummaryResponse = {
  tenantId: 'tenant-a',
  pendingApprovals: 0,
  openAlerts: 2,
  criticalAlerts: 1,
  runningJobs: 3,
  failedJobs: 2,
  slaBreaches: 1,
  onlineWorkers: 2,
  drainingWorkers: 0,
  offlineWorkers: 0,
  outboxRetryBacklog: 0,
  outboxDeliveryFailures: 0,
}

const runs: ConsoleWorkflowRunResponse[] = [
  {
    id: 205,
    tenantId: 'tenant-a',
    workflowDefinitionId: 3,
    relatedJobInstanceId: 0,
    bizDate: '2026-12-10',
    runStatus: 'FAILED',
    currentNodeCode: 'settle',
    traceId: 't-205',
    startedAt: '',
    finishedAt: '',
    createdAt: '',
    updatedAt: '',
  },
]

describe('AiOpsCapacityCard', () => {
  it('展示近期运行实例选择器并在点选后触发 selectRun 下钻单次运行诊断', async () => {
    const diagnosis = buildOpsCapacityDiagnosis(summary, null, null, runs, { mobile: true })
    const wrapper = mount(AiOpsCapacityCard, {
      props: { diagnosis, mobile: true },
    })

    expect(wrapper.classes()).toContain('ai-diag-card--mobile')
    expect(wrapper.findAll('.ai-diag-action').length).toBeLessThanOrEqual(3)

    await wrapper.get('.ai-ops-run-chip').trigger('click')
    expect(wrapper.emitted('selectRun')?.[0]).toEqual([205])
    wrapper.unmount()
  })
})
