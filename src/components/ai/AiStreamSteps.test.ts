// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import aiZh from '@/locales/aiAssistant.zh-CN'
import AiStreamSteps from './AiStreamSteps.vue'

function makeI18n() {
  return createI18n({
    legacy: false,
    locale: 'zh-CN',
    messages: { 'zh-CN': aiZh },
  })
}

describe('AiStreamSteps', () => {
  it('流式期间实时高亮当前步骤，完成后自动折叠为可展开核对摘要', async () => {
    const steps = [
      {
        phase: 'CONTEXT_RESOLVE',
        step: 'resolveObjectContext',
        targetType: 'WORKFLOW_RUN',
        targetId: '1024',
      },
      {
        phase: 'TOOL_CALL',
        step: 'getWorkflowRunProgress',
        targetType: 'WORKFLOW_RUN',
        targetId: '1024',
      },
      {
        phase: 'MODEL_GENERATING',
        step: 'generatingAnswer',
      },
    ]

    const liveWrapper = mount(AiStreamSteps, {
      props: { steps, streaming: true },
      global: { plugins: [makeI18n()] },
    })

    expect(liveWrapper.find('.ai-stream-steps__live').text()).toContain('正在整理回答')
    expect(liveWrapper.findAll('.ai-stream-steps__node')).toHaveLength(2)
    expect(liveWrapper.find('.ai-stream-steps__skeleton').exists()).toBe(true)

    const streamingWithContent = mount(AiStreamSteps, {
      props: { steps, streaming: true, hasContent: true },
      global: { plugins: [makeI18n()] },
    })
    expect(streamingWithContent.find('.ai-stream-steps__live').exists()).toBe(false)
    expect(streamingWithContent.find('.ai-stream-steps__toggle').text()).toContain('已核对 3 步')

    const doneWrapper = mount(AiStreamSteps, {
      props: { steps, streaming: false },
      global: { plugins: [makeI18n()] },
    })

    expect(doneWrapper.find('.ai-stream-steps__live').exists()).toBe(false)
    expect(doneWrapper.find('.ai-stream-steps__toggle').text()).toContain('已完成 3 步')
    expect(doneWrapper.find('.ai-stream-steps__timeline').exists()).toBe(true)
    await doneWrapper.find('.ai-stream-steps__toggle').trigger('click')
    expect(doneWrapper.find('.ai-stream-steps__timeline').exists()).toBe(false)
    await doneWrapper.find('.ai-stream-steps__toggle').trigger('click')
    expect(doneWrapper.findAll('.ai-stream-steps__node')).toHaveLength(3)
    expect(doneWrapper.text()).toContain('工作流运行 #1024')
  })
})
