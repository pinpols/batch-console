// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import DocsDrawer from './DocsDrawer.vue'
import DocsUnavailable from '@/views/DocsUnavailable.vue'

const mocks = vi.hoisted(() => ({
  appStore: null as unknown as {
    theme: 'light' | 'dark'
    themePreference: 'light' | 'dark' | 'system'
  },
  checkDocsAvailability: vi.fn(),
  routerPush: vi.fn(),
  routerBack: vi.fn(),
}))

vi.mock('@/stores/app', () => ({
  useAppStore: () => mocks.appStore,
}))

vi.mock('@/utils/serviceAvailability', () => ({
  checkDocsAvailability: mocks.checkDocsAvailability,
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: mocks.routerPush,
    back: mocks.routerBack,
  }),
}))

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

describe('文档站入口主题偏好传递 (P2-22)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.appStore = reactive({
      theme: 'light',
      themePreference: 'system',
    })
    mocks.checkDocsAvailability.mockResolvedValue(true)
  })

  it('DocsDrawer 跟随系统时传递 theme=system，而非已解析的 theme=light', async () => {
    const wrapper = mount(DocsDrawer, {
      props: {
        modelValue: true,
        docKey: 'ai-assistant-guide',
      },
      global: {
        stubs: {
          ElDrawer: { template: '<div><slot name="header" /><slot /></div>' },
          ElButton: { template: '<button><slot /></button>' },
          ElIcon: { template: '<span><slot /></span>' },
          ElSkeleton: true,
          EmptyState: true,
        },
      },
    })
    try {
      await flushPromises()
      const iframe = wrapper.get('iframe')
      expect(iframe.attributes('src')).toBe('/docs/frontend/user-guide/ai-assistant?theme=system')
      expect(mocks.checkDocsAvailability).toHaveBeenCalledWith(
        '/docs/frontend/user-guide/ai-assistant?theme=system',
      )

      // 显式切换为深色偏好时固定传递 theme=dark
      mocks.appStore.themePreference = 'dark'
      mocks.appStore.theme = 'dark'
      await flushPromises()
      expect(wrapper.get('iframe').attributes('src')).toBe(
        '/docs/frontend/user-guide/ai-assistant?theme=dark',
      )
    } finally {
      wrapper.unmount()
    }
  })

  it('DocsUnavailable 重试探测文档站时传递 themePreference（保留 system 模式）', async () => {
    mocks.checkDocsAvailability.mockResolvedValue(false)
    const wrapper = mount(DocsUnavailable, {
      global: {
        stubs: {
          EmptyState: { template: '<div><slot name="action" /></div>' },
          ElButton: {
            emits: ['click'],
            template: '<button @click="$emit(\'click\')"><slot /></button>',
          },
        },
      },
    })
    try {
      const retryBtn = wrapper
        .findAll('button')
        .find((b) => b.text().includes('docsUnavailable.retry'))
      expect(retryBtn).toBeDefined()
      await retryBtn!.trigger('click')
      await flushPromises()
      expect(mocks.checkDocsAvailability).toHaveBeenCalledWith('/docs/?theme=system')

      mocks.appStore.themePreference = 'light'
      mocks.appStore.theme = 'light'
      await retryBtn!.trigger('click')
      await flushPromises()
      expect(mocks.checkDocsAvailability).toHaveBeenLastCalledWith('/docs/?theme=light')
    } finally {
      wrapper.unmount()
    }
  })
})
