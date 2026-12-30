// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { ElMessage } from 'element-plus'
import OutboxEventsRedeliverPanel from './components/OutboxEventsRedeliverPanel.vue'
import type { ConsoleOutboxEventResponse } from '@/api/observabilityQueries'

const mocks = vi.hoisted(() => ({
  route: { path: '/observability/outbox', query: {} as Record<string, unknown> },
  replace: vi.fn(),
  queryEvents: vi.fn(),
  republish: vi.fn(),
  confirm: vi.fn(),
  state: null as unknown as {
    tenantId: string
    revision?: number
    tenantSwitching?: boolean
    tenantSwitchError?: unknown
    writer: boolean
    writesFrozen: boolean
  },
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
    userInfo: { username: 'admin' },
    hasPermission: (role: string) => mocks.state.writer && role === 'ROLE_ADMIN',
  }),
}))
vi.mock('@/composables/useDangerConfirm', () => ({ confirmDanger: mocks.confirm }))
vi.mock('@/api/observabilityQueries', () => ({
  queryOutboxEventsPage: mocks.queryEvents,
}))
vi.mock('@/api/ops', () => ({
  republishOutbox: mocks.republish,
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}))

enableAutoUnmount(afterEach)

const ProTableStub = defineComponent({
  name: 'ProTable',
  props: ['data', 'total'],
  emits: ['selection-change', 'change', 'update:page', 'update:pageSize'],
  setup(props, { emit }) {
    return () =>
      h('section', { class: 'pro-table-stub', 'data-total': String(props.total ?? 0) }, [
        h(
          'button',
          { class: 'select-all', onClick: () => emit('selection-change', props.data ?? []) },
          'select-all',
        ),
        ...((props.data as ConsoleOutboxEventResponse[] | undefined) ?? []).map((item) =>
          h(
            'div',
            { class: 'event-row', 'data-id': String(item.id) },
            `${item.id}:${item.publishStatus}:retries=${item.retryRecordCount ?? 0}`,
          ),
        ),
      ])
  },
})

function eventRow(overrides: Partial<ConsoleOutboxEventResponse> = {}): ConsoleOutboxEventResponse {
  return {
    id: 9001,
    tenantId: 'tenant-a',
    aggregateType: 'JOB_INSTANCE',
    aggregateId: 5001,
    eventType: 'JOB_FINISHED',
    eventKey: 'evt-9001',
    publishStatus: 'FAILED',
    publishAttempt: 3,
    retryRecordCount: 0,
    latestRetryStatus: null,
    republishable: true,
    createdAt: '2026-12-30T10:00:00Z',
    updatedAt: '2026-12-30T10:05:00Z',
    ...overrides,
  }
}

function mountPanel() {
  return mount(OutboxEventsRedeliverPanel, {
    props: { active: true },
    global: {
      stubs: {
        ListPageQueryBar: { template: '<div><slot /></div>' },
        ActiveFilterBar: {
          props: ['items'],
          emits: ['remove'],
          template:
            '<div class="active-filters"><button v-for="i in items" :key="i.key" :data-chip="i.key" @click="$emit(\'remove\', i.key)">{{ i.label }}</button></div>',
        },
        BulkActionBar: {
          props: ['count', 'running'],
          template: '<div class="bulk-bar"><slot :running="running" /></div>',
        },
        ProTable: ProTableStub,
        ElFormItem: { template: '<div><slot /></div>' },
        ElInput: true,
        ElSelect: true,
        ElOption: true,
        ElTag: true,
        ElButton: {
          props: ['disabled'],
          emits: ['click'],
          template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
        },
      },
    },
  })
}

describe('OutboxEventsRedeliverPanel 多状态与无重试记录补发 (FE-IA-1228-02 ②)', () => {
  beforeEach(() => {
    mocks.state = reactive({
      tenantId: 'tenant-a',
      revision: 1,
      tenantSwitching: false,
      tenantSwitchError: null,
      writer: true,
      writesFrozen: false,
    })
    mocks.route = reactive({
      path: '/observability/outbox',
      query: { tab: 'events', status: 'FAILED,GIVE_UP', hasRetryRecord: 'false' },
    })
    mocks.replace.mockReset()
    mocks.queryEvents.mockReset().mockResolvedValue({
      items: [eventRow({ id: 9001, publishStatus: 'FAILED', retryRecordCount: 0 })],
      total: 1,
    })
    mocks.republish
      .mockReset()
      .mockResolvedValue({ tenantId: 'tenant-a', requestedCount: 1, resetCount: 1 })
    mocks.confirm.mockReset().mockResolvedValue(undefined)
    vi.mocked(ElMessage.success).mockClear()
    vi.mocked(ElMessage.error).mockClear()
    vi.mocked(ElMessage.warning).mockClear()
  })

  it('从诊断深链读取多状态与无重试记录参数，发起服务端过滤查询并支持直接勾选补发', async () => {
    const wrapper = mountPanel()
    await flushPromises()

    expect(mocks.queryEvents).toHaveBeenCalledTimes(1)
    expect(mocks.queryEvents).toHaveBeenCalledWith('tenant-a', 1, 15, {
      publishStatuses: 'FAILED,GIVE_UP',
      hasRetryRecord: false,
    })
    expect(wrapper.find('[data-chip="status"]').exists()).toBe(true)
    expect(wrapper.find('[data-chip="hasRetryRecord"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('9001:FAILED:retries=0')

    await wrapper.get('.select-all').trigger('click')
    const bulkBtn = wrapper
      .findAll('.bulk-bar button')
      .find((b) => b.text() === 'observability.outboxBulkRepublish')!
    await bulkBtn.trigger('click')
    await flushPromises()

    expect(mocks.republish).toHaveBeenCalledWith('tenant-a', [9001])
    expect(ElMessage.success).toHaveBeenCalledOnce()
  })

  it('忽略非可补发事件（PUBLISHED / NEW）并在危险确认期间切租户时阻断提交', async () => {
    mocks.queryEvents.mockResolvedValueOnce({
      items: [
        eventRow({ id: 101, publishStatus: 'PUBLISHED', republishable: false }),
        eventRow({ id: 102, publishStatus: 'GIVE_UP', retryRecordCount: 0, republishable: true }),
      ],
      total: 2,
    })
    let resolveConfirm!: () => void
    mocks.confirm.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveConfirm = resolve
      }),
    )

    const wrapper = mountPanel()
    await flushPromises()
    await wrapper.get('.select-all').trigger('click')
    const bulkBtn = wrapper
      .findAll('.bulk-bar button')
      .find((b) => b.text() === 'observability.outboxBulkRepublish')!
    await bulkBtn.trigger('click')

    // 确认期间切换租户，提交必须中止
    mocks.state.tenantId = 'tenant-b'
    resolveConfirm()
    await flushPromises()
    expect(mocks.republish).not.toHaveBeenCalled()
  })

  it('移除无重试记录筛选标签后同步清除 URL 参数并重新查询服务端', async () => {
    const wrapper = mountPanel()
    await flushPromises()
    mocks.queryEvents.mockClear()

    await wrapper.get('[data-chip="hasRetryRecord"]').trigger('click')
    await flushPromises()

    expect(mocks.queryEvents).toHaveBeenCalledWith('tenant-a', 1, 15, {
      publishStatuses: 'FAILED,GIVE_UP',
    })
    expect(mocks.replace).toHaveBeenCalledWith({
      query: { tab: 'events', status: 'FAILED,GIVE_UP' },
    })
  })

  it('从 ?tab=retry&status=WAITING,EXHAUSTED 切入事件台账时不泄漏重试状态、立即同步 URL 且仅发一次查询', async () => {
    mocks.route.query = { tab: 'retry', status: 'WAITING,EXHAUSTED', traceId: 'tr-retry-only' }
    mocks.replace.mockImplementation(({ query }: { query: Record<string, unknown> }) => {
      mocks.route.query = { ...query }
    })

    const wrapper = mountPanel()
    await flushPromises()

    expect(mocks.replace).toHaveBeenCalledWith({ query: { tab: 'events' } })
    expect(mocks.queryEvents).toHaveBeenCalledTimes(1)
    expect(mocks.queryEvents).toHaveBeenCalledWith('tenant-a', 1, 15, {})
    expect(wrapper.find('[data-chip="status"]').exists()).toBe(false)
  })

  it('过滤非发布态 status 并在 tenantSwitching 期间暂停查询，切换就绪后只查一次', async () => {
    mocks.state.tenantSwitching = true
    mocks.route.query = { tab: 'events', status: 'WAITING,FAILED,EXHAUSTED' }

    mountPanel()
    await flushPromises()
    expect(mocks.queryEvents).not.toHaveBeenCalled()

    mocks.state.tenantSwitching = false
    await flushPromises()
    expect(mocks.queryEvents).toHaveBeenCalledTimes(1)
    expect(mocks.queryEvents).toHaveBeenCalledWith('tenant-a', 1, 15, {
      publishStatus: 'FAILED',
    })
  })
})
