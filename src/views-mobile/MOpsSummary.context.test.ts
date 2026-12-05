// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import MOpsSummary from './MOpsSummary.vue'

const mocks = vi.hoisted(() => ({
  tenant: null as unknown as { tenantId: string },
  getSummary: vi.fn(),
  retryPage: vi.fn(),
  error: vi.fn(),
  refresh: null as unknown as () => Promise<void>,
  permission: null as unknown as { visibleGroups: Array<{ children: Array<{ path: string }> }> },
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/stores/permission', () => ({ usePermissionStore: () => mocks.permission }))
vi.mock('@/api/ops', () => ({ getOpsSummary: mocks.getSummary }))
vi.mock('@/api/observabilityQueries', () => ({ queryOutboxRetriesPage: mocks.retryPage }))
vi.mock('@/composables/useAutoRefresh', () => ({
  useAutoRefresh: (fn: () => Promise<void>) => {
    mocks.refresh = fn
  },
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { error: mocks.error },
}))

enableAutoUnmount(afterEach)
beforeEach(() => {
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.permission = reactive({ visibleGroups: [] })
  mocks.getSummary.mockReset()
  mocks.retryPage.mockReset().mockResolvedValue({ total: 0 })
  mocks.error.mockReset()
})
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok
    reject = fail
  })
  return { promise, resolve, reject }
}
function setup() {
  return shallowMount(MOpsSummary, {
    global: {
      stubs: {
        MPullRefresh: { template: '<div><slot /></div>' },
        MSkeleton: { template: '<div data-loading>loading</div>' },
        MTenantDailyProgress: { template: '<div data-daily />' },
        RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
      },
    },
  })
}
function running(wrapper: ReturnType<typeof setup>) {
  return wrapper.find('.m-health-strip').text()
}
function runningKpi(wrapper: ReturnType<typeof setup>) {
  return wrapper.find('.m-hero__pill[href="/m/jobs?status=RUNNING"]').text()
}

describe('mobile operations summary context', () => {
  it('shows server totals per retry status, distinguishing zero from an unavailable count', async () => {
    mocks.permission.visibleGroups = [{ children: [{ path: '/observability/outbox' }] }]
    mocks.getSummary.mockResolvedValue({})
    mocks.retryPage.mockImplementation(async (_tenant, _page, _size, { retryStatus }) => {
      if (retryStatus === 'EXHAUSTED') throw new Error('unavailable')
      return { total: retryStatus === 'FAILED' ? 36 : 0 }
    })
    const wrapper = setup()
    await flushPromises()
    expect(wrapper.findAll('.m-outbox-link .m-health-stat').map((item) => item.text())).toEqual([
      'mobile.outbox.filterFailed 36',
      'mobile.outbox.filterGiveUp —',
      'mobile.outbox.filterPending 0',
      'mobile.outbox.filterPublished 0',
    ])
  })
  it('shows a retryable error instead of an empty summary after a failed request', async () => {
    mocks.getSummary
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce({ runningJobs: 22, onlineWorkers: 22 })
    const wrapper = setup()
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toContain('mobile.common.loadFail')
    expect(wrapper.text()).not.toContain('mobile.common.empty')
    await wrapper.find('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(running(wrapper)).toContain('mobile.summary.onlineShort')
  })

  it.each([
    [
      'ADMIN',
      [
        '/monitor/workflow-runs',
        '/files/list',
        '/observability/queries',
        '/approvals',
        '/observability/outbox',
        '/workers/management',
      ],
      ['/m/workflow-runs', '/m/files', '/m/logs'],
      true,
    ],
    [
      'TENANT_ADMIN',
      [
        '/monitor/workflow-runs',
        '/files/list',
        '/observability/queries',
        '/approvals',
        '/observability/outbox',
        '/workers/management',
      ],
      ['/m/workflow-runs', '/m/files', '/m/logs'],
      true,
    ],
    ['AUDITOR', ['/files/list'], ['/m/files'], false],
    ['TENANT_USER', ['/files/list'], ['/m/files'], false],
    ['unconfirmed', [], [], false],
  ] as const)(
    'limits quick links and metric navigation to %s visible menus',
    async (_role, paths, quickPaths, canManage) => {
      mocks.permission.visibleGroups = [{ children: paths.map((path) => ({ path })) }]
      mocks.getSummary.mockResolvedValue({
        runningJobs: 11,
        pendingApprovals: 4,
        onlineWorkers: 2,
        drainingWorkers: 1,
        offlineWorkers: 3,
      })
      const wrapper = setup()
      await flushPromises()
      expect(wrapper.findAll('.m-quick').map((link) => link.attributes('href'))).toEqual(quickPaths)
      expect(wrapper.find('.m-hero__pill[href="/m/approvals"]').exists()).toBe(canManage)
      const workerStrip = wrapper.find('.m-health-strip')
      expect(workerStrip.exists()).toBe(true)
      expect(workerStrip.attributes('href')).toBe(canManage ? '/m/workers' : undefined)
      expect(wrapper.find('.m-outbox-link').exists()).toBe(canManage)
    },
  )

  it('withdraws links immediately when the current menu profile is invalidated', async () => {
    mocks.permission.visibleGroups = [
      {
        children: [
          '/monitor/workflow-runs',
          '/files/list',
          '/approvals',
          '/workers/management',
        ].map((path) => ({ path })),
      },
    ]
    mocks.getSummary.mockResolvedValue({ runningJobs: 11, pendingApprovals: 4, onlineWorkers: 2 })
    const wrapper = setup()
    await flushPromises()
    expect(wrapper.find('.m-quick[href="/m/workflow-runs"]').exists()).toBe(true)
    expect(wrapper.find('.m-hero__pill[href="/m/approvals"]').exists()).toBe(true)
    expect(wrapper.find('.m-health-strip[href="/m/workers"]').exists()).toBe(true)
    mocks.permission.visibleGroups = []
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.m-quick')).toHaveLength(0)
    expect(wrapper.find('.m-hero__pill[href="/m/approvals"]').exists()).toBe(false)
    expect(wrapper.find('.m-health-strip[href="/m/workers"]').exists()).toBe(false)
  })

  it('keeps the new tenant loading and discards an earlier tenant response', async () => {
    mocks.permission.visibleGroups = [{ children: [{ path: '/monitor/job-instances' }] }]
    const old = deferred<{ runningJobs: number }>()
    const current = deferred<{ runningJobs: number }>()
    mocks.getSummary.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
    const wrapper = setup()
    mocks.tenant.tenantId = 'tenant-b'
    await wrapper.vm.$nextTick()
    old.resolve({ runningJobs: 11 })
    await flushPromises()
    expect(wrapper.find('[data-loading]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('11')
    current.resolve({ runningJobs: 22 })
    await flushPromises()
    expect(runningKpi(wrapper)).toContain('22')
  })

  it('keeps new tenant metrics when the previous tenant succeeds late', async () => {
    mocks.permission.visibleGroups = [{ children: [{ path: '/monitor/job-instances' }] }]
    const old = deferred<{ runningJobs: number }>()
    mocks.getSummary.mockReturnValueOnce(old.promise).mockResolvedValueOnce({ runningJobs: 22 })
    const wrapper = setup()
    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(runningKpi(wrapper)).toContain('22')
    old.resolve({ runningJobs: 11 })
    await flushPromises()
    expect(runningKpi(wrapper)).toContain('22')
  })

  it('keeps current metrics when the previous tenant finishes or fails late', async () => {
    mocks.permission.visibleGroups = [{ children: [{ path: '/monitor/job-instances' }] }]
    const old = deferred<{ runningJobs: number }>()
    mocks.getSummary.mockReturnValueOnce(old.promise).mockResolvedValueOnce({ runningJobs: 22 })
    const wrapper = setup()
    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(runningKpi(wrapper)).toContain('22')
    old.reject(new Error('stale failure'))
    await flushPromises()
    expect(runningKpi(wrapper)).toContain('22')
    expect(mocks.error).not.toHaveBeenCalled()
  })

  it('keeps the newest same-tenant refresh when responses arrive out of order', async () => {
    mocks.permission.visibleGroups = [{ children: [{ path: '/monitor/job-instances' }] }]
    const first = deferred<{ runningJobs: number }>()
    const second = deferred<{ runningJobs: number }>()
    mocks.getSummary.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const wrapper = setup()
    const later = mocks.refresh()
    second.resolve({ runningJobs: 22 })
    await later
    first.resolve({ runningJobs: 11 })
    await flushPromises()
    expect(runningKpi(wrapper)).toContain('22')
  })
})
