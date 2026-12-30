// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, reactive, ref, computed } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import WorkflowDefinitionList from './WorkflowDefinitionList.vue'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: 'tenant-a' },
  listDefinitions: vi.fn(),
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
vi.mock('@/api/workflow', () => ({
  workflowApi: {
    listDefinitions: mocks.listDefinitions,
  },
}))
vi.mock('@/api/instance', () => ({
  instanceApi: { list: vi.fn().mockResolvedValue({ records: [] }) },
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({ canMutateConfig: computed(() => true), canAccess: () => true }),
}))
vi.mock('@/composables/useResponsive', () => ({ useResponsive: () => ({ isMobile: ref(false) }) }))
vi.mock('@/composables/useEnumLabel', () => ({
  useEnumLabel: () => ({ resolveEnumLabel: (_group: string, value: string) => value }),
}))
vi.mock('@/composables/useSseAutoReload', () => ({
  useSseAutoReload: () => ({
    markRefreshed: vi.fn(),
    status: ref('connected'),
    lastRefreshedAt: ref(null),
  }),
}))
vi.mock('@/composables/useDrawerAutoClose', () => ({ useDrawerAutoClose: vi.fn() }))
vi.mock('@/composables/useDangerConfirm', () => ({
  confirmDanger: vi.fn().mockResolvedValue(true),
}))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref({}) }),
}))

function workflowRow(tenantId: string) {
  return {
    id: tenantId === 'tenant-a' ? 1 : 2,
    tenantId,
    workflowCode: `WF-${tenantId}`,
    workflowName: tenantId,
    workflowType: 'DAG',
    enabled: true,
    version: 1,
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const ProTableStub = {
  name: 'ProTable',
  props: ['data', 'total', 'loading', 'error'],
  setup() {
    return () => h('div', { class: 'pro-table-stub' })
  },
}

enableAutoUnmount(afterEach)

beforeEach(() => {
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.listDefinitions.mockReset()
})

describe('WorkflowDefinitionList 租户切换', () => {
  it('切租户立即清空旧行并按新租户重新请求，旧响应迟到不覆盖', async () => {
    const lateA = deferred<{ records: ReturnType<typeof workflowRow>[]; total: number }>()
    const lateB = deferred<{ records: ReturnType<typeof workflowRow>[]; total: number }>()
    mocks.listDefinitions
      .mockImplementationOnce(() => lateA.promise)
      .mockImplementationOnce(() => lateB.promise)
    const wrapper = shallowMount(WorkflowDefinitionList, {
      global: { renderStubDefaultSlot: true, stubs: { teleport: true, ProTable: ProTableStub } },
    })
    expect(mocks.listDefinitions).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a' }),
    )
    const table = wrapper.findComponent(ProTableStub)
    lateA.resolve({ records: [workflowRow('tenant-a')], total: 1 })
    await flushPromises()
    expect(table.props('data')).toEqual([expect.objectContaining({ tenantId: 'tenant-a' })])

    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(wrapper.findComponent(ProTableStub).props('data')).toEqual([])
    expect(mocks.listDefinitions).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 'tenant-b' }),
    )
    lateB.resolve({ records: [workflowRow('tenant-b')], total: 1 })
    await flushPromises()
    expect(wrapper.findComponent(ProTableStub).props('data')).toEqual([
      expect.objectContaining({ tenantId: 'tenant-b' }),
    ])
  })

  it('切租户后在途旧租户响应迟到不写回新租户列表', async () => {
    const lateA = deferred<{ records: ReturnType<typeof workflowRow>[]; total: number }>()
    const lateB = deferred<{ records: ReturnType<typeof workflowRow>[]; total: number }>()
    mocks.listDefinitions
      .mockImplementationOnce(() => lateA.promise)
      .mockImplementationOnce(() => lateB.promise)
    const wrapper = shallowMount(WorkflowDefinitionList, {
      global: { renderStubDefaultSlot: true, stubs: { teleport: true, ProTable: ProTableStub } },
    })
    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(mocks.listDefinitions).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 'tenant-b' }),
    )
    lateA.resolve({ records: [workflowRow('tenant-a')], total: 1 })
    await flushPromises()
    expect(wrapper.findComponent(ProTableStub).props('data')).toEqual([])
    lateB.resolve({ records: [workflowRow('tenant-b')], total: 1 })
    await flushPromises()
    expect(wrapper.findComponent(ProTableStub).props('data')).toEqual([
      expect.objectContaining({ tenantId: 'tenant-b' }),
    ])
  })

  it('方案 B：隐藏未开启定时的内部托管单作业壳，但保留普通工作流与存量已定时单作业兼容展示', async () => {
    mocks.listDefinitions.mockResolvedValueOnce({
      records: [
        { ...workflowRow('tenant-a'), id: 1, workflowCode: 'WF_USER_COMPOSED' },
        {
          ...workflowRow('tenant-a'),
          id: 2,
          workflowCode: 'JOB-WF-10',
          singleJobDefinitionId: 10,
          scheduleType: 'MANUAL',
          triggerMode: 'MANUAL',
        },
        {
          ...workflowRow('tenant-a'),
          id: 3,
          workflowCode: 'WF-SCHEDULED-LEGACY',
          singleJobDefinitionId: 11,
          scheduleType: 'CRON',
          triggerMode: 'SCHEDULED',
          scheduleExpr: '0 0 2 * * *',
          scheduleEnabled: true,
        },
      ],
      total: 3,
    })
    const wrapper = shallowMount(WorkflowDefinitionList, {
      global: { renderStubDefaultSlot: true, stubs: { teleport: true, ProTable: ProTableStub } },
    })
    await flushPromises()
    const visibleCodes = (
      wrapper.findComponent(ProTableStub).props('data') as Array<{ workflowCode: string }>
    ).map((r) => r.workflowCode)
    expect(visibleCodes).toEqual(['WF_USER_COMPOSED', 'WF-SCHEDULED-LEGACY'])
  })

  it('20,001 条工作流定义走服务端 excludeSystemShell=true 单次分页，不触发 20 页客户端扫描截断（FE-IA-1228-01）', async () => {
    mocks.listDefinitions.mockResolvedValueOnce({
      records: [
        {
          ...workflowRow('tenant-a'),
          id: 20001,
          workflowCode: 'WF_20001',
          workflowName: '第 20001 条用户工作流',
        },
      ],
      total: 20001,
      page: 1,
      pageSize: 15,
    })

    const wrapper = shallowMount(WorkflowDefinitionList, {
      global: { renderStubDefaultSlot: true, stubs: { teleport: true, ProTable: ProTableStub } },
    })
    await flushPromises()

    expect(mocks.listDefinitions).toHaveBeenCalledTimes(1)
    expect(mocks.listDefinitions).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-a',
        excludeSystemShell: true,
        page: 1,
        pageSize: 15,
      }),
    )
    const table = wrapper.findComponent(ProTableStub)
    expect(table.props('total')).toBe(20001)
    expect(table.props('data')).toEqual([
      expect.objectContaining({ id: 20001, workflowCode: 'WF_20001' }),
    ])
  })
})
