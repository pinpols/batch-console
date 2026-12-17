// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import AiComposer from './AiComposer.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

function createMockChat(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    prompt: ref('如何排查作业失败？'),
    sending: ref(false),
    sendError: ref(false),
    sendErrorKey: ref('aiChat.sendError'),
    pendingTurnId: ref(''),
    attachment: ref(null),
    images: ref([]),
    imageCapabilities: ref(null),
    contextRevision: ref(0),
    stop: vi.fn(),
    reconcileTurn: vi.fn(),
    addImages: vi.fn(),
    removeImage: vi.fn(),
    ...overrides,
  }
}

describe('AiComposer', () => {
  it('桌面端 Enter 发送、Shift+Enter 换行，IME 组字期间不误触发发送', async () => {
    const chat = createMockChat()
    const wrapper = mount(AiComposer, {
      props: { chat: chat as never },
      global: { stubs: { AiTextAttachmentPicker: true, AiImageAttachmentPicker: true } },
    })
    const textarea = wrapper.get('textarea')

    await textarea.trigger('keydown', { key: 'Enter', shiftKey: true })
    expect(wrapper.emitted('send')).toBeUndefined()

    await textarea.trigger('keydown', { key: 'Enter', isComposing: true })
    expect(wrapper.emitted('send')).toBeUndefined()

    await textarea.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('send')).toHaveLength(1)

    await textarea.trigger('keydown', { key: 'Enter', metaKey: true })
    expect(wrapper.emitted('send')).toHaveLength(2)
    await flushPromises()
    wrapper.unmount()
  })

  it('移动端软键盘普通 Enter 保持换行不误发，采用圆形发送按钮并保留可访问标签', async () => {
    const chat = createMockChat()
    const wrapper = mount(AiComposer, {
      props: { chat: chat as never, compact: true, mobile: true },
      global: { stubs: { AiTextAttachmentPicker: true, AiImageAttachmentPicker: true } },
    })
    expect(wrapper.get('form').classes()).toContain('composer--mobile')
    const textarea = wrapper.get('textarea')

    await textarea.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('send')).toBeUndefined()

    const sendBtn = wrapper.get('.composer__send-btn')
    expect(sendBtn.classes()).toContain('composer__send-btn--circle')
    expect(sendBtn.attributes('aria-label')).toBe('aiChat.btnSend')
    expect(wrapper.find('.composer__send-label').exists()).toBe(false)

    await sendBtn.trigger('click')
    expect(wrapper.emitted('send')).toHaveLength(1)
    await flushPromises()
    wrapper.unmount()
  })

  it('生成中切换为停止按钮，且超长输入显示警告与超限计数样式', async () => {
    const chat = createMockChat({
      prompt: ref('a'.repeat(4005)),
      sending: ref(true),
    })
    const wrapper = mount(AiComposer, {
      props: { chat: chat as never },
      global: { stubs: { AiTextAttachmentPicker: true, AiImageAttachmentPicker: true } },
    })

    expect(wrapper.find('.composer__counter.is-over').exists()).toBe(true)
    await wrapper.get('.composer__stop-btn').trigger('click')
    expect(chat.stop).toHaveBeenCalledTimes(1)
    await flushPromises()
    wrapper.unmount()
  })

  it('在行首或空白后键入 @ 触发站内异常对象选择器，组字期间不误触发', async () => {
    const chat = createMockChat({ prompt: ref('') })
    const wrapper = mount(AiComposer, {
      props: { chat: chat as never },
      global: { stubs: { AiTextAttachmentPicker: true, AiImageAttachmentPicker: true } },
    })
    const textarea = wrapper.get('textarea')

    await textarea.trigger('keydown', { key: '@', isComposing: true })
    expect(wrapper.emitted('mention-trigger')).toBeUndefined()

    await textarea.trigger('keydown', { key: '@' })
    expect(wrapper.emitted('mention-trigger')).toHaveLength(1)

    await textarea.setValue('ops')
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(3, 3)
    await textarea.trigger('keydown', { key: '@' })
    expect(wrapper.emitted('mention-trigger')).toHaveLength(1)

    await textarea.setValue('排查 ')
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(3, 3)
    await textarea.trigger('keydown', { key: '@' })
    expect(wrapper.emitted('mention-trigger')).toHaveLength(2)

    await flushPromises()
    wrapper.unmount()
  })

  it('传入引用对象时在输入框内展示 @ 实体胶囊，支持点击移除以及空输入退格移除', async () => {
    const chat = createMockChat({ prompt: ref('先排查失败') })
    const wrapper = mount(AiComposer, {
      props: {
        chat: chat as never,
        reference: {
          pageType: 'workflow-run',
          objectType: 'WORKFLOW_RUN',
          objectId: '991209',
          label: '工作流运行 #991209',
        },
        referenceRoute: '/monitor/workflow-runs/991209',
      },
      global: { stubs: { AiTextAttachmentPicker: true, AiImageAttachmentPicker: true } },
    })

    expect(wrapper.get('.composer__ref-chip').text()).toContain('工作流运行 #991209')

    // 输入框非空时按 Backspace 不误删引用胶囊
    const textarea = wrapper.get('textarea')
    await textarea.trigger('keydown', { key: 'Backspace' })
    expect(wrapper.emitted('clear-reference')).toBeUndefined()

    // 清空文本后再按 Backspace 移除引用胶囊
    chat.prompt.value = ''
    await textarea.trigger('keydown', { key: 'Backspace' })
    expect(wrapper.emitted('clear-reference')).toHaveLength(1)

    // 点击查看按钮派发跳转事件
    await wrapper.get('.composer__ref-btn[aria-label="aiPanel.openTargetObject"]').trigger('click')
    expect(wrapper.emitted('open-reference')).toHaveLength(1)

    await flushPromises()
    wrapper.unmount()
  })
})
