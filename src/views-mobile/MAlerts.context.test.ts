// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import { reactive } from 'vue'
import { ElMessage } from 'element-plus'
import { useAutoRefresh } from '@/composables/useAutoRefresh'
import { triggerMobileTopSearch } from '@/layout-mobile/useMobileTopSearch'
import MAlerts from './MAlerts.vue'

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  ack: vi.fn(),
  silence: vi.fn(),
  close: vi.fn(),
  confirm: vi.fn(),
  menu: vi.fn(),
  openWithReference: vi.fn(),
  canMutateConfig: true,
  writesFrozen: false,
  canUseAi: true,
  state: null as unknown as { tenantId: string },
}))
vi.mock('pinia', async (original) => ({
  ...(await original<typeof import('pinia')>()),
  getActivePinia: () => ({}),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    isLoggedIn: true,
    hasCapability: (cap: string) => cap === 'AI_ASSISTANT_USE' && mocks.canUseAi,
  }),
}))
vi.mock('@/stores/aiAssistant', () => ({
  useAiAssistantStore: () => ({
    available: true,
    openWithReference: mocks.openWithReference,
  }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.state }))
vi.mock('@/composables/useAutoRefresh', () => ({ useAutoRefresh: vi.fn() }))
vi.mock('@/composables/useCopy', () => ({ useCopy: () => ({ copy: vi.fn() }) }))
vi.mock('@/composables/usePermission', async () => {
  const { computed } = await import('vue')
  return { usePermission: () => ({ canMutateConfig: computed(() => mocks.canMutateConfig) }) }
})
vi.mock('@/composables/useWriteAvailability', async () => {
  const { computed } = await import('vue')
  return {
    useWriteAvailability: () => ({
      writesFrozen: computed(() => mocks.writesFrozen),
      ensureWriteAvailable: () => !mocks.writesFrozen,
    }),
  }
})
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: { value: {} } }),
}))
vi.mock('@/api/alertsQuery', () => ({ queryAlertsPage: mocks.query }))
vi.mock('@/api/alertsCommands', () => ({
  acknowledgeAlert: mocks.ack,
  silenceAlert: mocks.silence,
  closeAlert: mocks.close,
}))
vi.mock('@/layout-mobile/MActionSheet', () => ({
  confirmActionSheet: mocks.confirm,
  presentActionMenu: mocks.menu,
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: Object.assign(vi.fn(), { success: vi.fn(), warning: vi.fn(), error: vi.fn() }),
}))

enableAutoUnmount(afterEach)
function pending<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}
function alert(id: number, severity: string, title: string) {
  return {
    id,
    title,
    serviceName: 'svc',
    alertType: 'TEST',
    severity,
    status: 'OPEN',
    occurrenceCount: 1,
    lastSeenAt: '2026-12-20T00:00:00Z',
    traceId: `trace-${id}`,
  }
}
function render() {
  return shallowMount(MAlerts, {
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
}
beforeEach(() => {
  mocks.state = reactive({ tenantId: 'tenant-a' })
  mocks.canMutateConfig = true
  mocks.writesFrozen = false
  mocks.canUseAi = true
  mocks.query.mockReset()
  mocks.ack.mockReset().mockResolvedValue({})
  mocks.silence.mockReset().mockResolvedValue({})
  mocks.close.mockReset().mockResolvedValue({})
  mocks.confirm.mockReset().mockResolvedValue(undefined)
  mocks.menu.mockReset().mockResolvedValue(null)
  mocks.openWithReference.mockReset()
})

describe('移动告警筛选切换与批量确认作用域', () => {
  it('切换级别后旧 CRITICAL 行立即清空且不可操作，返回后展示 ERROR', async () => {
    const errorPage = pending<{ items: ReturnType<typeof alert>[]; total: number }>()
    mocks.query.mockImplementation(
      (_tenantId: string, page: number, pageSize: number, filters?: Record<string, string>) => {
        if (pageSize === 1)
          return Promise.resolve({ items: [], total: filters?.severity === 'ERROR' ? 1 : 2 })
        if (filters?.severity === 'ERROR') return errorPage.promise
        return Promise.resolve({
          items: [alert(1, 'CRITICAL', 'CRIT-A'), alert(2, 'CRITICAL', 'CRIT-B')],
          total: 2,
        })
      },
    )
    const wrapper = render()
    await flushPromises()
    expect(wrapper.text()).toContain('CRIT-A')
    triggerMobileTopSearch()
    await flushPromises()
    const errorButton = wrapper
      .findAll('.m-quick-filter')
      .find((button) => button.text().includes('mobile.alerts.severityError'))
    expect(errorButton).toBeDefined()
    await errorButton!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).not.toContain('CRIT-A')

    errorPage.resolve({ items: [alert(3, 'ERROR', 'ERR-C')], total: 1 })
    await flushPromises()
    expect(wrapper.text()).toContain('ERR-C')
    expect(wrapper.text()).not.toContain('CRIT-A')
  })

  it('单笔确认在途重复点击只提交一次，成功后保留提示与刷新（H02）', async () => {
    const ackDeferred = pending<Record<string, never>>()
    mocks.ack.mockReturnValueOnce(ackDeferred.promise)
    mocks.query.mockImplementation((_tenant, _page, pageSize) => {
      if (pageSize === 1) return Promise.resolve({ items: [], total: 1 })
      return Promise.resolve({ items: [alert(11, 'CRITICAL', 'CRIT-A')], total: 1 })
    })
    vi.mocked(ElMessage.success).mockClear()
    const wrapper = render()
    await flushPromises()
    const button = wrapper.get('[data-track="alerts.ack"]')
    await button.trigger('click')
    await button.trigger('click')
    expect(mocks.ack).toHaveBeenCalledTimes(1)
    expect(button.attributes('disabled')).toBeDefined()
    ackDeferred.resolve({})
    await flushPromises()
    expect(mocks.ack).toHaveBeenCalledTimes(1)
    expect(vi.mocked(ElMessage.success)).toHaveBeenCalledTimes(1)
  })

  it('单笔确认失败释放锁后允许重试（H02）', async () => {
    mocks.ack.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({})
    mocks.query.mockImplementation((_tenant, _page, pageSize) => {
      if (pageSize === 1) return Promise.resolve({ items: [], total: 1 })
      return Promise.resolve({ items: [alert(11, 'CRITICAL', 'CRIT-A')], total: 1 })
    })
    const wrapper = render()
    await flushPromises()
    await wrapper.get('[data-track="alerts.ack"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-track="alerts.ack"]').trigger('click')
    await flushPromises()
    expect(mocks.ack).toHaveBeenCalledTimes(2)
  })

  it('写请求在途时后台轮询进入加载不吞掉成功提示与立即刷新', async () => {
    const ackDeferred = pending<Record<string, never>>()
    const pollDeferred = pending<{ items: ReturnType<typeof alert>[]; total: number }>()
    let mainCalls = 0
    mocks.ack.mockReturnValue(ackDeferred.promise)
    mocks.query.mockImplementation((_tenantId: string, _page: number, pageSize: number) => {
      if (pageSize === 1) return Promise.resolve({ items: [], total: 1 })
      mainCalls += 1
      if (mainCalls === 1) {
        return Promise.resolve({ items: [alert(11, 'CRITICAL', 'CRIT-A')], total: 1 })
      }
      if (mainCalls === 2) return pollDeferred.promise
      return Promise.resolve({ items: [], total: 0 })
    })
    vi.mocked(ElMessage.success).mockClear()
    const wrapper = render()
    await flushPromises()
    const refresh = vi.mocked(useAutoRefresh).mock.calls.at(-1)?.[0] as () => Promise<void>
    expect(refresh).toBeTypeOf('function')

    const ackButton = wrapper.find('[data-track="alerts.ack"]')
    expect(ackButton.exists()).toBe(true)
    await ackButton.trigger('click')
    expect(mocks.ack).toHaveBeenCalledTimes(1)

    // 写请求在途时轮询调用 load()，loading 置 true 并挂起
    void refresh()
    await flushPromises()
    expect(mainCalls).toBe(2)

    ackDeferred.resolve({})
    await flushPromises()
    expect(vi.mocked(ElMessage.success)).toHaveBeenCalledTimes(1)
    expect(mainCalls).toBe(3)

    pollDeferred.resolve({ items: [], total: 0 })
    await flushPromises()
  })

  it('低频危险操作收进「更多」底部菜单，选中关闭后仍经二次确认再提交', async () => {
    mocks.menu.mockResolvedValueOnce('close')
    mocks.query.mockImplementation((_tenantId: string, _page: number, pageSize: number) => {
      if (pageSize === 1) return Promise.resolve({ items: [], total: 1 })
      return Promise.resolve({ items: [alert(21, 'CRITICAL', 'CRIT-CLOSE')], total: 1 })
    })
    const wrapper = render()
    await flushPromises()

    expect(wrapper.find('[data-track="alerts.close"]').exists()).toBe(false)
    expect(wrapper.find('[data-track="alerts.silence"]').exists()).toBe(false)
    await wrapper.get('[data-track="alerts.more"]').trigger('click')
    await flushPromises()

    expect(mocks.menu).toHaveBeenCalledTimes(1)
    expect(mocks.confirm).toHaveBeenCalledTimes(1)
    expect(mocks.close).toHaveBeenCalledWith(21, { tenantId: 'tenant-a' })
  })

  it('只读角色、维护冻结态与 ACKED 告警均保留「更多」AI 排障入口且不暴露静默/关闭写项', async () => {
    mocks.canMutateConfig = false
    mocks.writesFrozen = true
    mocks.canUseAi = true
    mocks.menu.mockResolvedValue('ai')
    mocks.query.mockImplementation(
      (_tenantId: string, _page: number, pageSize: number, filters?: Record<string, string>) => {
        if (pageSize === 1) return Promise.resolve({ items: [], total: 1 })
        if (filters?.status === 'ACKED') {
          return Promise.resolve({
            items: [{ ...alert(31, 'WARN', 'ACKED-ALERT'), status: 'ACKED' }],
            total: 1,
          })
        }
        return Promise.resolve({
          items: [alert(30, 'WARN', 'OPEN-READONLY-ALERT')],
          total: 1,
        })
      },
    )
    const wrapper = render()
    await flushPromises()

    // 只读角色 + 维护冻结期下，OPEN 告警仍保留可用「更多」AI 入口且仅含 ai 项
    const openMoreBtn = wrapper.get('[data-track="alerts.more"]')
    expect(openMoreBtn.attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-track="alerts.ack"]').exists()).toBe(false)
    await openMoreBtn.trigger('click')
    await flushPromises()

    const openMenuArg = mocks.menu.mock.calls[0]?.[0] as { items: Array<{ id: string }> }
    expect(openMenuArg.items.map((item) => item.id)).toEqual(['ai'])
    expect(mocks.openWithReference).toHaveBeenCalledTimes(1)

    // 切到已确认（ACKED）页签，即使具备写权限且未冻结，也保留「更多」AI 入口且过滤掉写操作
    mocks.canMutateConfig = true
    mocks.writesFrozen = false
    const ackedTab = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('mobile.alerts.filterAcked'))
    expect(ackedTab).toBeDefined()
    await ackedTab!.trigger('click')
    await flushPromises()

    const ackedMoreBtn = wrapper.get('[data-track="alerts.more"]')
    expect(ackedMoreBtn.attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-track="alerts.ack"]').exists()).toBe(false)
    await ackedMoreBtn.trigger('click')
    await flushPromises()

    const ackedMenuArg = mocks.menu.mock.calls[1]?.[0] as { items: Array<{ id: string }> }
    expect(ackedMenuArg.items.map((item) => item.id)).toEqual(['ai'])
    expect(mocks.openWithReference).toHaveBeenCalledTimes(2)
  })
})
