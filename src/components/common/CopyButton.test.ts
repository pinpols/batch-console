// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CopyButton from './CopyButton.vue'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))

const ElButtonStub = defineComponent({
  name: 'ElButton',
  props: ['disabled'],
  emits: ['click'],
  setup(props, { slots, emit }) {
    return () =>
      h('button', { disabled: props.disabled, onClick: () => emit('click') }, slots.default?.())
  },
})

function render(text = 'trace-123') {
  return mount(CopyButton, {
    props: { text },
    global: { stubs: { ElButton: ElButtonStub } },
  })
}

describe('CopyButton', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    Object.defineProperty(document, 'execCommand', { configurable: true, value: undefined })
  })

  it('写入成功后切换为已复制，1.5 秒后恢复', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    })
    const wrapper = render()
    expect(wrapper.text()).toBe('common.copy')
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toBe('common.copied')
    vi.advanceTimersByTime(1500)
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toBe('common.copy')
    wrapper.unmount()
  })

  it('空文本不触发复制也不进入已复制状态', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const wrapper = render('')
    await wrapper.get('button').trigger('click')
    expect(writeText).not.toHaveBeenCalled()
    expect(wrapper.text()).toBe('common.copy')
    wrapper.unmount()
  })

  it('降级复制失败时仍保留原可复制反馈与计时器', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    })
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn(() => false),
    })
    const wrapper = render()
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toBe('common.copied')
    vi.advanceTimersByTime(1500)
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toBe('common.copy')
    wrapper.unmount()
  })
})
