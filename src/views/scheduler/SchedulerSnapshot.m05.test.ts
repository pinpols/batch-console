// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { reactive } from 'vue'
import zhCN from '@/locales/zh-CN'
import SchedulerSnapshot from './SchedulerSnapshot.vue'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: 'ta' },
  route: { path: '/scheduler/snapshot', query: {} as Record<string, unknown> },
  replace: vi.fn(),
  push: vi.fn(),
  profileLoaded: true,
  roles: [] as string[],
  openPaths: [] as string[],
  getSnapshot: vi.fn(),
  getHistory: vi.fn(),
  getStatus: vi.fn(),
}))

vi.mock('pinia', async (original) => ({
  ...(await original<typeof import('pinia')>()),
  getActivePinia: () => ({}),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    get profileLoaded() {
      return mocks.profileLoaded
    },
  }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({
    push: mocks.push,
    replace: mocks.replace,
    resolve: () => ({ matched: [], name: 'ok', meta: {} }),
  }),
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({
    canManageSystem: { value: mocks.roles.includes('ROLE_ADMIN') },
    hasPermission: (role: string) => mocks.roles.includes(role),
  }),
}))
vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({
    canOpenPath: (path: string) => mocks.openPaths.includes(path),
  }),
}))
vi.mock('@/composables/useWriteAvailability', () => ({
  useWriteAvailability: () => ({ writesFrozen: { value: false } }),
}))
vi.mock('@/composables/useResponsive', () => ({
  useResponsive: () => ({ isMobile: { value: false }, isDesktop: { value: true } }),
}))
vi.mock('@/api/scheduler', () => ({
  getSchedulerSnapshot: mocks.getSnapshot,
  getSchedulerSnapshotHistory: mocks.getHistory,
  getSchedulerStatus: mocks.getStatus,
  pauseAllSchedulers: vi.fn(),
  resumeAllSchedulers: vi.fn(),
}))

enableAutoUnmount(afterEach)

function mountSnapshot() {
  return mount(SchedulerSnapshot, {
    global: {
      plugins: [createI18n({ legacy: false, locale: 'zh-CN', messages: { 'zh-CN': zhCN } })],
      stubs: {
        PageContainer: { template: '<div><slot /></div>' },
        SectionCard: { template: '<section class="section-card-stub"><slot /></section>' },
        EmptyState: {
          props: ['variant', 'title', 'description'],
          template:
            '<div class="empty-state-stub" :data-variant="variant"><h3>{{ title }}</h3><p>{{ description }}</p><slot name="action" /></div>',
        },
        ElSkeleton: true,
        ElAlert: true,
        ElButton: {
          emits: ['click'],
          template: '<button @click="$emit(\'click\')"><slot /></button>',
        },
        ElTabs: { template: '<div class="tabs-stub"><slot /></div>' },
        ElTabPane: {
          props: ['name'],
          template: '<div class="tab-pane-stub" :data-name="name"><slot name="label" /></div>',
        },
        ElTag: true,
        ElTable: true,
        ElTableColumn: true,
        CopyableText: true,
        CopyButton: true,
        FreshnessBadge: true,
        ExportCenterLink: true,
        JumpLinkChip: true,
        TablePagerBar: true,
        StatusTag: true,
        DatetimeColumn: true,
        SchedulerQueueTable: { template: '<div data-test="queue-table-rendered" />' },
        DependencyWaitPanel: { template: '<div data-test="waits-panel-rendered" />' },
        TriggerList: { template: '<div data-test="triggers-panel-rendered" />' },
      },
    },
  })
}

describe('SchedulerSnapshot M05 无权深链阻断与 M04 术语统一', () => {
  beforeEach(() => {
    mocks.tenant = reactive({ tenantId: 'ta' })
    mocks.route = reactive({ path: '/scheduler/snapshot', query: {} as Record<string, unknown> })
    mocks.replace.mockReset()
    mocks.push.mockReset()
    mocks.profileLoaded = true
    mocks.roles = ['ROLE_TENANT_USER']
    mocks.openPaths = ['/scheduler/snapshot']
    mocks.getSnapshot.mockReset().mockResolvedValue({
      generatedAt: '2026-12-30T10:00:00Z',
      tenantId: 'ta',
      policies: [],
      queues: [{ queueCode: 'Q1' }],
      workers: [],
    })
    mocks.getHistory.mockReset().mockResolvedValue([])
    mocks.getStatus.mockReset().mockResolvedValue({ status: 'RUNNING' })
  })

  it('无权角色直达 ?tab=triggers 时展示权限阻断提示，禁止静默渲染资源队列，点击入口才切回并同步地址', async () => {
    mocks.route.query = { tab: 'triggers' }
    const wrapper = mountSnapshot()
    await flushPromises()

    expect(wrapper.find('#snapshot-blocked-guard').exists()).toBe(true)
    expect(wrapper.get('.empty-state-stub').attributes('data-variant')).toBe('no-permission')
    expect(wrapper.text()).toContain('无权访问「触发器」')
    // 核心 M05 断言：严禁静默渲染资源队列或触发器列表
    expect(wrapper.find('[data-test="queue-table-rendered"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="triggers-panel-rendered"]').exists()).toBe(false)
    expect(mocks.replace).not.toHaveBeenCalled()

    // 用户显式点击「进入调度概览」后清除阻断，渲染队列负载并同步地址为 tab=queues
    const enterBtn = wrapper.findAll('button').find((b) => b.text().includes('进入调度概览'))!
    await enterBtn.trigger('click')
    await flushPromises()

    expect(wrapper.find('#snapshot-blocked-guard').exists()).toBe(false)
    expect(wrapper.find('[data-test="queue-table-rendered"]').exists()).toBe(true)
    expect(mocks.replace).toHaveBeenCalledWith({
      query: { tab: 'queues' },
    })
  })

  it('权限资料尚未加载完成时不误判无权、不擦除 ?tab=triggers 深链', async () => {
    mocks.profileLoaded = false
    mocks.openPaths = []
    mocks.route.query = { tab: 'triggers' }

    const wrapper = mountSnapshot()
    await flushPromises()

    expect(wrapper.find('#snapshot-blocked-guard').exists()).toBe(false)
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it('M04 术语统一：只读快照页签使用「生效配额」「队列负载」，不混用维护态「配额策略」「资源队列」', async () => {
    const wrapper = mountSnapshot()
    await flushPromises()

    const tabLabels = wrapper.findAll('.tab-pane-stub').map((el) => el.text())
    expect(tabLabels.some((text) => text.includes('生效配额'))).toBe(true)
    expect(tabLabels.some((text) => text.includes('队列负载'))).toBe(true)
    expect(tabLabels.some((text) => text.includes('配额策略'))).toBe(false)
    expect(tabLabels.some((text) => text.includes('资源队列'))).toBe(false)
  })
})
