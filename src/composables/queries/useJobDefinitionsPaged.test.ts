// @vitest-environment jsdom
import { defineComponent, reactive, ref } from 'vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useJobDefinitionsPaged } from './useJobDefinitionsPaged'

const mocks = vi.hoisted(() => ({
  tenant: {
    tenantId: 'tenant-a',
    tenantSwitching: false,
    tenantSwitchError: null as string | null,
  },
  listDefinitionsPaged: vi.fn(),
  fetchAllPageItems: vi.fn(),
}))

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/api/job', () => ({
  jobApi: { listDefinitionsPaged: mocks.listDefinitionsPaged },
}))
vi.mock('@/api/adapters', () => ({
  fetchAllPageItems: mocks.fetchAllPageItems,
}))

enableAutoUnmount(afterEach)

describe('useJobDefinitionsPaged (FE-IA-1228-01)', () => {
  beforeEach(() => {
    mocks.tenant = reactive({
      tenantId: 'tenant-a',
      tenantSwitching: false,
      tenantSwitchError: null,
    })
    mocks.listDefinitionsPaged.mockReset().mockResolvedValue({
      records: [
        {
          id: 5001,
          jobCode: 'JOB_5001',
          jobName: '清算核心',
          workerGroup: 'wg-fin',
          queueCode: 'q-fin',
        },
      ],
      total: 5001,
      page: 334,
      pageSize: 15,
    })
    mocks.fetchAllPageItems.mockReset()
  })

  it('将 jobName / workerGroup / queueCode 全部直传服务端分页，绝不回退全量 fetchAllPageItems', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const page = ref(334)
    const pageSize = ref(15)
    const jobName = ref<string | undefined>('  清算核心  ')
    const workerGroup = ref<string | undefined>(' wg-fin ')
    const queueCode = ref<string | undefined>(' q-fin ')

    let queryResult!: ReturnType<typeof useJobDefinitionsPaged>
    const Harness = defineComponent({
      setup() {
        queryResult = useJobDefinitionsPaged({
          page,
          pageSize,
          jobName,
          workerGroup,
          queueCode,
        })
        return () => null
      },
    })

    mount(Harness, {
      global: { plugins: [[VueQueryPlugin, { queryClient }]] },
    })
    await flushPromises()

    expect(mocks.fetchAllPageItems).not.toHaveBeenCalled()
    expect(mocks.listDefinitionsPaged).toHaveBeenCalledTimes(1)
    expect(mocks.listDefinitionsPaged).toHaveBeenCalledWith({
      tenantId: 'tenant-a',
      pageNo: 334,
      pageSize: 15,
      jobName: '清算核心',
      workerGroup: 'wg-fin',
      queueCode: 'q-fin',
    })
    expect(queryResult.data.value?.total).toBe(5001)
    expect(queryResult.data.value?.records[0]?.id).toBe(5001)
  })
})
