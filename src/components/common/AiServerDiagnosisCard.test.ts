// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import aiZh from '@/locales/aiAssistant.zh-CN'
import AiServerDiagnosisCard, { type ServerDiagnosisSummary } from './AiServerDiagnosisCard.vue'

function makeI18n() {
  return createI18n({
    legacy: false,
    locale: 'zh-CN',
    messages: { 'zh-CN': aiZh },
  })
}

describe('AiServerDiagnosisCard', () => {
  it('按 OpenAPI 契约渲染后端权威诊断卡并在移动端映射正确站内路由', async () => {
    const diagnosis: ServerDiagnosisSummary = {
      objectType: 'DEAD_LETTER',
      objectId: '88',
      category: 'DEAD_LETTER',
      confirmedReason: '死信任务 #88 因下游超时失败（E_TIMEOUT）',
      bizDate: '2026-12-11',
      status: 'FAILED',
      blockedNodes: ['node_export'],
      impactedCount: 2,
      collectedAt: '2026-12-11T05:00:00Z',
      evidences: [
        {
          kind: 'WORKFLOW_RUN',
          targetId: '1024',
          label: '工作流运行 #1024',
          collectedAt: '2026-12-11T05:00:00Z',
        },
        {
          kind: 'DEAD_LETTER',
          targetId: '88',
          label: '死信任务 #88',
          collectedAt: '2026-12-11T05:00:00Z',
        },
      ],
      suggestedActions: [
        {
          kind: 'NAVIGATE',
          targetKind: 'WORKFLOW_RUN',
          targetId: '1024',
          label: '打开运行详情',
          verificationStatus: 'CONFIRMED',
        },
        {
          kind: 'PROMPT',
          label: '生成重放检查单',
          prompt: '请给出死信 #88 的安全重放检查单',
          verificationStatus: 'UNVERIFIED',
        },
      ],
    }

    const wrapper = mount(AiServerDiagnosisCard, {
      props: { diagnosis, mobile: true },
      global: {
        plugins: [makeI18n()],
        stubs: {
          ElButton: {
            template: '<button class="el-btn-stub" @click="$emit(\'click\')"><slot /></button>',
            emits: ['click'],
          },
        },
      },
    })

    expect(wrapper.text()).toContain('死信任务 #88 因下游超时失败（E_TIMEOUT）')
    expect(wrapper.text()).toContain('node_export')

    const evidenceLinks = wrapper.findAll('.ai-server-diag__evidence-link')
    expect(evidenceLinks).toHaveLength(2)
    await evidenceLinks[0].trigger('click')
    expect(wrapper.emitted('navigate')?.[0]).toEqual(['/m/workflow/run/1024'])
    await evidenceLinks[1].trigger('click')
    expect(wrapper.emitted('navigate')?.[1]).toEqual(['/m/outbox'])

    const actionButtons = wrapper.findAll('.el-btn-stub')
    expect(actionButtons).toHaveLength(2)
    await actionButtons[0].trigger('click')
    expect(wrapper.emitted('navigate')?.[2]).toEqual(['/m/workflow/run/1024'])
    await actionButtons[1].trigger('click')
    expect(wrapper.emitted('prompt')?.[0]).toEqual(['请给出死信 #88 的安全重放检查单'])
  })
})
