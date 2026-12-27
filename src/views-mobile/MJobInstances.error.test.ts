// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import { reactive } from 'vue'
import { triggerMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
import MJobInstances from './MJobInstances.vue'

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  tenant: null as unknown as { tenantId: string },
  intersect: null as null | (() => void),
  route: null as unknown as { path: string; query: Record<string, string> },
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/api/instance', () => ({ instanceApi: { list: mocks.list } }))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: { value: {} } }),
}))
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { error: vi.fn(), success: vi.fn() },
}))

enableAutoUnmount(afterEach)
beforeEach(() => {
  mocks.list.mockReset()
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.route = reactive({ path: '/m/jobs', query: {} })
  mocks.intersect = null
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        mocks.intersect = () =>
          callback(
            [{ isIntersecting: true } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          )
      }
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => vi.unstubAllGlobals())

function render() {
  return shallowMount(MJobInstances, {
    global: {
      stubs: {
        MPullRefresh: { template: '<div><slot /></div>' },
        MSearchBar: { template: '<input />', methods: { focus() {} } },
        MEmptyState: {
          props: ['title', 'tone', 'primaryActionLabel'],
          emits: ['primary'],
          template:
            '<div :role="tone === \'error\' ? \'alert\' : \'status\'"><span>{{ title }}</span><button v-if="primaryActionLabel" type="button" @click="$emit(\'primary\')">{{ primaryActionLabel }}</button></div>',
        },
      },
    },
  })
}

describe('移动作业列表加载', () => {
  it('首次查询失败提供重试，不显示空列表', async () => {
    mocks.list
      .mockRejectedValueOnce(new Error('network error'))
      .mockResolvedValueOnce({ records: [], total: 0, hasMore: false })
    const wrapper = render()
    await flushPromises()
    expect(wrapper.text()).toContain('mobile.common.loadFail')
    expect(wrapper.text()).not.toContain('mobile.jobs.empty')
    await wrapper.get('.m-load-error button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('mobile.jobs.empty')
  })

  it('SLA 查询失败时保留筛选提示，不显示零条结果', async () => {
    mocks.route.query.slaBreached = '1'
    mocks.list.mockRejectedValueOnce(new Error('network error'))
    const wrapper = render()
    await flushPromises()
    expect(wrapper.get('.m-filter-chip').text()).toContain('mobile.jobs.slaFilterActive')
    expect(wrapper.text()).not.toContain('mobile.jobs.slaFilterChip')
    expect(wrapper.text()).not.toContain('mobile.jobs.slaEmpty')
  })

  it('翻页失败保留已加载作业，并重试同一游标', async () => {
    let pageCalls = 0
    mocks.list.mockImplementation((query) => {
      if (query.pageSize === 1) {
        return Promise.resolve({ records: [], total: 2, hasMore: false })
      }
      pageCalls += 1
      if (pageCalls === 1) {
        return Promise.resolve({
          records: [{ id: 1, jobCode: 'FIRST' }],
          total: 2,
          hasMore: true,
          nextCursor: 'next-a',
        })
      }
      if (pageCalls === 2) {
        return Promise.reject(new Error('network error'))
      }
      return Promise.resolve({ records: [{ id: 2, jobCode: 'SECOND' }], total: 2, hasMore: false })
    })
    const wrapper = render()
    await flushPromises()
    await wrapper.get('.m-load-more button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('FIRST')
    expect(wrapper.text()).toContain('mobile.common.loadFail')
    await wrapper.get('.m-load-more button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('SECOND')
    const pagedCalls = mocks.list.mock.calls.filter(([q]) => q.pageSize !== 1)
    expect(pagedCalls[2][0].cursor).toBe('next-a')
  })

  it('在 4 个状态筛选胶囊上标注对应数量徽章', async () => {
    mocks.list.mockImplementation((query) => {
      if (query.pageSize === 1) {
        const totals: Record<string, number> = { '': 120, RUNNING: 2, FAILED: 1, SUCCESS: 117 }
        return Promise.resolve({
          records: [],
          total: totals[query.instanceStatus ?? ''] ?? 0,
          hasMore: false,
        })
      }
      return Promise.resolve({ records: [{ id: 1, jobCode: 'JOB_A' }], total: 120, hasMore: false })
    })
    const wrapper = render()
    await flushPromises()
    const badges = wrapper.findAll('.m-tab__badge').map((node) => node.text())
    expect(badges).toEqual(['2', '1', '99+', '99+'])
  })

  it('切换租户后迟到的旧查询不能覆盖新列表', async () => {
    let finishOld!: (value: {
      records: { id: number; jobCode: string }[]
      total: number
      hasMore: boolean
    }) => void
    mocks.list.mockImplementation((query) =>
      query.tenantId === 'tenant-a'
        ? new Promise((resolve) => {
            finishOld = resolve
          })
        : Promise.resolve({ records: [{ id: 2, jobCode: 'CURRENT' }], total: 1, hasMore: false }),
    )
    const wrapper = render()
    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    finishOld({ records: [{ id: 1, jobCode: 'OLD' }], total: 1, hasMore: false })
    await flushPromises()
    expect(wrapper.text()).toContain('CURRENT')
    expect(wrapper.text()).not.toContain('OLD')
  })

  it('切换状态后迟到的上一筛选分页不能追加到新列表', async () => {
    let finishMore!: (value: {
      records: { id: number; jobCode: string }[]
      total: number
      hasMore: boolean
    }) => void
    mocks.list.mockImplementation((query) => {
      if (query.cursor)
        return new Promise((resolve) => {
          finishMore = resolve
        })
      if (query.instanceStatus === 'FAILED')
        return Promise.resolve({
          records: [{ id: 3, jobCode: 'FAILED_JOB' }],
          total: 1,
          hasMore: false,
        })
      return Promise.resolve({
        records: [{ id: 1, jobCode: 'FIRST' }],
        total: 2,
        hasMore: true,
        nextCursor: 'next-a',
      })
    })
    const wrapper = render()
    await flushPromises()
    await wrapper.get('.m-load-more button').trigger('click')
    await wrapper.get('[role="tab"]:nth-child(2)').trigger('click')
    await flushPromises()
    finishMore({ records: [{ id: 2, jobCode: 'OLD_PAGE' }], total: 2, hasMore: false })
    await flushPromises()
    expect(wrapper.text()).toContain('FAILED_JOB')
    expect(wrapper.text()).not.toContain('OLD_PAGE')
  })

  it('实例号完整与部分输入均交由服务端 instanceNo 精确筛选', async () => {
    vi.useFakeTimers()
    try {
      mocks.list.mockImplementation((query: { pageSize?: number; instanceNo?: string }) => {
        if (query.pageSize === 1) return Promise.resolve({ records: [], total: 0, hasMore: false })
        return Promise.resolve({
          records: query.instanceNo
            ? [{ id: 1, jobCode: 'JOB_A', instanceNo: query.instanceNo, instanceStatus: 'SUCCESS' }]
            : [],
          total: query.instanceNo ? 1 : 0,
          hasMore: false,
        })
      })
      const wrapper = shallowMount(MJobInstances, {
        global: {
          stubs: {
            MPullRefresh: { template: '<div><slot /></div>' },
            MSearchBar: {
              props: ['modelValue'],
              emits: ['update:modelValue'],
              template:
                '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
              methods: { focus() {} },
            },
          },
        },
      })
      await flushPromises()
      triggerMobileTopSearch()
      await flushPromises()
      const full = 'inst-20261203T140009Z-4800de13be2c4b90'
      await wrapper.get('input').setValue(full)
      await vi.advanceTimersByTimeAsync(250)
      await flushPromises()
      expect(mocks.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ instanceNo: full, page: 1, pageSize: 50 }),
      )
      await wrapper.get('input').setValue('inst-20261203')
      await vi.advanceTimersByTimeAsync(250)
      await flushPromises()
      expect(mocks.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ instanceNo: 'inst-20261203', page: 1, pageSize: 50 }),
      )
      expect(wrapper.text()).toContain('inst-20261203')
    } finally {
      vi.useRealTimers()
    }
  })

  it('清空筛选时同步清空 startDate/endDate，恢复展示历史记录（M01）', async () => {
    mocks.list.mockImplementation((params: { startDate?: string; endDate?: string }) => {
      if (params.startDate) {
        return Promise.resolve({ records: [], total: 0, hasMore: false })
      }
      return Promise.resolve({
        records: [
          {
            id: 99,
            jobCode: 'HIST_JOB',
            instanceNo: 'inst-hist-99',
            instanceStatus: 'FAILED',
            failureClass: 'INFRA_TIMEOUT',
            resultSummary: 'worker timeout',
          },
        ],
        total: 1,
        hasMore: false,
      })
    })
    const wrapper = render()
    await flushPromises()
    triggerMobileTopSearch()
    await flushPromises()
    const todayBtn = wrapper
      .findAll('.m-quick-filter')
      .find((btn) => btn.text().includes('mobile.jobs.timeToday'))
    expect(todayBtn).toBeDefined()
    await todayBtn!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).not.toContain('HIST_JOB')

    // 点击空状态清除筛选后，不应携带残留 startDate/endDate，并恢复展示历史失败记录及其失败原因（M03）
    const clearBtn = wrapper.get('[role="status"] button')
    await clearBtn.trigger('click')
    await flushPromises()

    const lastCall = mocks.list.mock.calls.at(-1)?.[0]
    expect(lastCall?.startDate).toBe('')
    expect(lastCall?.endDate).toBe('')
    expect(wrapper.text()).toContain('HIST_JOB')
    expect(wrapper.text()).toContain('worker timeout')
  })
})
