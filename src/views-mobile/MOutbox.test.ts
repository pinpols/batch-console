// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import { reactive } from 'vue'
import { ElMessage } from 'element-plus'
import { triggerMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
import MOutbox from './MOutbox.vue'

interface OutboxRow {
  id: number
  outboxEventId: number
  tenantId: string
  retryStatus: string
  eventType: string
  retryCount?: number
  retryPolicy?: string | null
  eventKey?: string
}

const mocks = vi.hoisted(() => ({
  tenant: null as unknown as { tenantId: string },
  permission: null as unknown as { allowed: boolean },
  currentRoute: { value: { path: '/m/outbox', query: {} as Record<string, string> } },
  replace: vi.fn(),
  queryPage: vi.fn(),
  republish: vi.fn(),
  translations: {} as Record<string, string>,
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('vue-router', () => ({
  useRouter: () => ({
    currentRoute: mocks.currentRoute,
    replace: mocks.replace,
  }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string) => mocks.translations[key] ?? key,
    te: (key: string) => key in mocks.translations,
  }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}))
vi.mock('@/composables/useAutoRefresh', () => ({ useAutoRefresh: vi.fn() }))
vi.mock('@/composables/usePermission', async () => {
  const { computed } = await import('vue')
  return { usePermission: () => ({ canMutateConfig: computed(() => mocks.permission.allowed) }) }
})
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: { value: {} } }),
}))
vi.mock('@/api/observabilityQueries', () => ({ queryOutboxRetriesPage: mocks.queryPage }))
vi.mock('@/layout-mobile/MActionSheet', () => ({
  confirmActionSheet: vi.fn().mockResolvedValue('confirm'),
}))
vi.mock('@/api/ops', () => ({ republishOutbox: mocks.republish }))

function mockDataset(items: OutboxRow[], totalOverride?: number) {
  mocks.queryPage.mockImplementation(
    (
      _tenantId: string,
      pageNo: number,
      pageSize: number,
      filters?: { retryStatus?: string; retryStatuses?: string; keyword?: string },
    ) => {
      let matched = items
      if (filters?.retryStatuses) {
        const wanted = new Set(filters.retryStatuses.split(','))
        matched = matched.filter((r) => wanted.has(r.retryStatus))
      } else if (filters?.retryStatus) {
        matched = matched.filter((r) => r.retryStatus === filters.retryStatus)
      }
      if (filters?.keyword) {
        const kw = filters.keyword.toLowerCase()
        matched = matched.filter((r) =>
          `${r.id} ${r.eventType} ${r.eventKey ?? ''}`.toLowerCase().includes(kw),
        )
      }
      const start = (pageNo - 1) * pageSize
      return Promise.resolve({
        items: matched.slice(start, start + pageSize),
        total: totalOverride ?? matched.length,
      })
    },
  )
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.permission = reactive({ allowed: true })
  mocks.currentRoute.value = { path: '/m/outbox', query: {} }
  mocks.replace.mockImplementation(({ query }: { query: Record<string, string> }) => {
    mocks.currentRoute.value = { path: '/m/outbox', query }
    return Promise.resolve()
  })
  mocks.translations = {}
  mockDataset([
    { id: 7, outboxEventId: 42, tenantId: 'tenant-a', retryStatus: 'FAILED', eventType: 'test' },
  ])
  mocks.republish
    .mockReset()
    .mockResolvedValue({ tenantId: 'tenant-a', requestedCount: 1, resetCount: 1 })
})

function render() {
  return shallowMount(MOutbox, {
    global: {
      stubs: {
        MPullRefresh: { template: '<div><slot /></div>' },
        MSearchBar: {
          props: ['modelValue'],
          emits: ['update:modelValue', 'search'],
          template:
            '<input type="search" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
          methods: { focus() {} },
        },
        MEmptyState: false,
      },
    },
  })
}

describe('移动 Outbox 服务端分页与重投', () => {
  it('查询失败时显示重试而不是空结果，重试成功后展示事件', async () => {
    mocks.queryPage
      .mockReset()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({
        items: [
          {
            id: 7,
            outboxEventId: 42,
            tenantId: 'tenant-a',
            retryStatus: 'FAILED',
            eventType: 'restored-event',
          },
        ],
        total: 1,
      })
    const wrapper = render()
    await flushPromises()
    expect(wrapper.find('.m-empty-state').text()).not.toContain('mobile.outbox.empty')
    expect(wrapper.find('[role="alert"]').text()).toContain('mobile.common.loadFail')
    expect(wrapper.find('.m-page__subtitle').exists()).toBe(false)
    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('restored-event')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('按重试状态与策略字典展示名称', async () => {
    mocks.translations = {
      'enum.retryScheduleStatus.FAILED': '失败',
      'enum.retryPolicy.EXPONENTIAL': '指数退避',
    }
    mockDataset([
      {
        id: 7,
        outboxEventId: 42,
        tenantId: 'tenant-a',
        retryStatus: 'FAILED',
        retryPolicy: 'EXPONENTIAL',
        eventType: 'test',
      },
    ])
    const wrapper = render()
    await flushPromises()
    expect(wrapper.text()).toContain('失败')
    expect(wrapper.text()).toContain('指数退避')
  })

  it('没有重试策略时只显示重试次数', async () => {
    mockDataset([
      {
        id: 7,
        outboxEventId: 42,
        tenantId: 'tenant-a',
        retryStatus: 'FAILED',
        retryCount: 3,
        retryPolicy: null,
        eventType: 'test',
      },
    ])
    const wrapper = render()
    await flushPromises()
    expect(wrapper.find('.m-outbox-retries').text()).toContain('mobile.outbox.retryCount 3')
    expect(wrapper.find('.m-outbox-retries').text()).not.toContain('·')
  })

  it('耗尽状态的重试记录可进入重投', async () => {
    mockDataset([
      {
        id: 7,
        outboxEventId: 42,
        tenantId: 'tenant-a',
        retryStatus: 'EXHAUSTED',
        eventType: 'test',
      },
    ])
    const wrapper = render()
    await flushPromises()
    await wrapper.get('[data-filter="giveup"]').trigger('click')
    await flushPromises()
    const button = wrapper.find('[data-track="outbox.republish"]')
    expect(button.exists()).toBe(true)
    await button.trigger('click')
    await flushPromises()
    expect(mocks.republish).toHaveBeenCalledWith('tenant-a', [42])
  })

  it.each([
    ['pending', 'WAITING'],
    ['published', 'SUCCESS'],
  ])('%s 筛选展示重试日志 %s 状态', async (filter, status) => {
    mockDataset([
      {
        id: 7,
        outboxEventId: 42,
        tenantId: 'tenant-a',
        retryStatus: status,
        eventType: 'matched-event',
      },
    ])
    const wrapper = render()
    await flushPromises()
    await wrapper.get(`[data-filter="${filter}"]`).trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('matched-event')
    expect(wrapper.find('[data-track="outbox.republish"]').exists()).toBe(false)
  })

  it('使用事件 ID 而不是重试日志 ID', async () => {
    const wrapper = render()
    await flushPromises()
    await wrapper.find('[data-track="outbox.republish"]').trigger('click')
    await flushPromises()
    expect(mocks.republish).toHaveBeenCalledWith('tenant-a', [42])
  })

  it('服务端未重置事件时不报告成功', async () => {
    mocks.republish.mockResolvedValueOnce({
      tenantId: 'tenant-a',
      requestedCount: 1,
      resetCount: 0,
    })
    const wrapper = render()
    await flushPromises()
    await wrapper.find('[data-track="outbox.republish"]').trigger('click')
    await flushPromises()
    expect(ElMessage.success).not.toHaveBeenCalled()
    expect(ElMessage.warning).toHaveBeenCalled()
  })

  it('切换租户后旧请求不能覆盖新租户的事件', async () => {
    let finishOld!: (value: { items: OutboxRow[]; total: number }) => void
    mocks.queryPage.mockImplementation((tenantId: string, _pageNo: number, pageSize: number) => {
      if (pageSize === 1) return Promise.resolve({ items: [], total: 1 })
      if (tenantId === 'tenant-a') {
        return new Promise((resolve) => {
          finishOld = resolve
        })
      }
      return Promise.resolve({
        items: [
          {
            id: 8,
            outboxEventId: 43,
            tenantId: 'tenant-b',
            retryStatus: 'FAILED',
            eventType: 'new-event',
          },
        ],
        total: 1,
      })
    })
    const wrapper = render()
    await flushPromises()
    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    finishOld({
      items: [
        {
          id: 7,
          outboxEventId: 42,
          tenantId: 'tenant-a',
          retryStatus: 'FAILED',
          eventType: 'old-event',
        },
      ],
      total: 1,
    })
    await flushPromises()
    expect(wrapper.text()).toContain('new-event')
    expect(wrapper.text()).not.toContain('old-event')
  })

  it('没有写权限时不展示重投入口', async () => {
    mocks.permission.allowed = false
    const wrapper = render()
    await flushPromises()
    expect(wrapper.find('[data-track="outbox.republish"]').exists()).toBe(false)
  })

  it('切换租户后不显示旧租户重投结果', async () => {
    let finish!: (value: { tenantId: string; requestedCount: number; resetCount: number }) => void
    mocks.republish.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const wrapper = render()
    await flushPromises()
    await wrapper.find('[data-track="outbox.republish"]').trigger('click')
    mocks.tenant.tenantId = 'tenant-b'
    finish({ tenantId: 'tenant-a', requestedCount: 1, resetCount: 1 })
    await flushPromises()
    expect(ElMessage.success).not.toHaveBeenCalled()
    expect(ElMessage.warning).not.toHaveBeenCalled()
  })

  it('4,001 条重试记录服务端多状态分页且支持加载下一页，无 4,000 行截断（FE-IA-1228-01）', async () => {
    mocks.currentRoute.value = { path: '/m/outbox', query: { status: 'FAILED,EXHAUSTED' } }
    mocks.queryPage.mockImplementation(
      (_tenant: string, pageNo: number, pageSize: number, filters?: Record<string, unknown>) => {
        if (pageSize === 1) return Promise.resolve({ items: [], total: 4001 })
        if (pageNo === 1) {
          return Promise.resolve({
            items: [
              {
                id: 1,
                outboxEventId: 1001,
                tenantId: 'tenant-a',
                retryStatus: 'FAILED',
                eventType: 'page-1-event',
              },
            ],
            total: 4001,
          })
        }
        return Promise.resolve({
          items: [
            {
              id: 4001,
              outboxEventId: 5001,
              tenantId: 'tenant-a',
              retryStatus: 'EXHAUSTED',
              eventType: `page-${pageNo}-${String(filters?.retryStatuses ?? '')}`,
            },
          ],
          total: 4001,
        })
      },
    )

    const wrapper = render()
    await flushPromises()
    expect(mocks.queryPage).toHaveBeenCalledWith('tenant-a', 1, 15, {
      retryStatuses: 'FAILED,EXHAUSTED',
    })
    expect(wrapper.text()).toContain('page-1-event')

    await wrapper.get('.m-load-more button').trigger('click')
    await flushPromises()
    expect(mocks.queryPage).toHaveBeenCalledWith('tenant-a', 2, 15, {
      retryStatuses: 'FAILED,EXHAUSTED',
    })
    expect(wrapper.text()).toContain('page-2-FAILED,EXHAUSTED')
  })

  it('清除显式筛选后写回 status=ALL 到 URL，刷新重挂不再恢复旧多状态或退回仅失败（FE-IA-1228-01）', async () => {
    mocks.currentRoute.value = { path: '/m/outbox', query: { status: 'FAILED,EXHAUSTED' } }
    const wrapper = render()
    await flushPromises()
    expect(wrapper.find('.m-filter-chip').exists()).toBe(true)

    await wrapper.get('.m-filter-chip__clear').trigger('click')
    await flushPromises()
    expect(mocks.currentRoute.value.query).toEqual({ status: 'ALL' })
    wrapper.unmount()

    // 模拟浏览器刷新（沿用被 router.replace 更新后的 URL 重挂组件）
    const refreshed = render()
    await flushPromises()
    expect(refreshed.find('.m-filter-chip').exists()).toBe(false)
    expect(refreshed.get('[data-filter="all"]').classes()).toContain('m-tab--active')
    expect(mocks.queryPage).toHaveBeenCalledWith('tenant-a', 1, 15, {})
  })

  it('单个非页签状态深链 ?status=RUNNING 保留显式筛选并传给服务端，不静默回退为全部（FE-IA-1228-01）', async () => {
    mocks.currentRoute.value = { path: '/m/outbox', query: { status: 'RUNNING' } }
    mockDataset([
      {
        id: 11,
        outboxEventId: 91,
        tenantId: 'tenant-a',
        retryStatus: 'RUNNING',
        eventType: 'run-evt',
      },
      {
        id: 12,
        outboxEventId: 92,
        tenantId: 'tenant-a',
        retryStatus: 'FAILED',
        eventType: 'fail-evt',
      },
    ])
    const wrapper = render()
    await flushPromises()
    expect(wrapper.find('.m-filter-chip').exists()).toBe(true)
    expect(wrapper.find('.m-filter-chip').text()).toContain('RUNNING')
    expect(mocks.queryPage).toHaveBeenCalledWith('tenant-a', 1, 15, { retryStatus: 'RUNNING' })
    expect(wrapper.text()).toContain('run-evt')
    expect(wrapper.text()).not.toContain('fail-evt')
  })

  it('清除含关键词的筛选只触发一次刷新，不在 250ms 防抖后重复请求', async () => {
    vi.useFakeTimers()
    try {
      mocks.currentRoute.value = { path: '/m/outbox', query: { status: 'FAILED,EXHAUSTED' } }
      const wrapper = render()
      await flushPromises()
      triggerMobileTopSearch()
      await flushPromises()
      const input = wrapper.get('input[type="search"]')
      await input.setValue('nonexistent-evt-123')
      await vi.advanceTimersByTimeAsync(250)
      await flushPromises()
      // 命中空态后点击「清除筛选」(clearOutboxFilters)，内部 setKeywordSilently('') 不应再排 250ms 防抖
      mocks.queryPage.mockClear()
      await wrapper.get('.m-empty-state button').trigger('click')
      await flushPromises()
      const mainCallsImmediately = mocks.queryPage.mock.calls.filter(([, , size]) => size !== 1)
      expect(mainCallsImmediately).toHaveLength(1)
      expect(mainCallsImmediately[0]).toEqual(['tenant-a', 1, 15, {}])

      await vi.advanceTimersByTimeAsync(350)
      await flushPromises()
      const mainCallsAfterDebounce = mocks.queryPage.mock.calls.filter(([, , size]) => size !== 1)
      expect(mainCallsAfterDebounce).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('离页后取消未触发的搜索防抖定时器，且切换租户清空旧关键词与多状态筛选', async () => {
    vi.useFakeTimers()
    try {
      mocks.currentRoute.value = { path: '/m/outbox', query: { status: 'FAILED,EXHAUSTED' } }
      const wrapper = render()
      await flushPromises()
      triggerMobileTopSearch()
      await flushPromises()
      const input = wrapper.get('input[type="search"]')
      await input.setValue('stale-kw')

      // 切换租户应同步清空关键词与显式多状态，避免带入新租户
      mocks.queryPage.mockClear()
      mocks.tenant.tenantId = 'tenant-b'
      await flushPromises()
      const tenantBMainCalls = mocks.queryPage.mock.calls.filter(([, , size]) => size !== 1)
      expect(tenantBMainCalls.at(-1)).toEqual(['tenant-b', 1, 15, {}])

      // 再次输入后在防抖触发前卸载，不应在卸载后发请求
      await input.setValue('after-unmount')
      mocks.queryPage.mockClear()
      wrapper.unmount()
      await vi.advanceTimersByTimeAsync(350)
      await flushPromises()
      expect(mocks.queryPage).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
})
