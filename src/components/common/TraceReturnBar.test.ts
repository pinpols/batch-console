// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import messages from '@/locales/zh-CN'
import TraceReturnBar from './TraceReturnBar.vue'

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  route: null as unknown as { path: string; query: Record<string, unknown> },
}))
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
}))

enableAutoUnmount(afterEach)

function mountBar() {
  return mount(TraceReturnBar, {
    global: {
      plugins: [createI18n({ legacy: false, locale: 'zh-CN', messages: { 'zh-CN': messages } })],
      stubs: {
        CopyableText: { props: ['text'], template: '<span class="stub-trace">{{ text }}</span>' },
        ElButton: {
          emits: ['click'],
          template: '<button @click="$emit(\'click\', $event)"><slot /></button>',
        },
        ElIcon: { template: '<span><slot /></span>' },
      },
    },
  })
}

describe('TraceReturnBar', () => {
  beforeEach(() => {
    mocks.push.mockReset()
    mocks.replace.mockReset()
    mocks.route = reactive({
      path: '/observability/queries',
      query: { tab: 'deadLetters', traceId: 'trace-demo-1', fromTrace: 'trace-demo-1' },
    })
  })

  it('无 fromTrace 参数时不渲染返回条', () => {
    mocks.route.query = { tab: 'deadLetters' }
    const wrapper = mountBar()
    expect(wrapper.find('.trace-return-bar').exists()).toBe(false)
  })

  it('带 fromTrace 参数时展示链路上下文，点击返回跳回链路诊断并带回 traceId', async () => {
    const wrapper = mountBar()
    expect(wrapper.find('.trace-return-bar').exists()).toBe(true)
    expect(wrapper.text()).toContain('trace-demo-1')

    await wrapper.get('.trace-return-bar__back').trigger('click')
    expect(mocks.push).toHaveBeenCalledWith({
      path: '/observability/trace',
      query: { traceId: 'trace-demo-1' },
    })
  })

  it('点击关闭按钮仅移除 URL 中的 fromTrace 参数', async () => {
    const wrapper = mountBar()
    await wrapper.get('.trace-return-bar__dismiss').trigger('click')
    expect(mocks.replace).toHaveBeenCalledWith({
      query: { tab: 'deadLetters', traceId: 'trace-demo-1', fromTrace: undefined },
    })
  })
})
