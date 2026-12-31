// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia } from 'pinia'
import { reactive } from 'vue'
import zhCN from '@/locales/zh-CN'
import SchedulerSnapshot from './SchedulerSnapshot.vue'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: 'ta' },
  getSnapshot: vi.fn(),
  getHistory: vi.fn(),
  getStatus: vi.fn(),
}))

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {}, path: '/scheduler/snapshot' }),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    resolve: () => ({ matched: [], name: 'ok', meta: {} }),
  }),
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({
    canManageSystem: { value: false },
    hasPermission: () => true,
  }),
}))
vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({
    canOpenPath: () => true,
  }),
}))
vi.mock('@/composables/useWriteAvailability', () => ({
  useWriteAvailability: () => ({ writesFrozen: { value: false } }),
}))
vi.mock('@/composables/useResponsive', () => ({
  useResponsive: () => ({ isMobile: { value: false } }),
}))
vi.mock('@/composables/useCopy', () => ({
  useCopy: () => ({ copy: vi.fn() }),
}))
vi.mock('@/api/scheduler', () => ({
  getSchedulerSnapshot: mocks.getSnapshot,
  getSchedulerSnapshotHistory: mocks.getHistory,
  getSchedulerStatus: mocks.getStatus,
  pauseAllSchedulers: vi.fn(),
  resumeAllSchedulers: vi.fn(),
}))

enableAutoUnmount(afterEach)

beforeEach(() => {
  mocks.tenant = reactive({ tenantId: 'ta' })
  mocks.getSnapshot.mockReset()
  mocks.getHistory.mockReset()
  mocks.getStatus.mockReset()
})

function mountSnapshot() {
  return mount(SchedulerSnapshot, {
    global: {
      plugins: [
        createPinia(),
        createI18n({ legacy: false, locale: 'zh-CN', messages: { 'zh-CN': zhCN } }),
      ],
      stubs: {
        PageContainer: { template: '<div><slot /></div>' },
        SectionCard: { template: '<div class="section-card-stub"><slot /></div>' },
        EmptyState: {
          props: ['variant', 'title', 'description'],
          template:
            '<div class="empty-state-stub" :data-variant="variant">{{ title }}{{ description }}</div>',
        },
        ElSkeleton: { template: '<div class="skeleton-stub" />' },
        ElAlert: true,
        ElButton: { template: '<button><slot /></button>' },
        ElTabs: { template: '<div class="tabs-stub"><slot /></div>' },
        ElTabPane: {
          props: ['name'],
          template: '<div class="tab-pane-stub" :data-name="name"><slot name="label" /></div>',
        },
        ElTag: true,
        ElTable: true,
        ElTableColumn: true,
        CopyableText: true,
        ProPagination: true,
        SchedulerQueueTable: true,
        DependencyWaitPanel: true,
      },
    },
  })
}

describe('SchedulerSnapshot 首屏加载状态（防闪烁）', () => {
  it('首次进入且请求进行中时展示骨架屏，不得闪出服务不可用空态或整页空白', async () => {
    const snapReq = deferred<Record<string, unknown>>()
    const histReq = deferred<unknown[]>()
    const statusReq = deferred<{ status: string }>()
    mocks.getSnapshot.mockReturnValue(snapReq.promise)
    mocks.getHistory.mockReturnValue(histReq.promise)
    mocks.getStatus.mockReturnValue(statusReq.promise)

    const wrapper = mountSnapshot()
    // 首帧及请求进行中：绝不能闪出 service-down 错误空态或底部降级等待面板，必须展示稳定骨架屏
    expect(wrapper.find('.empty-state-stub').exists()).toBe(false)
    expect(wrapper.find('.skeleton-stub').exists()).toBe(true)
    expect(wrapper.find('#snapshot-dependency-waits').exists()).toBe(false)

    snapReq.resolve({
      generatedAt: '2026-12-10T12:00:00Z',
      tenantId: 'ta',
      policies: [],
      queues: [],
      workers: [],
    })
    histReq.resolve([])
    statusReq.resolve({ status: 'RUNNING' })
    await flushPromises()

    expect(wrapper.find('.skeleton-stub').exists()).toBe(false)
    expect(wrapper.find('.empty-state-stub').exists()).toBe(false)
    expect(wrapper.find('.snapshot-workbench').exists()).toBe(true)
  })

  it('仅在快照请求确实失败且无历史快照时展示服务不可用空态', async () => {
    mocks.getSnapshot.mockRejectedValue(new Error('network down'))
    mocks.getHistory.mockRejectedValue(new Error('network down'))
    mocks.getStatus.mockRejectedValue(new Error('network down'))

    const wrapper = mountSnapshot()
    await flushPromises()

    expect(wrapper.find('.skeleton-stub').exists()).toBe(false)
    expect(wrapper.find('.empty-state-stub').attributes('data-variant')).toBe('service-down')
    expect(wrapper.find('#snapshot-dependency-waits').exists()).toBe(true)
  })

  it('无租户时铺满工作区白卡并保留顶部 6 页签导航，零请求、无骨架且居中展示选租户空态', async () => {
    mocks.tenant.tenantId = ''
    const wrapper = mountSnapshot()
    await flushPromises()

    expect(mocks.getSnapshot).not.toHaveBeenCalled()
    expect(mocks.getHistory).not.toHaveBeenCalled()
    expect(mocks.getStatus).not.toHaveBeenCalled()
    expect(wrapper.find('.workspace-card.snapshot-workbench').exists()).toBe(true)
    expect(wrapper.find('.hub-tabs-shell').exists()).toBe(true)
    expect(wrapper.findAll('.tab-pane-stub').map((node) => node.attributes('data-name'))).toEqual([
      'policies',
      'queues',
      'workers',
      'history',
      'waits',
      'triggers',
    ])
    // 未选租户时不展示误导性的 0 计数徽章
    expect(wrapper.find('.pill-tab-count').exists()).toBe(false)
    expect(wrapper.find('.skeleton-stub').exists()).toBe(false)
    expect(wrapper.find('.snapshot-state-panel .empty-state-stub').text()).toContain(
      zhCN.apiError.selectTenantFirst,
    )
  })
})
