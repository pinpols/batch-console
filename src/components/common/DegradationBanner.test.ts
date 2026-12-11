// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { mount } from '@vue/test-utils'
import DegradationBanner from './DegradationBanner.vue'

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  route: { path: '/ops/summary' },
  app: null as unknown as {
    degradation: { sources: Record<string, number> }
    activeDegradationSources: string[]
    isDegraded: boolean
    pruneDegradationSources: ReturnType<typeof vi.fn>
  },
}))

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push }),
}))
vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({ canOpenPath: () => true }),
}))
vi.mock('@/stores/app', () => ({
  useAppStore: () => mocks.app,
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))

describe('DegradationBanner', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mocks.push.mockReset()
    mocks.route.path = '/ops/summary'
    mocks.app = reactive({
      degradation: { sources: {} as Record<string, number> },
      get activeDegradationSources() {
        return Object.keys(this.degradation.sources)
      },
      get isDegraded() {
        return Object.keys(this.degradation.sources).length > 0
      },
      pruneDegradationSources: vi.fn(),
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('在旧降级源 15 秒自动收起后，新增其它降级源时会重新弹出横幅', async () => {
    mocks.app.degradation.sources = { trigger: Date.now() }
    const wrapper = mount(DegradationBanner, {
      global: {
        stubs: {
          ElIcon: { template: '<i><slot /></i>' },
          ElButton: {
            emits: ['click'],
            template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
          },
          AutoDismissBannerActions: { template: '<div><slot /></div>' },
        },
      },
    })

    expect(wrapper.find('.degradation-banner').exists()).toBe(true)

    vi.advanceTimersByTime(15_000)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.degradation-banner').exists()).toBe(false)

    // 新增第二个降级源时重新显示
    mocks.app.degradation.sources = { ...mocks.app.degradation.sources, orchestrator: Date.now() }
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.degradation-banner').exists()).toBe(true)
    expect(wrapper.findAll('.degradation-banner__chip')).toHaveLength(2)

    // 点击「查看服务状态」跳转至 /system/status
    await wrapper.find('.degradation-banner__status-link').trigger('click')
    expect(mocks.push).toHaveBeenCalledWith('/system/status')
  })

  it('移动端路由下点击「查看服务状态」留在 /m/system/status', async () => {
    mocks.route.path = '/m/ops/summary'
    mocks.app.degradation.sources = { trigger: Date.now() }
    const wrapper = mount(DegradationBanner, {
      global: {
        stubs: {
          ElIcon: { template: '<i><slot /></i>' },
          ElButton: {
            emits: ['click'],
            template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
          },
          AutoDismissBannerActions: { template: '<div><slot /></div>' },
        },
      },
    })

    await wrapper.find('.degradation-banner__status-link').trigger('click')
    expect(mocks.push).toHaveBeenCalledWith('/m/system/status')
  })
})
