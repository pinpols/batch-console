// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, KeepAlive, nextTick, reactive } from 'vue'
import { enableAutoUnmount, flushPromises, mount, shallowMount } from '@vue/test-utils'
import MSystemStatus from './MSystemStatus.vue'

const mocks = vi.hoisted(() => ({
  tenant: null as unknown as { tenantId: string },
  auth: null as unknown as {
    profileLoaded: boolean
    isLoggedIn: boolean
    hasPermission: (role: string) => boolean
    logout: ReturnType<typeof vi.fn>
    fetchMe: ReturnType<typeof vi.fn>
  },
  app: null as unknown as Record<string, unknown>,
  route: null as unknown as { name: string; query: Record<string, string> },
  getStatus: vi.fn(),
  logout: vi.fn(),
  fetchMe: vi.fn(),
  replace: vi.fn(),
}))

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => mocks.auth }))
vi.mock('@/stores/app', () => ({ useAppStore: () => mocks.app }))
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ replace: mocks.replace }),
}))
vi.mock('@/api/system.status', () => ({ getSystemStatus: mocks.getStatus }))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))

enableAutoUnmount(afterEach)

const PullStub = defineComponent({
  props: { onRefresh: { type: Function, default: undefined } },
  setup(props, { slots }) {
    return () =>
      h('div', [
        h('button', {
          class: 'pull-status',
          onClick: () => void props.onRefresh?.(),
        }),
        slots.default?.(),
      ])
  },
})

function snapshot(overallStatus: string) {
  return {
    overallStatus,
    components: [],
    recentEvents: [],
    cacheTtlSeconds: 10,
    checkedAt: '2026-12-22T00:00:00Z',
    maintenance: { active: false, enabled: false, readOnly: false },
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok
    reject = fail
  })
  return { promise, resolve, reject }
}

function render() {
  return shallowMount(MSystemStatus, {
    global: {
      stubs: {
        MPullRefresh: PullStub,
        SystemStatusOfflinePanel: true,
      },
    },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.auth = reactive({
    profileLoaded: true,
    isLoggedIn: true,
    hasPermission: () => false,
    logout: mocks.logout,
    fetchMe: mocks.fetchMe,
  })
  mocks.logout.mockResolvedValue(undefined)
  mocks.fetchMe.mockResolvedValue(undefined)
  mocks.replace.mockResolvedValue(undefined)
  mocks.route = reactive({ name: 'm-system-status', query: {} })
  mocks.app = reactive({
    systemStatus: {
      overallStatus: 'OPERATIONAL',
      components: [],
      recentEvents: [],
      cacheTtlSeconds: 10,
      checkedAt: null,
      syncError: null,
    },
    maintenance: { active: false, enabled: false, readOnly: false },
    activeDegradationSources: [],
    isDegraded: false,
    setSystemStatus: vi.fn((next: ReturnType<typeof snapshot>) => {
      const app = mocks.app as unknown as { systemStatus: unknown }
      app.systemStatus = next
    }),
    setMaintenance: vi.fn(),
    setSystemStatusError: vi.fn(),
  })
  mocks.getStatus.mockReset().mockResolvedValue(snapshot('OPERATIONAL'))
})

describe('移动系统状态初始化与请求有效性', () => {
  it('非空租户页面初始化只请求一次状态', async () => {
    const wrapper = render()
    await flushPromises()
    expect(mocks.getStatus).toHaveBeenCalledTimes(1)
    expect(mocks.getStatus).toHaveBeenCalledWith({
      tenantId: 'tenant-a',
      refresh: false,
      silent: true,
    })
    wrapper.unmount()
  })

  it('无租户仍可访问且只请求一次', async () => {
    mocks.tenant.tenantId = ''
    const wrapper = render()
    await flushPromises()
    expect(mocks.getStatus).toHaveBeenCalledTimes(1)
    expect(mocks.getStatus).toHaveBeenCalledWith({
      tenantId: undefined,
      refresh: false,
      silent: true,
    })
    wrapper.unmount()
  })

  it('主动刷新使用 forceRefresh 且只触发一次', async () => {
    const wrapper = render()
    await flushPromises()
    mocks.getStatus.mockClear()
    await wrapper.get('.m-status-btn.is-primary').trigger('click')
    await flushPromises()
    expect(mocks.getStatus).toHaveBeenCalledTimes(1)
    expect(mocks.getStatus).toHaveBeenCalledWith({
      tenantId: 'tenant-a',
      refresh: true,
      silent: true,
    })
    wrapper.unmount()
  })

  it('切到空租户后旧租户迟到的状态响应不写回', async () => {
    const oldRequest = deferred<ReturnType<typeof snapshot>>()
    mocks.getStatus.mockReturnValueOnce(oldRequest.promise)
    const wrapper = render()
    await vi.waitFor(() => expect(mocks.getStatus).toHaveBeenCalledTimes(1))
    const setSystemStatus = (mocks.app as unknown as { setSystemStatus: ReturnType<typeof vi.fn> })
      .setSystemStatus
    mocks.tenant.tenantId = ''
    oldRequest.resolve(snapshot('DEGRADED'))
    await flushPromises()
    expect(setSystemStatus).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('401 沿用回登录页流程并保留回跳地址', async () => {
    mocks.route.query = { redirect: '/m/jobs/7' }
    mocks.getStatus.mockRejectedValueOnce({ response: { status: 401 } })
    const wrapper = render()
    await flushPromises()
    expect(mocks.logout).toHaveBeenCalledTimes(1)
    expect(mocks.replace).toHaveBeenCalledWith({
      name: 'login',
      query: { redirect: '/m/jobs/7' },
    })
    wrapper.unmount()
  })

  it('旧请求迟到不覆盖新状态', async () => {
    const oldRequest = deferred<ReturnType<typeof snapshot>>()
    const newRequest = deferred<ReturnType<typeof snapshot>>()
    mocks.getStatus.mockReturnValueOnce(oldRequest.promise).mockReturnValueOnce(newRequest.promise)
    const wrapper = render()
    await vi.waitFor(() => expect(mocks.getStatus).toHaveBeenCalledTimes(1))
    await wrapper.get('.pull-status').trigger('click')
    await vi.waitFor(() => expect(mocks.getStatus).toHaveBeenCalledTimes(2))
    newRequest.resolve(snapshot('MAINTENANCE'))
    await flushPromises()
    expect(
      (mocks.app as unknown as { systemStatus: { overallStatus: string } }).systemStatus
        .overallStatus,
    ).toBe('MAINTENANCE')
    oldRequest.resolve(snapshot('DEGRADED'))
    await flushPromises()
    expect(
      (mocks.app as unknown as { systemStatus: { overallStatus: string } }).systemStatus
        .overallStatus,
    ).toBe('MAINTENANCE')
    wrapper.unmount()
  })

  it('失活后迟到成功或 401 不重复跳转', async () => {
    const pendingSuccess = deferred<ReturnType<typeof snapshot>>()
    mocks.route.query = { redirect: '/m/jobs/7' }
    mocks.getStatus.mockReturnValueOnce(pendingSuccess.promise)
    const Status = MSystemStatus
    const Other = defineComponent({
      name: 'OtherMobilePage',
      setup() {
        return () => h('div', 'other')
      },
    })
    const Parent = defineComponent({
      props: { showStatus: { type: Boolean, default: true } },
      setup(props) {
        return () =>
          h(KeepAlive, null, {
            default: () => (props.showStatus ? h(Status) : h(Other)),
          })
      },
    })
    const wrapper = mount(Parent, {
      global: {
        stubs: {
          MPullRefresh: PullStub,
          SystemStatusOfflinePanel: true,
        },
      },
    })
    await vi.waitFor(() => expect(mocks.getStatus).toHaveBeenCalledTimes(1))
    await wrapper.setProps({ showStatus: false })
    await nextTick()
    pendingSuccess.resolve(snapshot('OPERATIONAL'))
    await flushPromises()
    expect(mocks.replace).not.toHaveBeenCalledWith('/m/jobs/7')
    expect(mocks.replace).not.toHaveBeenCalled()
    wrapper.unmount()

    mocks.replace.mockClear()
    mocks.logout.mockClear()
    const pending401 = deferred<ReturnType<typeof snapshot>>()
    mocks.getStatus.mockReturnValueOnce(pending401.promise)
    const wrapper2 = mount(Parent, {
      global: {
        stubs: { MPullRefresh: PullStub, SystemStatusOfflinePanel: true },
      },
    })
    await vi.waitFor(() => expect(mocks.getStatus).toHaveBeenCalledTimes(2))
    await wrapper2.setProps({ showStatus: false })
    await nextTick()
    pending401.reject({ response: { status: 401 } })
    await flushPromises()
    expect(mocks.logout).not.toHaveBeenCalled()
    expect(mocks.replace).not.toHaveBeenCalled()
    wrapper2.unmount()
  })

  it('离线轮询在失活或卸载后停止，不继续请求状态', async () => {
    vi.useFakeTimers()
    const Other = defineComponent({
      name: 'OtherMobilePage',
      setup() {
        return () => h('div', 'other')
      },
    })
    const Parent = defineComponent({
      props: { showStatus: { type: Boolean, default: true } },
      setup(props) {
        return () =>
          h(KeepAlive, null, {
            default: () => (props.showStatus ? h(MSystemStatus) : h(Other)),
          })
      },
    })
    mocks.getStatus.mockRejectedValue({ response: { status: 503 } })
    const wrapper = mount(Parent, {
      props: { showStatus: true },
      global: {
        stubs: { MPullRefresh: PullStub, SystemStatusOfflinePanel: true },
      },
    })
    try {
      await flushPromises()
      expect(mocks.getStatus).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(5000)
      expect(mocks.getStatus).toHaveBeenCalledTimes(2)
      await wrapper.setProps({ showStatus: false })
      await nextTick()
      await vi.advanceTimersByTimeAsync(10_000)
      expect(mocks.getStatus).toHaveBeenCalledTimes(2)
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('离线恢复目标只允许移动路由，否则回到移动首页', async () => {
    mocks.route = { query: { offline: '1', redirect: '/ops/summary' }, name: 'm-system-status' }
    mocks.getStatus.mockRejectedValue(new Error('offline'))
    const wrapper = mount(MSystemStatus, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          SystemStatusOfflinePanel: {
            props: ['loading', 'pollSeconds', 'hasRecoveryRedirect', 'recoveryTarget'],
            emits: ['retry'],
            template:
              '<div class="offline-stub" :data-target="recoveryTarget" :data-redirect="String(hasRecoveryRedirect)" @click="$emit(\'retry\')" />',
          },
        },
      },
    })
    await flushPromises()
    expect(wrapper.get('.offline-stub').attributes('data-target')).toBe('/m/ops/summary')
    expect(wrapper.get('.offline-stub').attributes('data-redirect')).toBe('true')
    wrapper.unmount()
  })

  it('移动回跳路径保留 /m/ 深链，并在恢复后清理 offline 查询参数', async () => {
    mocks.route = { query: { offline: '1', redirect: '/m/jobs/10' }, name: 'm-system-status' }
    mocks.getStatus.mockResolvedValue(snapshot('OPERATIONAL'))
    mocks.auth.profileLoaded = true
    const wrapper = mount(MSystemStatus, {
      global: {
        stubs: {
          MPullRefresh: { template: '<div><slot /></div>' },
          SystemStatusOfflinePanel: { template: '<div />' },
        },
      },
    })
    await flushPromises()
    expect(mocks.getStatus).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-a', silent: true }),
    )
    expect(mocks.replace).toHaveBeenCalledWith('/m/jobs/10')
    expect(mocks.replace).toHaveBeenCalledWith({ name: 'm-system-status' })
    wrapper.unmount()
  })
})
