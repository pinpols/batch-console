// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import { ElMessage } from 'element-plus'
import OutboxList from './OutboxList.vue'

const mocks = vi.hoisted(() => ({
  stats: vi.fn(),
  page: vi.fn(),
  deliveriesPage: vi.fn(),
  republish: vi.fn(),
  confirm: vi.fn(),
  route: null as unknown as { path: string; query: Record<string, string> },
  replace: vi.fn(),
  state: null as unknown as { tenantId: string; writer: boolean; writesFrozen: boolean },
}))
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ replace: mocks.replace }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.state }))
vi.mock('@/stores/app', () => ({ useAppStore: () => mocks.state }))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    profileLoaded: true,
    userInfo: { username: 'operator' },
    hasPermission: (role: string) => mocks.state.writer && role === 'ROLE_TENANT_ADMIN',
  }),
}))
vi.mock('@/composables/useDangerConfirm', () => ({ confirmDanger: mocks.confirm }))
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
vi.mock('@/api/observabilityQueries', () => ({
  queryOutboxRetriesPage: mocks.page,
  queryOutboxDeliveriesPage: mocks.deliveriesPage,
}))
vi.mock('@/api/ops', () => ({
  getOutboxStats: mocks.stats,
  republishOutbox: mocks.republish,
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}))
enableAutoUnmount(afterEach)
const table = defineComponent({
  name: 'ProTable',
  props: ['data', 'total', 'page'],
  emits: ['selection-change', 'update:page', 'change'],
  setup(props, { emit, slots }) {
    return () =>
      h('section', [
        h('span', { class: 'table-total' }, String(props.total ?? 0)),
        h(
          'button',
          { class: 'select-rows', onClick: () => emit('selection-change', props.data) },
          '选择当前页',
        ),
        h(
          'button',
          {
            class: 'goto-page-267',
            onClick: () => {
              emit('update:page', 267)
              emit('change')
            },
          },
          'page-267',
        ),
        slots.toolbar?.(),
      ])
  },
})
function row(id: number, status = 'FAILED') {
  return { outboxEventId: id, retryStatus: status, eventKey: 'event-' + id }
}
function render() {
  return shallowMount(OutboxList, {
    global: {
      stubs: {
        PageContainer: { template: '<main><slot /></main>' },
        ProTable: table,
        BulkActionBar: { template: '<div><slot :running="false" /></div>' },
        ActiveFilterBar: {
          props: ['items'],
          emits: ['remove'],
          template:
            '<div class="active-filter-bar"><button class="clear-multi-status" @click="$emit(\'remove\', \'retryStatus\')">clear</button></div>',
        },
        ListPageQueryBar: {
          emits: ['search', 'reset', 'refresh'],
          template:
            '<div class="query-bar"><button class="reset-btn" @click="$emit(\'reset\')">reset</button><slot /></div>',
        },
        ElTabs: { template: '<div><slot /></div>' },
        ElTabPane: { template: '<div class="tab-pane"><slot name="label" /></div>' },
        ElButton: { template: '<button><slot /></button>' },
      },
    },
  })
}
async function selectAndSubmit(wrapper: ReturnType<typeof render>) {
  await wrapper.find('.select-rows').trigger('click')
  const button = wrapper
    .findAll('button')
    .find((b) => b.text() === 'observability.outboxBulkRepublish')!
  await button.trigger('click')
}

describe('Outbox 租户上下文与实际重投结果', () => {
  beforeEach(() => {
    mocks.state = reactive({ tenantId: 'tenant-a', writer: true, writesFrozen: false })
    mocks.route = reactive({ path: '/observability/outbox', query: {} as Record<string, string> })
    mocks.stats.mockReset().mockResolvedValue({ statusBreakdown: [] })
    mocks.replace.mockReset()
    mocks.page.mockReset().mockResolvedValue({ items: [row(41)], total: 1 })
    mocks.deliveriesPage.mockReset().mockResolvedValue({ items: [], total: 0 })
    mocks.republish
      .mockReset()
      .mockResolvedValue({ tenantId: 'tenant-a', requestedCount: 1, resetCount: 1 })
    mocks.confirm.mockReset().mockResolvedValue(undefined)
    vi.mocked(ElMessage.success).mockClear()
    vi.mocked(ElMessage.error).mockClear()
  })

  it('事件列表刷新期间切租户，旧统计不能覆盖新租户数据', async () => {
    mocks.route.query.tab = 'events'
    const wrapper = render()
    await flushPromises()
    let finish!: (value: unknown) => void
    mocks.stats.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    wrapper.getComponent({ name: 'OutboxEventsRedeliverPanel' }).vm.$emit('loaded', { total: 1 })
    await flushPromises()
    mocks.state.tenantId = 'tenant-b'
    await flushPromises()
    finish({ statusBreakdown: [{ publishStatus: 'PUBLISHED', count: 45 }] })
    await flushPromises()
    expect(wrapper.get('.ob-stat__value').text()).toBe('0')
  })

  it('事件页签不展示投递记录的导出入口', async () => {
    mocks.route.query.tab = 'events'
    const wrapper = render()
    await flushPromises()
    expect(wrapper.findComponent({ name: 'ExportCenterLink' }).exists()).toBe(false)
  })

  it('危险确认期间切租户，不向新租户提交旧事件', async () => {
    let confirm!: () => void
    mocks.confirm.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        confirm = resolve
      }),
    )
    const wrapper = render()
    await flushPromises()
    await selectAndSubmit(wrapper)
    mocks.state.tenantId = 'tenant-b'
    confirm()
    await flushPromises()
    expect(mocks.republish).not.toHaveBeenCalled()
  })

  it('批量在途时切租户，尚未发出的项停止，已发出的目标始终是原租户', async () => {
    mocks.page.mockResolvedValue({
      items: Array.from({ length: 6 }, (_, i) => row(i + 1)),
      total: 6,
    })
    let finish!: (value: unknown) => void
    const pending = new Promise((resolve) => {
      finish = resolve
    })
    mocks.republish.mockReturnValue(pending)
    const wrapper = render()
    await flushPromises()
    await selectAndSubmit(wrapper)
    await flushPromises()
    expect(mocks.republish).toHaveBeenCalledTimes(4)
    mocks.state.tenantId = 'tenant-b'
    finish({ tenantId: 'tenant-a', requestedCount: 1, resetCount: 1 })
    await flushPromises()
    expect(mocks.republish).toHaveBeenCalledTimes(4)
    expect(mocks.republish.mock.calls.every(([tenant]) => tenant === 'tenant-a')).toBe(true)
  })

  it('旧租户页面响应晚到，不能覆盖新租户结果', async () => {
    let finishOld!: (value: unknown) => void
    mocks.page.mockImplementation((tenant: string) =>
      tenant === 'tenant-a'
        ? new Promise((resolve) => {
            finishOld = resolve
          })
        : Promise.resolve({ items: [row(52)], total: 1 }),
    )
    const wrapper = render()
    await flushPromises()
    mocks.state.tenantId = 'tenant-b'
    await flushPromises()
    finishOld({ items: [row(41)], total: 1 })
    await flushPromises()
    expect(wrapper.findComponent(table).props('data')).toEqual([row(52)])
  })

  it.each([0, 1])('EXHAUSTED 可手动重投，成功数依实际 resetCount=%s 判断', async (resetCount) => {
    mocks.page.mockResolvedValue({ items: [row(41, 'EXHAUSTED')], total: 1 })
    mocks.republish.mockResolvedValue({ tenantId: 'tenant-a', requestedCount: 1, resetCount })
    const wrapper = render()
    await flushPromises()
    await selectAndSubmit(wrapper)
    await flushPromises()
    expect(mocks.republish).toHaveBeenCalledWith('tenant-a', [41])
    expect(ElMessage.success).toHaveBeenCalledTimes(resetCount)
    expect(ElMessage.error).toHaveBeenCalledTimes(1 - resetCount)
  })

  it('EXHAUSTED 重试日志可按关联事件尝试重投', async () => {
    mocks.page.mockResolvedValue({ items: [row(41, 'EXHAUSTED')], total: 1 })
    const wrapper = render()
    await flushPromises()
    await selectAndSubmit(wrapper)
    await flushPromises()
    expect(mocks.republish).toHaveBeenCalledWith('tenant-a', [41])
  })

  it.each(['writer', 'writesFrozen'] as const)(
    '危险确认后复核写权限和维护状态：%s',
    async (field) => {
      let confirm!: () => void
      mocks.confirm.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          confirm = resolve
        }),
      )
      const wrapper = render()
      await flushPromises()
      await selectAndSubmit(wrapper)
      mocks.state[field] = field === 'writesFrozen'
      confirm()
      await flushPromises()
      expect(mocks.republish).not.toHaveBeenCalled()
    },
  )

  it('FAILED 已被并发发布时返回零重置，不能显示重投成功', async () => {
    mocks.republish.mockResolvedValue({ tenantId: 'tenant-a', requestedCount: 1, resetCount: 0 })
    const wrapper = render()
    await flushPromises()
    await selectAndSubmit(wrapper)
    await flushPromises()
    expect(ElMessage.success).not.toHaveBeenCalled()
    expect(ElMessage.error).toHaveBeenCalledOnce()
  })

  it('NEW 状态不作为人工重投目标', async () => {
    mocks.page.mockResolvedValue({ items: [row(41, 'NEW')], total: 1 })
    const wrapper = render()
    await flushPromises()
    await selectAndSubmit(wrapper)
    await flushPromises()
    expect(mocks.republish).not.toHaveBeenCalled()
  })

  it('4,001 条重试记录走服务端多状态与关键字分页：Tab 徽章显示真实总数 4001，第 267 页可定位第 4001 条，清除多状态触发重新请求（FE-IA-1228-01）', async () => {
    mocks.route.query = {
      tab: 'retry',
      status: 'FAILED,EXHAUSTED',
      traceId: 'trace-4001',
    }
    mocks.page.mockImplementation(
      (_tenant: string, pageNo: number, _pageSize: number, filters?: Record<string, unknown>) => {
        if (pageNo === 267) {
          return Promise.resolve({ items: [row(4001, 'EXHAUSTED')], total: 4001 })
        }
        return Promise.resolve({
          items: [row(1, filters?.retryStatuses ? 'FAILED' : 'SUCCESS')],
          total: filters?.retryStatuses ? 4001 : 5000,
        })
      },
    )

    const wrapper = render()
    await flushPromises()

    expect(mocks.page).toHaveBeenLastCalledWith('tenant-a', 1, 15, {
      keyword: 'trace-4001',
      retryStatus: undefined,
      retryStatuses: 'FAILED,EXHAUSTED',
    })
    // Tab 徽章展示真实总数 4001，而不是当前页长度 1
    expect(wrapper.get('.pill-tab-count').text()).toBe('4001')

    // 翻至第 267 页定位第 4,001 条耗尽记录
    await wrapper.get('.goto-page-267').trigger('click')
    await flushPromises()
    expect(mocks.page).toHaveBeenLastCalledWith('tenant-a', 267, 15, {
      keyword: 'trace-4001',
      retryStatus: undefined,
      retryStatuses: 'FAILED,EXHAUSTED',
    })
    expect(wrapper.findComponent(table).props('data')).toEqual([row(4001, 'EXHAUSTED')])

    // 清除多状态筛选必须重查服务端而非仅本地 sliceRetry
    await wrapper.get('.clear-multi-status').trigger('click')
    await flushPromises()
    expect(mocks.page).toHaveBeenLastCalledWith('tenant-a', 1, 15, {
      keyword: 'trace-4001',
      retryStatus: undefined,
      retryStatuses: undefined,
    })
    expect(wrapper.get('.pill-tab-count').text()).toBe('5000')
  })

  it('KeepAlive 跨 tab 导航携带相同 status/traceId 时正确应用到 delivery tab，点击重置同步剥离 URL traceId', async () => {
    mocks.route.query = { tab: 'retry', status: 'FAILED', traceId: 'tr-cross' }
    mocks.replace.mockImplementation(({ query }: { query: Record<string, string> }) => {
      mocks.route.query = { ...query }
      return Promise.resolve()
    })
    const wrapper = render()
    await flushPromises()
    expect(mocks.page).toHaveBeenLastCalledWith('tenant-a', 1, 15, {
      keyword: 'tr-cross',
      retryStatus: 'FAILED',
      retryStatuses: undefined,
    })

    // 切到 delivery tab 且携带相同的 status=FAILED 与 traceId=tr-cross
    mocks.route.query = { tab: 'delivery', status: 'FAILED', traceId: 'tr-cross' }
    await flushPromises()
    expect(mocks.deliveriesPage).toHaveBeenLastCalledWith('tenant-a', 1, 15, {
      keyword: 'tr-cross',
      deliveryStatus: 'FAILED',
      deliveryStatuses: undefined,
    })

    // 点击重置必须同步剥离 URL 上的 status 和 traceId，避免刷新恢复
    mocks.replace.mockClear()
    await wrapper.get('.reset-btn').trigger('click')
    await flushPromises()
    expect(mocks.replace).toHaveBeenCalledWith({ query: { tab: 'delivery' } })
    expect(mocks.route.query.traceId).toBeUndefined()
    expect(mocks.route.query.status).toBeUndefined()
  })
})
