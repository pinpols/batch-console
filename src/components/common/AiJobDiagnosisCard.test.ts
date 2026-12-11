// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { buildJobInstanceDiagnosis } from '@/utils/aiJobDiagnosis'
import type { ConsoleJobInstanceResponse } from '@/types/console-api'
import AiJobDiagnosisCard from './AiJobDiagnosisCard.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

const sampleInstance: ConsoleJobInstanceResponse = {
  id: 412,
  tenantId: 'tenant-a',
  jobCode: 'JOB_RECONCILE',
  instanceNo: 'INST-412',
  bizDate: '2026-12-10',
  triggerType: 'SCHEDULE',
  instanceStatus: 'FAILED',
  batchNo: 'B02',
  operatorId: 'system',
  rerunFlag: false,
  retryFlag: false,
  rerunReason: '',
  relatedFileId: 0,
  parentInstanceId: 0,
  queueCode: 'Q_MAIN',
  workerGroup: 'WG1',
  priority: 5,
  traceId: 'trace-412',
  paramsSnapshot: '{}',
  resultSummary: '',
  deadlineAt: '',
  expectedDurationSeconds: 90,
  slaAlertedAt: '',
  startedAt: '2026-12-10T23:00:00Z',
  finishedAt: '2026-12-10T23:03:00Z',
}

describe('AiJobDiagnosisCard', () => {
  it('桌面端默认展开预计/实际对比表，移动端默认折叠并优先展示前 3 个下一步入口', async () => {
    const desktopDiag = buildJobInstanceDiagnosis(sampleInstance, [], {
      mobile: false,
      collectedAt: '2026-12-11T00:00:00Z',
    })
    const desktop = mount(AiJobDiagnosisCard, {
      props: { diagnosis: desktopDiag, mobile: false },
    })
    expect(desktop.find('.ai-diag-table').exists()).toBe(true)
    await desktop.find('.ai-diag-action').trigger('click')
    expect(desktop.emitted('navigate')?.[0]).toEqual(['/observability/trace?traceId=trace-412'])
    desktop.unmount()

    const mobileDiag = buildJobInstanceDiagnosis(sampleInstance, [], {
      mobile: true,
      collectedAt: '2026-12-11T00:00:00Z',
    })
    const mobile = mount(AiJobDiagnosisCard, {
      props: { diagnosis: mobileDiag, mobile: true },
    })
    expect(mobile.find('.ai-diag-table').exists()).toBe(false)
    expect(mobile.findAll('.ai-diag-action').length).toBeLessThanOrEqual(3)
    await mobile.find('.ai-diag-action').trigger('click')
    expect(mobile.emitted('navigate')?.[0]).toEqual(['/m/logs?traceId=trace-412'])
    mobile.unmount()
  })
})
