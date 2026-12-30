// @vitest-environment jsdom
import { defineComponent, h, KeepAlive, reactive, ref } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia } from 'pinia'
import { i18n } from '@/locales'

const tenantState = reactive({
  tenantId: 'tenant-a',
  revision: 1,
  tenantSwitching: false,
  tenantSwitchError: null as string | null,
})

const mocks = vi.hoisted(() => ({
  listInstances: vi.fn(),
  listDefinitionsPaged: vi.fn(),
}))

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => tenantState }))
vi.mock('@/api/instance', () => ({
  instanceApi: {
    list: (...args: unknown[]) => mocks.listInstances(...args),
  },
}))
vi.mock('@/api/job', () => ({
  jobApi: {
    listDefinitionsPaged: (...args: unknown[]) => mocks.listDefinitionsPaged(...args),
  },
}))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref({}) }),
}))
vi.mock('@/composables/useSseAutoReload', () => ({
  useSseAutoReload: () => ({
    status: ref('live'),
    lastRefreshedAt: ref(null),
    markRefreshed: vi.fn(),
  }),
}))

import JobInstanceList from './JobInstanceList.vue'

enableAutoUnmount(afterEach)

const DetailStub = defineComponent({
  name: 'DetailStub',
  setup() {
    return () => h('div', { class: 'detail-stub' }, 'detail')
  },
})

describe('JobInstanceList KeepAlive cross-day rerun route sync (FE-IA-1228-01)', () => {
  beforeEach(() => {
    tenantState.tenantId = 'tenant-a'
    tenantState.revision = 1
    tenantState.tenantSwitching = false
    tenantState.tenantSwitchError = null
    mocks.listInstances.mockReset().mockResolvedValue({ records: [], total: 0 })
    mocks.listDefinitionsPaged.mockReset().mockResolvedValue({ records: [], total: 0 })
  })

  it('从跨日重跑回执跳回缓存的作业实例列表时同步 exactJobCode、bizDate 并清空默认近 7 天 startDate/endDate', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/monitor/job-instances', component: JobInstanceList },
        { path: '/monitor/job-instances/:id', component: DetailStub },
      ],
    })

    const AppShell = defineComponent({
      setup() {
        return () =>
          h(RouterView, null, {
            default: ({ Component, route }: { Component: unknown; route: { path: string } }) =>
              h(KeepAlive, null, Component ? [h(Component as never, { key: route.path })] : []),
          })
      },
    })

    await router.push('/monitor/job-instances')
    await router.isReady()

    mount(AppShell, {
      global: {
        plugins: [createPinia(), i18n, router],
        stubs: {
          PageContainer: { template: '<div><slot /></div>' },
          BulkActionBar: true,
          OpsListToolbar: true,
          SavedFiltersMenu: true,
          ExportCenterLink: true,
          ProTable: { template: '<div><slot name="query" /></div>' },
          ListPageQueryBar: { template: '<div><slot /></div>' },
          ActiveFilterBar: true,
          DateRangePresetPicker: true,
          TraceIdInput: true,
          ElTabs: { template: '<div><slot /></div>' },
          ElTabPane: { template: '<div><slot /></div>' },
          ElFormItem: { template: '<div><slot /></div>' },
          ElSelect: { template: '<select />' },
          ElOption: { template: '<option />' },
          ElSwitch: { template: '<input type="checkbox" />' },
          ElButton: { template: '<button><slot /></button>' },
        },
      },
    })

    await flushPromises()
    // 进入详情页（列表页进入 KeepAlive 失活态）
    await router.push('/monitor/job-instances/101')
    await flushPromises()

    mocks.listInstances.mockClear()
    // 跨日重跑回执点「查看该业务日记录」跳回列表
    await router.push({
      path: '/monitor/job-instances',
      query: { exactJobCode: 'JOB_CROSS_DAY', bizDate: '2026-05-10', range: 'all' },
    })
    await flushPromises()

    const listCalls = mocks.listInstances.mock.calls.filter(([q]) => q.pageSize !== 1)
    expect(listCalls.length).toBeGreaterThanOrEqual(1)
    expect(listCalls.at(-1)?.[0]).toEqual(
      expect.objectContaining({
        tenantId: 'tenant-a',
        jobCode: '',
        exactJobCode: 'JOB_CROSS_DAY',
        bizDate: '2026-05-10',
        startDate: '',
        endDate: '',
        page: 1,
      }),
    )

    // 从 exactJobCode=JOB_CROSS_DAY 跳至普通深链 jobCode=JOB_CROSS_DAY 时，必须清空残留 exactJobCode
    mocks.listInstances.mockClear()
    await router.push({
      path: '/monitor/job-instances',
      query: { jobCode: 'JOB_CROSS_DAY' },
    })
    await flushPromises()
    const fuzzyCalls = mocks.listInstances.mock.calls.filter(([q]) => q.pageSize !== 1)
    expect(fuzzyCalls.length).toBeGreaterThanOrEqual(1)
    expect(fuzzyCalls.at(-1)?.[0]).toEqual(
      expect.objectContaining({
        tenantId: 'tenant-a',
        jobCode: 'JOB_CROSS_DAY',
        exactJobCode: '',
      }),
    )
  })
})
