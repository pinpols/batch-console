// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import aiZh from '@/locales/aiAssistant.zh-CN'
import { safeHtmlDirective } from '@/directives/safeHtml'
import AiMessageContent from './AiMessageContent.vue'

function makeI18n() {
  return createI18n({
    legacy: false,
    locale: 'zh-CN',
    messages: { 'zh-CN': aiZh },
  })
}

function mountContent(props: Record<string, unknown>) {
  return mount(AiMessageContent, {
    props: {
      role: 'assistant',
      content: '',
      ...props,
    },
    global: {
      plugins: [makeI18n()],
      directives: { 'safe-html': safeHtmlDirective },
      stubs: {
        ElButton: { template: '<button type="button"><slot /></button>' },
        AiMermaidBlock: {
          props: ['code'],
          template: '<div class="stub-mermaid">{{ code }}</div>',
        },
        AiDiffBlock: {
          props: ['code'],
          template: '<div class="stub-diff">{{ code }}</div>',
        },
      },
    },
  })
}

describe('AiMessageContent', () => {
  it('已有实时步骤条时在等待首字期间隐藏重复思考动画', async () => {
    const withSteps = mountContent({ streaming: true, content: '', hasLiveSteps: true })
    await flushPromises()
    expect(withSteps.find('.ai-thinking').exists()).toBe(false)

    const withoutSteps = mountContent({ streaming: true, content: '', hasLiveSteps: false })
    await flushPromises()
    expect(withoutSteps.find('.ai-thinking').exists()).toBe(true)
  })

  it('流式输出期间实时渲染 Markdown，未闭合 mermaid 块保持代码块不崩溃', async () => {
    const wrapper = mountContent({
      streaming: true,
      content: '## 根因定位\n- **阻塞节点**：NODE_A\n```mermaid\ngraph TD\nA --> B',
    })
    await flushPromises()

    expect(wrapper.find('.ai-message-content--streaming-md').exists()).toBe(true)
    expect(wrapper.find('.ai-message-content__markdown h2').text()).toBe('根因定位')
    expect(wrapper.find('.ai-message-content__markdown strong').text()).toBe('阻塞节点')
    // 未闭合 mermaid 代码围栏安全保留在待生成卡片中，未提前触发 Mermaid 组件报错
    expect(wrapper.find('.stub-mermaid').exists()).toBe(false)
    expect(wrapper.find('.ai-mermaid-pending').exists()).toBe(true)
    expect(wrapper.find('.ai-mermaid-pending__code').text()).toContain('graph TD')

    // 闭合后自动升级为 Mermaid 块渲染
    await wrapper.setProps({
      content: '## 根因定位\n- **阻塞节点**：NODE_A\n```mermaid\ngraph TD\nA --> B\n```',
      streaming: false,
    })
    await flushPromises()
    expect(wrapper.find('.stub-mermaid').exists()).toBe(true)
    expect(wrapper.find('.ai-message-content--streaming-md').exists()).toBe(false)
  })
})
