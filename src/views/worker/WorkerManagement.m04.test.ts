// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import WorkerManagement from './WorkerManagement.vue'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: 'tenant-a' },
  route: { path: '/workers/management', query: {} as Record<string, unknown> },
  replace: vi.fn(),
  push: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({
    push: mocks.push,
    replace: mocks.replace,
    resolve: () => ({ matched: [], name: 'ok', meta: {}, path: '' }),
  }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ writesFrozen: false }) }))
vi.mock('@/stores/permission', () => ({
  usePermissionStore: () => ({
    hasBackendMenuAccess: () => true,
    canAccessRole: () => true,
  }),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    profileLoaded: true,
    isLoggedIn: true,
    userInfo: { username: 'admin' },
    hasPermission: () => true,
  }),
}))
vi.mock('@tanstack/vue-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@/composables/queries/useWorkers', () => ({
  useWorkers: () => ({
    data: computed(() => [
      { workerCode: 'OLD_CODE', workerGroup: 'g1', status: 'OFFLINE', capabilities: [] },
      { workerCode: 'W_ONLINE', workerGroup: 'g2', status: 'ONLINE', capabilities: [] },
    ]),
    isPending: ref(false),
    isFetching: ref(false),
    error: ref(null),
    refetch: vi.fn().mockResolvedValue({}),
  }),
}))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref({}) }),
  useMetaWorkerGroupsQuery: () => ({ data: ref([]) }),
}))
vi.mock('@/composables/useSseAutoReload', () => ({
  useSseAutoReload: () => ({
    status: ref('live'),
    lastRefreshedAt: ref(null),
    markRefreshed: vi.fn(),
  }),
}))
vi.mock('@/api/workers', () => ({
  drainWorker: vi.fn(),
  forceWorkerOffline: vi.fn(),
  takeoverWorker: vi.fn(),
  warmupWorker: vi.fn(),
  listWorkerClaimedTasks: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/api/fileChannelsQuery', () => ({ queryFileChannels: vi.fn().mockResolvedValue([]) }))
vi.mock('@/api/meta', () => ({ getMetaEnums: vi.fn().mockResolvedValue({}) }))

enableAutoUnmount(afterEach)

describe('WorkerManagement M04 筛选与 URL 一致性', () => {
  beforeEach(() => {
    mocks.tenant = reactive({ tenantId: 'tenant-a' })
    mocks.route = reactive({
      path: '/workers/management',
      query: { workerCode: 'OLD_CODE', status: 'OFFLINE' } as Record<string, unknown>,
    })
    mocks.replace.mockReset()
    mocks.push.mockReset()
  })

  it('从带筛选的 Worker 页离开再通过无筛选菜单返回时清空残留输入，保持与 URL 等价', async () => {
    const wrapper = shallowMount(WorkerManagement)
    await flushPromises()

    const vm = wrapper.vm as unknown as {
      workerFilters: { keyword: string; status: string; workerGroup: string }
      activeTab: string
    }
    expect(vm.workerFilters.keyword).toBe('OLD_CODE')
    expect(vm.workerFilters.status).toBe('OFFLINE')

    // 模拟离开至事件投递页，再从侧栏进入无筛选的 /workers/management?tab=workers
    mocks.route.path = '/observability/outbox'
    mocks.route.query = { tab: 'events' }
    await flushPromises()

    mocks.route.path = '/workers/management'
    mocks.route.query = { tab: 'workers' }
    await flushPromises()

    expect(vm.workerFilters.keyword).toBe('')
    expect(vm.workerFilters.status).toBe('')
    expect(vm.workerFilters.workerGroup).toBe('')
  })

  it('切换到非 workers 页签时清理地址中的旧列表筛选，切换租户时同步清除筛选', async () => {
    const wrapper = shallowMount(WorkerManagement)
    await flushPromises()

    const vm = wrapper.vm as unknown as {
      workerFilters: { keyword: string; status: string; workerGroup: string }
      activeTab: string
    }
    vm.activeTab = 'fingerprints'
    await flushPromises()
    expect(mocks.replace).toHaveBeenCalledWith({
      query: { tab: 'fingerprints' },
    })

    // 切回 workers 并重新填入筛选，然后切租户，原租户筛选必须清空
    mocks.route.query = { tab: 'workers', workerCode: 'OLD_CODE', status: 'OFFLINE' }
    await flushPromises()
    expect(vm.workerFilters.keyword).toBe('OLD_CODE')

    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(vm.workerFilters.keyword).toBe('')
    expect(vm.workerFilters.status).toBe('')
  })
})
