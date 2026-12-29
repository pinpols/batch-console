// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import MDesktopOnly from './MDesktopOnly.vue'

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  resolve: vi.fn(),
  copyText: vi.fn(),
  route: null as unknown as { query: Record<string, string> },
}))

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({
    push: mocks.push,
    resolve: mocks.resolve,
  }),
}))
vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (k: string, params?: Record<string, string>) =>
      params ? `${k}:${JSON.stringify(params)}` : k,
    te: (k: string) => k === 'nav.outbox',
  }),
}))
vi.mock('@/utils/clipboard', () => ({
  copyText: (...args: unknown[]) => mocks.copyText(...args),
}))
vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), error: vi.fn() },
}))

enableAutoUnmount(afterEach)

beforeEach(() => {
  mocks.push.mockReset()
  mocks.resolve.mockReset()
  mocks.copyText.mockReset().mockResolvedValue(true)
  mocks.route = reactive({
    query: { redirect: '/observability/outbox?tab=delivery&status=FAILED#top' },
  })
  mocks.resolve.mockReturnValue({
    href: '/observability/outbox?tab=delivery&status=FAILED&desktop=1#top',
    meta: { titleKey: 'nav.outbox' },
  })
})

describe('MDesktopOnly 保留原查询参数与目标页提示（IA-03 / IA-07）', () => {
  it('切换桌面版时完整保留 redirect 中的查询参数与锚点，并追加 desktop=1', async () => {
    const wrapper = mount(MDesktopOnly)
    expect(wrapper.text()).toContain('nav.outbox')
    await wrapper.get('.m-btn--primary').trigger('click')
    expect(mocks.push).toHaveBeenCalledWith({
      path: '/observability/outbox',
      query: { tab: 'delivery', status: 'FAILED', desktop: '1' },
      hash: '#top',
    })
  })

  it('支持复制带 desktop=1 与原筛选条件的完整桌面链接', async () => {
    const wrapper = mount(MDesktopOnly)
    await wrapper.get('.m-btn--plain-primary').trigger('click')
    expect(mocks.copyText).toHaveBeenCalledWith(
      expect.stringContaining('/observability/outbox?tab=delivery&status=FAILED&desktop=1#top'),
    )
  })
})
