// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref, computed } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import JobDefinitionList from './JobDefinitionList.vue'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: 'tenant-a' },
  list: vi.fn(),
  getMetaEnums: vi.fn(),
  getMetaQueues: vi.fn(),
  workerGroups: null as unknown as ReturnType<typeof ref<Array<{ value: string; label: string }>>>,
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ userInfo: { username: 'operator', userId: 'u-1' } }),
}))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({}) }))
vi.mock('@/api/job', () => ({
  jobApi: {
    listDefinitionsPaged: mocks.list,
  },
}))
vi.mock('@/api/meta', () => ({
  getMetaEnums: mocks.getMetaEnums,
  getMetaQueues: mocks.getMetaQueues,
}))
vi.mock('@/api/instance', () => ({
  instanceApi: { list: vi.fn().mockResolvedValue({ records: [] }) },
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({
    canMutateConfig: computed(() => true),
    canManageSystem: computed(() => true),
    canWriteSystem: computed(() => true),
  }),
}))
vi.mock('@/composables/useEnumLabel', () => ({
  useEnumLabel: () => ({ resolveEnumLabel: (_group: string, value: string) => value }),
}))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref({}) }),
  useMetaWorkerGroupsQuery: () => ({ data: mocks.workerGroups }),
}))
vi.mock('@/composables/useDirtyForm', () => ({
  useDirtyForm: () => ({
    markPristine: vi.fn(),
    confirmDiscard: vi.fn().mockResolvedValue(true),
    isDirty: ref(false),
  }),
}))
vi.mock('@/composables/useDrawerAutoClose', () => ({ useDrawerAutoClose: vi.fn() }))
vi.mock('@/composables/useCreateSuccess', () => ({ showCreateSuccess: vi.fn() }))

const ProTableStub = {
  name: 'ProTable',
  props: ['data', 'total', 'loading', 'error'],
  setup() {
    return () => null
  },
}

function jobRow(tenantId: string) {
  return {
    id: tenantId === 'tenant-a' ? 1 : 2,
    tenantId,
    jobCode: `JOB-${tenantId}`,
    jobName: tenantId,
    jobType: 'IMPORT',
    enabled: true,
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

enableAutoUnmount(afterEach)

beforeEach(() => {
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.list.mockReset()
  mocks.getMetaEnums.mockReset().mockResolvedValue({})
  mocks.getMetaQueues.mockReset().mockResolvedValue([])
  mocks.workerGroups = ref<Array<{ value: string; label: string }>>([])
})

describe('JobDefinitionList 租户切换', () => {
  it('切租户清空旧租户行并按当前租户重新请求，旧响应迟到不覆盖', async () => {
    const lateA = deferred<{ records: ReturnType<typeof jobRow>[]; total: number }>()
    const lateB = deferred<{ records: ReturnType<typeof jobRow>[]; total: number }>()
    mocks.list.mockImplementation((params: { tenantId: string }) =>
      params.tenantId === 'tenant-a' ? lateA.promise : lateB.promise,
    )
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const wrapper = shallowMount(JobDefinitionList, {
      global: {
        plugins: [[VueQueryPlugin, { queryClient }]],
        stubs: {
          PageContainer: { template: '<div><slot /></div>' },
          SectionCard: { template: '<div><slot /></div>' },
          ProTable: ProTableStub,
        },
      },
    })
    await flushPromises()
    expect(mocks.list).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', pageNo: 1, pageSize: 15 }),
    )
    const table = () => wrapper.findComponent(ProTableStub)
    lateA.resolve({ records: [jobRow('tenant-a')], total: 1 })
    await flushPromises()
    expect(table().props('data')).toEqual([expect.objectContaining({ tenantId: 'tenant-a' })])

    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(table().props('data')).toEqual([])
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 'tenant-b', pageNo: 1, pageSize: 15 }),
    )
    lateB.resolve({ records: [jobRow('tenant-b')], total: 1 })
    await flushPromises()
    expect(table().props('data')).toEqual([expect.objectContaining({ tenantId: 'tenant-b' })])
  })

  it('工作组筛选下拉合并跨页元数据与当前页数据并支持自定义输入（FE-IA-1228-01）', async () => {
    mocks.workerGroups.value = [
      { value: 'wg-meta-page2', label: 'wg-meta-page2' },
      { value: 'wg-shared', label: 'wg-shared' },
    ]
    mocks.list.mockResolvedValue({
      records: [{ ...jobRow('tenant-a'), workerGroup: 'wg-page1' }],
      total: 30,
    })
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const wrapper = shallowMount(JobDefinitionList, {
      global: {
        plugins: [[VueQueryPlugin, { queryClient }]],
        stubs: {
          PageContainer: { template: '<div><slot /></div>' },
          SectionCard: { template: '<div><slot /></div>' },
          ListPageQueryBar: { template: '<div><slot /></div>' },
          ElFormItem: { template: '<div><slot /></div>' },
          ElSelect: {
            name: 'ElSelect',
            props: ['modelValue', 'allowCreate', 'filterable'],
            template: '<div class="el-select-stub"><slot /></div>',
          },
          ElOption: {
            name: 'ElOption',
            props: ['value', 'label'],
            template: '<span class="el-option-stub">{{ value }}</span>',
          },
          ProTable: {
            name: 'ProTable',
            props: ['data', 'total', 'loading', 'error'],
            template: '<div><slot name="query" /></div>',
          },
        },
      },
    })
    await flushPromises()
    const filterSelect = wrapper.findComponent({ name: 'ElSelect' })
    expect(filterSelect.props('allowCreate')).not.toBeUndefined()
    const optionValues = filterSelect
      .findAllComponents({ name: 'ElOption' })
      .map((opt) => opt.props('value'))
    expect(optionValues).toEqual(['wg-meta-page2', 'wg-shared', 'wg-page1'])
  })

  it('无租户时禁用查询不陷入无限骨架屏，不发起列表请求并展示选租户空态', async () => {
    mocks.tenant.tenantId = ''
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const wrapper = shallowMount(JobDefinitionList, {
      global: {
        plugins: [[VueQueryPlugin, { queryClient }]],
        stubs: {
          PageContainer: { template: '<div><slot /></div>' },
          SectionCard: { template: '<div><slot /></div>' },
          EmptyState: {
            props: ['description'],
            template: '<div class="empty-state-stub">{{ description }}</div>',
          },
          ProTable: ProTableStub,
        },
      },
    })
    await flushPromises()

    expect(mocks.list).not.toHaveBeenCalled()
    expect(wrapper.findComponent(ProTableStub).exists()).toBe(false)
    expect(wrapper.get('.empty-state-stub').text()).toBe('apiError.selectTenantFirst')

    // 选中租户后立即触发查询并切回正常表格态
    mocks.list.mockResolvedValueOnce({ records: [jobRow('tenant-a')], total: 1 })
    mocks.tenant.tenantId = 'tenant-a'
    await flushPromises()
    expect(mocks.list).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', pageNo: 1, pageSize: 15 }),
    )
    expect(wrapper.find('.empty-state-stub').exists()).toBe(false)
    expect(wrapper.findComponent(ProTableStub).props('loading')).toBe(false)
    expect(wrapper.findComponent(ProTableStub).props('data')).toEqual([
      expect.objectContaining({ tenantId: 'tenant-a' }),
    ])
  })
})
