// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, reactive } from 'vue'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import zhCN from '@/locales/zh-CN'
import { useHistoryNavigation } from './useHistoryNavigation'

const routeState = reactive({ fullPath: '/monitor/job-instances/177155' })
const mockBack = vi.fn()
const mockForward = vi.fn()
const mockResolve = vi.fn((path: string) => {
  if (path.startsWith('/monitor/job-instances/')) {
    return {
      path,
      meta: { title: '作业运行详情' },
      params: { id: path.split('/').pop() },
    }
  }
  if (path === '/ops/summary') {
    return { path, meta: { pathKey: 'opsSummary', title: '控制面板' }, params: {} }
  }
  return { path, meta: {}, params: {} }
})

vi.mock('vue-router', () => ({
  useRoute: () => routeState,
  useRouter: () => ({
    back: mockBack,
    forward: mockForward,
    resolve: mockResolve,
  }),
}))

function mountHarness() {
  const i18n = createI18n({
    legacy: false,
    locale: 'zh-CN',
    messages: { 'zh-CN': zhCN },
  })
  const Host = defineComponent({
    setup() {
      return useHistoryNavigation()
    },
    template:
      '<div><span data-testid="back">{{ backTooltip }}</span><span data-testid="forward">{{ forwardTooltip }}</span></div>',
  })
  return mount(Host, { global: { plugins: [i18n] } })
}

afterEach(() => {
  window.history.replaceState(null, '', '/')
  mockBack.mockReset()
  mockForward.mockReset()
})

describe('useHistoryNavigation', () => {
  it('从浏览器 history.state 解析返回与前进目标页标题及实例编号', () => {
    window.history.replaceState(
      { back: '/ops/summary', forward: '/monitor/job-instances/177155' },
      '',
      '/',
    )
    const wrapper = mountHarness()

    expect(wrapper.get('[data-testid="back"]').text()).toBe('返回：控制面板')
    expect(wrapper.get('[data-testid="forward"]').text()).toBe('前进：作业运行详情 #177155')
    wrapper.unmount()
  })

  it('无历史记录时展示空态提示并阻止无效跳转', () => {
    window.history.replaceState({ back: null, forward: null }, '', '/')
    const wrapper = mountHarness()

    expect(wrapper.get('[data-testid="back"]').text()).toBe('暂无可返回页面')
    expect(wrapper.get('[data-testid="forward"]').text()).toBe('暂无可前进页面')
    wrapper.vm.goBack()
    wrapper.vm.goForward()
    expect(mockBack).not.toHaveBeenCalled()
    expect(mockForward).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
