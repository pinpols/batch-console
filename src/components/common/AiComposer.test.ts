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
    attachments: ref([]),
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

  it('生成中输入下一条追问可按 Enter 或点击排队，并支持展示与清除引用和待发条', async () => {
    const chat = createMockChat({
      prompt: ref('再核对下下游阻塞范围'),
      sending: ref(true),
    })
    const wrapper = mount(AiComposer, {
      props: {
        chat: chat as never,
        quotedText: '节点 NODE_A 超时',
        queuedPrompt: '下一条待查日志',
      },
      global: { stubs: { AiTextAttachmentPicker: true, AiImageAttachmentPicker: true } },
    })

    expect(wrapper.find('.composer__quote-text').text()).toBe('节点 NODE_A 超时')
    expect(wrapper.find('.composer__queue-text').text()).toBe('下一条待查日志')

    await wrapper.get('textarea').trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('queue')).toHaveLength(1)

    await wrapper.get('.composer__queue-send-btn').trigger('click')
    expect(wrapper.emitted('queue')).toHaveLength(2)

    await wrapper.get('.composer__queue-btn').trigger('click')
    expect(wrapper.emitted('edit-queue')).toHaveLength(1)

    await wrapper.findAll('.composer__quote-clear')[0].trigger('click')
    expect(wrapper.emitted('clear-queue')).toHaveLength(1)

    await wrapper.findAll('.composer__quote-clear')[1].trigger('click')
    expect(wrapper.emitted('clear-quote')).toHaveLength(1)

    await flushPromises()
    wrapper.unmount()
  })
})
