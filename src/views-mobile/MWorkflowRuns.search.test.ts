// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import { triggerMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
import MWorkflowRuns from './MWorkflowRuns.vue'

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  currentRoute: { value: { path: '/m/workflows', query: {} as Record<string, string> } },
  focus: vi.fn(),
  reset: vi.fn(),
  definitions: vi.fn(),
  workflowRuns: vi.fn(),
}))
vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: mocks.push,
    replace: mocks.replace,
    currentRoute: mocks.currentRoute,
  }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => ({ tenantId: 'tenant-a' }) }))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({ canWriteSystem: ref(false) }),
}))
vi.mock('@/composables/useWriteAvailability', () => ({
  useWriteAvailability: () => ({ writesFrozen: ref(false) }),
}))
vi.mock('@/composables/useTenantReload', () => ({ useTenantReload: vi.fn() }))
vi.mock('@/composables/useInfiniteList', () => ({
  useInfiniteList: () => ({
    rows: ref([]),
    total: ref(0),
    hasMore: ref(false),
    loading: ref(false),
    error: ref(undefined),
    loadMore: vi.fn(),
    reset: mocks.reset,
  }),
}))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref({}) }),
}))
vi.mock('@/composables/useEnumLabel', () => ({
  useEnumLabel: () => ({
    resolveEnumLabel: (_group: string, value?: string | null) => value ?? '—',
  }),
}))
vi.mock('@/api/instance', () => ({
  instanceApi: { workflowRuns: mocks.workflowRuns, workflowRunDetail: vi.fn() },
}))
vi.mock('@/api/workflowQueries', () => ({ queryWorkflowDefinitions: mocks.definitions }))
vi.mock('@/api/workflowRuns', () => ({
  pauseWorkflowRun: vi.fn(),
  resumeWorkflowRun: vi.fn(),
  terminateWorkflowRun: vi.fn(),
}))
vi.mock('@/layout-mobile/MActionSheet', () => ({ confirmActionSheet: vi.fn() }))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))

const MSearchBarStub = defineComponent({
  name: 'MSearchBar',
  props: ['modelValue'],
  emits: ['update:modelValue', 'search'],
  setup(props, { expose, emit }) {
    expose({ focus: mocks.focus })
    return () =>
      h('input', {
        class: 'search-stub',
        value: props.modelValue,
        onInput: (event: Event) =>
          emit('update:modelValue', (event.target as HTMLInputElement).value),
      })
  },
})

enableAutoUnmount(afterEach)
beforeEach(() => {
  mocks.push.mockReset()
  mocks.replace.mockReset()
  mocks.currentRoute.value = { path: '/m/workflows', query: {} }
  mocks.focus.mockReset()
  mocks.reset.mockReset().mockResolvedValue(undefined)
  mocks.definitions.mockReset().mockResolvedValue([])
  mocks.workflowRuns.mockReset().mockResolvedValue({ records: [], total: 0 })
})

describe('移动工作流运行搜索', () => {
  it('顶栏开关聚焦搜索框，关闭保留关键词并释放输入框', async () => {
    const wrapper = shallowMount(MWorkflowRuns, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          MSearchBar: MSearchBarStub,
        },
      },
    })
    await flushPromises()
    expect(wrapper.find('.search-stub').exists()).toBe(false)

    triggerMobileTopSearch()
    await flushPromises()
    expect(mocks.focus).toHaveBeenCalledOnce()
    const input = wrapper.get('.search-stub')
    await input.setValue('trace-abc')

    triggerMobileTopSearch()
    await flushPromises()
    expect(wrapper.find('.search-stub').exists()).toBe(false)

    triggerMobileTopSearch()
    await flushPromises()
    expect((wrapper.get('.search-stub').element as HTMLInputElement).value).toBe('trace-abc')
  })

  it('显式非页签状态过滤不高亮全部页签并展示状态指示条', async () => {
    mocks.currentRoute.value = { path: '/m/workflows', query: { status: 'SUCCESS' } }
    const wrapper = shallowMount(MWorkflowRuns, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          MSearchBar: MSearchBarStub,
        },
      },
    })
    await flushPromises()
    const activeTabs = wrapper.findAll('.m-tab--active')
    expect(activeTabs).toHaveLength(0)
    expect(wrapper.find('.m-filter-chip').text()).toContain('SUCCESS')
  })

  it('修改搜索条件同步写入 URL，避免刷新丢失筛选条件', async () => {
    mocks.currentRoute.value = { path: '/m/workflows', query: { workflowCode: 'WF_OLD' } }
    const wrapper = shallowMount(MWorkflowRuns, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          MSearchBar: MSearchBarStub,
        },
      },
    })
    await flushPromises()
    const input = wrapper.get('.search-stub')
    await input.setValue('WF_NEW')
    wrapper.findComponent(MSearchBarStub).vm.$emit('search', 'WF_NEW')
    await flushPromises()
    expect(mocks.replace).toHaveBeenCalledWith({
      path: '/m/workflows',
      query: { workflowCode: 'WF_NEW' },
    })
  })

  it('清除显式非页签状态筛选后同步剥离 URL，模拟刷新不再恢复旧状态（FE-IA-1228-01）', async () => {
    mocks.currentRoute.value = {
      path: '/m/workflows',
      query: { status: 'SUCCESS', workflowCode: 'WF_DEMO' },
    }
    mocks.replace.mockImplementation(({ query }: { query: Record<string, string> }) => {
      mocks.currentRoute.value = { path: '/m/workflows', query }
      return Promise.resolve()
    })

    const wrapper = shallowMount(MWorkflowRuns, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          MSearchBar: MSearchBarStub,
        },
      },
    })
    await flushPromises()
    expect(wrapper.find('.m-filter-chip').exists()).toBe(true)

    await wrapper.get('.m-filter-chip__clear').trigger('click')
    await flushPromises()
    expect(mocks.currentRoute.value.query.status).toBeUndefined()
    expect(mocks.currentRoute.value.query.runStatus).toBeUndefined()
    wrapper.unmount()

    const refreshed = shallowMount(MWorkflowRuns, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          MSearchBar: MSearchBarStub,
        },
      },
    })
    await flushPromises()
    expect(refreshed.find('.m-filter-chip').exists()).toBe(false)
    expect(refreshed.findAll('.m-tab--active')).toHaveLength(1)
  })
})
