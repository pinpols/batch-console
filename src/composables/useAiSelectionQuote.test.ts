// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { formatQuotedAiPrompt, useAiSelectionQuote } from './useAiSelectionQuote'

describe('formatQuotedAiPrompt', () => {
  it('将多行引用文本格式化为 Markdown 引用块并拼接追问', () => {
    const result = formatQuotedAiPrompt(
      '  节点 NODE_A 超时  \n\n\n原因：队列已满  ',
      '怎么临时扩容？',
    )
    expect(result).toBe('> 节点 NODE_A 超时\n> \n> 原因：队列已满\n\n怎么临时扩容？')
  })

  it('空引用时仅返回清理后的用户问题', () => {
    expect(formatQuotedAiPrompt('   ', '  查一下昨晚状态  ')).toBe('查一下昨晚状态')
  })
})

describe('useAiSelectionQuote', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('仅在可引用助手正文内选中文本时定位浮标，支持 Escape 与外部点击关闭', () => {
    const disabled = ref(false)
    let api!: ReturnType<typeof useAiSelectionQuote>
    const Host = defineComponent({
      setup() {
        const container = ref<HTMLElement | null>(null)
        api = useAiSelectionQuote(container, { disabled })
        return () =>
          h('div', { ref: container }, [
            h('div', { 'data-ai-quotable': 'true', class: 'quotable' }, '节点 NODE_A 超时'),
            h('div', { class: 'plain' }, '不可引用按钮文字'),
          ])
      },
    })
    const wrapper = mount(Host, { attachTo: document.body })
    const quotableText = wrapper.get('.quotable').element.firstChild!
    const plainText = wrapper.get('.plain').element.firstChild!

    // 命中助手正文选区
    vi.spyOn(window, 'getSelection').mockReturnValue({
      isCollapsed: false,
      rangeCount: 1,
      anchorNode: quotableText,
      focusNode: quotableText,
      toString: () => '  节点 NODE_A 超时  ',
      getRangeAt: () => ({
        getBoundingClientRect: () => ({ left: 200, top: 180, width: 120, height: 20 }),
      }),
    } as unknown as Selection)

    api.inspectSelection()
    expect(api.selectionQuote.value).toEqual({
      text: '节点 NODE_A 超时',
      top: 140,
      left: 260,
    })

    // Escape 关闭浮标
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(api.selectionQuote.value).toBeNull()

    // 重新出现后，点击非浮标区域自动收起
    api.inspectSelection()
    expect(api.selectionQuote.value?.text).toBe('节点 NODE_A 超时')
    document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    expect(api.selectionQuote.value).toBeNull()

    // 非可引用区域与禁用态均不触发
    vi.spyOn(window, 'getSelection').mockReturnValue({
      isCollapsed: false,
      rangeCount: 1,
      anchorNode: plainText,
      focusNode: plainText,
      toString: () => '不可引用按钮文字',
      getRangeAt: () => ({
        getBoundingClientRect: () => ({ left: 200, top: 180, width: 100, height: 20 }),
      }),
    } as unknown as Selection)
    api.inspectSelection()
    expect(api.selectionQuote.value).toBeNull()

    disabled.value = true
    api.inspectSelection()
    expect(api.selectionQuote.value).toBeNull()

    wrapper.unmount()
  })
})
