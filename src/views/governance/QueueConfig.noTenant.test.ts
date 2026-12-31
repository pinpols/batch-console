// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import QueueConfig from './QueueConfig.vue'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: '', revision: 1, tenantSwitching: false, tenantSwitchError: null },
  route: {
    path: '/governance/queues',
    query: {} as Record<string, string>,
    meta: { mode: 'queues' as 'queues' | 'windows' | 'calendars' },
  },
  listQueues: vi.fn(),
  listBatchWindows: vi.fn(),
  listCalendars: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({ canAccess: () => true, canWriteSystem: ref(true) }),
}))
vi.mock('@/api/governance', () => ({
  governanceApi: {
    listQueues: mocks.listQueues,
    listBatchWindows: mocks.listBatchWindows,
    listCalendars: mocks.listCalendars,
  },
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}))

const pass = { template: '<div><slot /></div>' }

function mountQueueConfig() {
  return shallowMount(QueueConfig, {
    global: {
      directives: { loading: () => {} },
      stubs: {
        PageContainer: pass,
        SectionCard: pass,
        ElTabs: pass,
        ElTabPane: pass,
        ElButton: {
          props: ['disabled'],
          template: '<button :disabled="disabled"><slot /></button>',
        },
        ElAlert: {
          props: ['title'],
          template: '<div class="governance-load-error" role="alert">{{ title }}<slot /></div>',
        },
        EmptyState: {
          props: ['description'],
          template: '<div class="empty-state-stub">{{ description }}</div>',
        },
      },
    },
  })
}

enableAutoUnmount(afterEach)

beforeEach(() => {
  mocks.tenant = reactive({
    tenantId: '',
    revision: 1,
    tenantSwitching: false,
    tenantSwitchError: null,
  })
  mocks.route = reactive({
    path: '/governance/queues',
    query: {},
    meta: { mode: 'queues' as 'queues' | 'windows' | 'calendars' },
  })
  mocks.listQueues.mockReset().mockResolvedValue([])
  mocks.listBatchWindows.mockReset().mockResolvedValue([])
  mocks.listCalendars.mockReset().mockResolvedValue([])
})

describe('QueueConfig 无租户态守卫（零误请求与零红错横幅）', () => {
  it.each(['queues', 'windows', 'calendars'] as const)(
    '无租户进入 %s 页签不发请求、不展示红错横幅，展示统一选租户空态并禁用新建按钮',
    async (mode) => {
      mocks.route.path = `/governance/${mode}`
      mocks.route.meta = { mode }
      const wrapper = mountQueueConfig()
      await flushPromises()

      expect(mocks.listQueues).not.toHaveBeenCalled()
      expect(mocks.listBatchWindows).not.toHaveBeenCalled()
      expect(mocks.listCalendars).not.toHaveBeenCalled()
      expect(wrapper.find('.governance-load-error').exists()).toBe(false)
      expect(wrapper.get('.empty-state-stub').text()).toBe('apiError.selectTenantFirst')
      expect(wrapper.get('.hub-tabs-shell__actions button').attributes('disabled')).toBeDefined()
    },
  )

  it('无租户时跨三个治理子页切换并触发刷新/重试仍零请求、零红错', async () => {
    const wrapper = mountQueueConfig()
    await flushPromises()

    mocks.route.path = '/governance/windows'
    mocks.route.meta = { mode: 'windows' }
    await flushPromises()

    mocks.route.path = '/governance/calendars'
    mocks.route.meta = { mode: 'calendars' }
    await flushPromises()

    const vm = wrapper.vm as unknown as {
      load: () => Promise<void>
      loadActiveTab: (force?: boolean) => Promise<void>
    }
    await vm.load()
    await vm.loadActiveTab(true)
    await flushPromises()

    expect(mocks.listQueues).not.toHaveBeenCalled()
    expect(mocks.listBatchWindows).not.toHaveBeenCalled()
    expect(mocks.listCalendars).not.toHaveBeenCalled()
    expect(wrapper.find('.governance-load-error').exists()).toBe(false)
    expect(wrapper.get('.empty-state-stub').text()).toBe('apiError.selectTenantFirst')
  })

  it('已有加载失败红错时清空租户立即清理错误态，切回有效租户后恢复拉取', async () => {
    mocks.tenant.tenantId = 'tenant-a'
    mocks.listQueues.mockRejectedValueOnce(new Error('500'))
    const wrapper = mountQueueConfig()
    await flushPromises()
    expect(wrapper.find('.governance-load-error').exists()).toBe(true)

    mocks.tenant.tenantId = ''
    mocks.tenant.revision += 1
    await flushPromises()
    expect(wrapper.find('.governance-load-error').exists()).toBe(false)
    expect(wrapper.get('.empty-state-stub').text()).toBe('apiError.selectTenantFirst')

    mocks.listQueues.mockResolvedValueOnce([{ id: 1, queueCode: 'Q1', enabled: true }])
    mocks.tenant.tenantId = 'tenant-b'
    mocks.tenant.revision += 1
    await flushPromises()
    expect(mocks.listQueues).toHaveBeenLastCalledWith('tenant-b')
    expect(wrapper.find('.governance-load-error').exists()).toBe(false)
    expect(wrapper.find('.empty-state-stub').exists()).toBe(false)
  })
})
