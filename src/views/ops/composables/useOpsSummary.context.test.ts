// @vitest-environment jsdom
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, reactive } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useOpsSummary } from './useOpsSummary'

const state = vi.hoisted(() => ({
  tenant: { tenantId: 'tenant-a' },
  route: { query: {} as Record<string, unknown> },
  routerPush: vi.fn(),
  routerReplace: vi.fn(),
  summary: vi.fn(),
  bundle: vi.fn(),
  sla: vi.fn(),
  usage: vi.fn(),
  periodCmp: vi.fn(),
  weeklyJobs: vi.fn(),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => state.tenant }))
vi.mock('vue-router', () => ({
  useRoute: () => state.route,
  useRouter: () => ({ push: state.routerPush, replace: state.routerReplace }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/api/ops', () => ({ getOpsSummary: state.summary }))
vi.mock('@/api/dashboard', () => ({
  getDashboardBundle: state.bundle,
  getDashboardSlaReport: state.sla,
  getDashboardTenantUsage: state.usage,
  getDashboardRealtimeTrends: vi.fn().mockResolvedValue(null),
  getDashboardPeriodComparison: state.periodCmp,
  getDashboardWeeklyJobs: state.weeklyJobs,
}))
vi.mock('@/api/scheduler', () => ({
  getSchedulerSnapshot: vi.fn().mockResolvedValue(null),
  getSchedulerSnapshotHistory: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/utils/logger', () => ({ logError: vi.fn() }))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { error: vi.fn() },
  ElNotification: { error: vi.fn() },
}))

const bundle = {
  jobs: { labels: ['day'], series: { running: [1], failed: [0] } },
  alerts: { labels: [], series: { open: [], acked: [], closed: [] } },
  sla: { labels: [], series: { onTime: [], violation: [] }, totalWithSla: 0 },
  triggerTypes: { items: [] },
  workerLoads: { items: [] },
}
const snapshot = (runningJobs: number) => ({
  runningJobs,
  failedJobs: 0,
  slaBreaches: 0,
  onlineWorkers: 0,
  drainingWorkers: 0,
  offlineWorkers: 0,
  openAlerts: 0,
  criticalAlerts: 0,
  outboxRetryBacklog: 0,
  outboxDeliveryFailures: 0,
  pendingApprovals: 0,
})
const weeklyJobs = { labels: ['12-18', '12-21'], series: { running: [18, 1], failed: [0, 0] } }
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
function render() {
  let vm!: ReturnType<typeof useOpsSummary>
  const wrapper = mount(
    defineComponent({
      setup() {
        vm = useOpsSummary()
        return () => null
      },
    }),
  )
  return { wrapper, vm }
}
beforeEach(() => {
  state.tenant = reactive({ tenantId: 'tenant-a' })
  state.route = reactive({ query: {} as Record<string, unknown> })
  state.routerPush.mockReset()
  state.routerReplace.mockReset().mockImplementation((loc: { query?: Record<string, unknown> }) => {
    if (loc?.query) state.route.query = { ...loc.query }
  })
  state.summary.mockReset().mockResolvedValue(snapshot(1))
  state.bundle.mockReset().mockResolvedValue(bundle)
  state.sla.mockReset().mockResolvedValue({ label: 'report-a' })
  state.usage.mockReset().mockResolvedValue({ label: 'usage-a' })
  state.periodCmp.mockReset().mockResolvedValue(null)
  state.weeklyJobs.mockReset().mockResolvedValue(weeklyJobs)
})
describe('运维概览租户上下文', () => {
  it('切换租户后迟到的旧汇总不会覆盖新租户', async () => {
    const old = deferred<ReturnType<typeof snapshot>>()
    state.summary.mockImplementation((tenant: string) =>
      tenant === 'tenant-a' ? old.promise : Promise.resolve(snapshot(2)),
    )
    const { vm, wrapper } = render()
    state.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(vm.summary.value?.runningJobs).toBe(2)
    old.resolve(snapshot(1))
    await flushPromises()
    expect(vm.summary.value?.runningJobs).toBe(2)
    wrapper.unmount()
  })
  it('切换租户后迟到的旧趋势不会覆盖新租户图表', async () => {
    state.route.query = { tab: 'trend' }
    const old = deferred<typeof bundle>()
    state.bundle.mockImplementation((tenant: string) =>
      tenant === 'tenant-a'
        ? old.promise
        : Promise.resolve({
            ...bundle,
            jobs: { labels: ['day'], series: { running: [2], failed: [0] } },
          }),
    )
    const { vm, wrapper } = render()
    await flushPromises()
    state.tenant.tenantId = 'tenant-b'
    await flushPromises()
    old.resolve(bundle)
    await flushPromises()
    const chart = vm.jobsTrendOption.value as { series: Array<{ data: number[] }> }
    expect(chart.series[0].data).toEqual([2])
    wrapper.unmount()
  })
  it('未选择租户时清除旧汇总且旧请求不会回填', async () => {
    const old = deferred<ReturnType<typeof snapshot>>()
    state.summary.mockImplementation(() => old.promise)
    const { vm, wrapper } = render()
    state.tenant.tenantId = ''
    expect(vm.summary.value).toBeNull()
    old.resolve(snapshot(1))
    await flushPromises()
    expect(vm.summary.value).toBeNull()
    expect(vm.loading.value).toBe(false)
    wrapper.unmount()
  })
  it('同一租户连续刷新时迟到的旧结果不能覆盖新汇总', async () => {
    const old = deferred<ReturnType<typeof snapshot>>()
    state.summary.mockReturnValueOnce(old.promise).mockResolvedValue(snapshot(2))
    const { vm, wrapper } = render()
    await vm.load()
    old.resolve(snapshot(1))
    await flushPromises()
    expect(vm.summary.value?.runningJobs).toBe(2)
    wrapper.unmount()
  })
  it('切换趋势时间范围后迟到的旧结果不会覆盖当前范围', async () => {
    state.route.query = { tab: 'trend' }
    const old = deferred<typeof bundle>()
    state.bundle.mockImplementation((_tenant: string, days: number) =>
      days === 7
        ? old.promise
        : Promise.resolve({
            ...bundle,
            jobs: { labels: ['day'], series: { running: [14], failed: [0] } },
          }),
    )
    const { vm, wrapper } = render()
    await flushPromises()
    vm.rangeKey.value = '14d'
    await flushPromises()
    old.resolve(bundle)
    await flushPromises()
    const chart = vm.jobsTrendOption.value as { series: Array<{ data: number[] }> }
    expect(chart.series[0].data).toEqual([14])
    wrapper.unmount()
  })
  it('扩展页打开时切租户清空旧值并加载新报告', async () => {
    const next = deferred<{ label: string }>()
    state.sla.mockImplementation((tenant: string) =>
      tenant === 'tenant-b' ? next.promise : Promise.resolve({ label: 'report-a' }),
    )
    const { vm, wrapper } = render()
    await flushPromises()
    vm.opsTab.value = 'extra'
    await vm.loadExtraPanels()
    state.tenant.tenantId = 'tenant-b'
    expect(vm.slaReport.value).toBeNull()
    expect(vm.extraLoading.value).toBe(true)
    next.resolve({ label: 'report-b' })
    await flushPromises()
    expect(vm.slaReport.value).toEqual({ label: 'report-b' })
    wrapper.unmount()
  })
  it('切换租户后迟到的旧扩展报告不会覆盖新数据', async () => {
    const old = deferred<{ label: string }>()
    state.sla.mockImplementation((tenant: string) =>
      tenant === 'tenant-a' ? old.promise : Promise.resolve({ label: 'report-b' }),
    )
    const { vm, wrapper } = render()
    await flushPromises()
    void vm.loadExtraPanels()
    state.tenant.tenantId = 'tenant-b'
    await flushPromises()
    await vm.loadExtraPanels()
    old.resolve({ label: 'report-a' })
    await flushPromises()
    expect(vm.slaReport.value).toEqual({ label: 'report-b' })
    wrapper.unmount()
  })
})

describe('运维概览首屏按页签按需加载', () => {
  it('默认今日运行页签只拉日环比，不拉趋势/分布聚合；切到趋势页签再加载', async () => {
    const { vm, wrapper } = render()
    await flushPromises()
    expect(vm.opsTab.value).toBe('daily')
    expect(state.bundle).not.toHaveBeenCalled()
    expect(state.periodCmp).toHaveBeenCalledTimes(1)
    expect(state.periodCmp).toHaveBeenCalledWith('tenant-a', 1)

    vm.selectTab('trend')
    await flushPromises()
    expect(state.bundle).toHaveBeenCalledTimes(1)

    // 已加载过的聚合在页签往返时不重复请求
    vm.selectTab('daily')
    vm.selectTab('dist')
    await flushPromises()
    expect(state.bundle).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('今日运行页签的近 7 天趋势有独立数据源，手动刷新后不会被清空', async () => {
    const { vm, wrapper } = render()
    await flushPromises()
    expect(state.weeklyJobs).toHaveBeenCalledWith('tenant-a')
    expect(vm.weeklyJobsTrend.value).toEqual(weeklyJobs)

    // 复现缺陷：刷新会丢弃整包聚合，此前迷你图随之变成「暂无数据」
    await vm.load()
    await flushPromises()
    expect(state.bundle).not.toHaveBeenCalled()
    expect(vm.weeklyJobsTrend.value).toEqual(weeklyJobs)

    // 刷新时趋势接口失败，保留上一次的数据，不闪空
    state.weeklyJobs.mockRejectedValueOnce(new Error('boom'))
    await vm.load()
    await flushPromises()
    expect(vm.weeklyJobsTrend.value).toEqual(weeklyJobs)
    wrapper.unmount()
  })

  it('切到 extra 页签只拉取一次聚合与额外面板', async () => {
    const { vm, wrapper } = render()
    await flushPromises()
    state.bundle.mockClear()
    state.periodCmp.mockClear()
    state.sla.mockClear()
    state.usage.mockClear()

    vm.selectTab('extra')
    await flushPromises()
    expect(state.bundle).toHaveBeenCalledTimes(1)
    expect(state.periodCmp).toHaveBeenCalledTimes(1)
    expect(state.sla).toHaveBeenCalledTimes(1)
    expect(state.usage).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })
})

describe('运维概览优先级页签落点与角标', () => {
  it('首屏存在失败作业且无 URL tab 时仍默认停在今日运行，但我的待办角标呈红色高优提示', async () => {
    state.summary.mockResolvedValue({ ...snapshot(1), failedJobs: 2, openAlerts: 50 })
    const { vm, wrapper } = render()
    await flushPromises()
    expect(vm.opsTab.value).toBe('daily')
    expect(vm.attentionBadge.value).toEqual({ count: 2, tone: 'danger', hasUrgent: true })
    expect(state.routerReplace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('首屏仅有低优告警时自动进入今日运行，但待处理角标仍亮警示数', async () => {
    state.summary.mockResolvedValue({ ...snapshot(1), openAlerts: 120, outboxRetryBacklog: 2 })
    const { vm, wrapper } = render()
    await flushPromises()
    expect(vm.opsTab.value).toBe('daily')
    expect(vm.attentionBadge.value).toEqual({ count: 2, tone: 'warning', hasUrgent: false })
    wrapper.unmount()
  })

  it('URL 指定 ?tab=trend 时保持在趋势页签，不被严重告警覆盖', async () => {
    state.route.query = { tab: 'trend' }
    state.summary.mockResolvedValue({ ...snapshot(0), criticalAlerts: 4 })
    const { vm, wrapper } = render()
    await flushPromises()
    expect(vm.opsTab.value).toBe('trend')
    expect(vm.attentionBadge.value).toEqual({ count: 1, tone: 'danger', hasUrgent: true })
    wrapper.unmount()
  })

  it('URL 带 ?onboarding=1 或兼容旧 ?tab=onboarding 时保持默认今日运行并展开引导抽屉', async () => {
    state.route.query = { onboarding: '1' }
    state.summary.mockResolvedValue({ ...snapshot(0), failedJobs: 3 })
    const { vm, wrapper } = render()
    await flushPromises()
    expect(vm.opsTab.value).toBe('daily')
    expect(vm.onboardingDrawerOpen.value).toBe(true)

    vm.closeOnboardingDrawer()
    expect(vm.onboardingDrawerOpen.value).toBe(false)
    expect(state.routerReplace).toHaveBeenCalledWith({ query: {} })
    wrapper.unmount()
  })

  it('用户手动切页签后同步 URL，且后续刷新出现新异常也不会把用户强行拉回待处理', async () => {
    state.summary
      .mockResolvedValueOnce(snapshot(1))
      .mockResolvedValueOnce({ ...snapshot(1), failedJobs: 5 })
    const { vm, wrapper } = render()
    await flushPromises()
    expect(vm.opsTab.value).toBe('daily')

    vm.selectTab('dist')
    await flushPromises()
    expect(vm.opsTab.value).toBe('dist')
    expect(state.routerReplace).toHaveBeenCalledWith({ query: { tab: 'dist' } })

    await vm.load()
    await flushPromises()
    expect(vm.opsTab.value).toBe('dist')
    expect(vm.attentionBadge.value).toEqual({ count: 1, tone: 'danger', hasUrgent: true })
    wrapper.unmount()
  })

  it('切换租户时保持默认停在今日运行，并按新租户实时更新待办角标', async () => {
    state.summary.mockImplementation((tenant: string) =>
      Promise.resolve(tenant === 'tenant-a' ? { ...snapshot(0), failedJobs: 3 } : snapshot(1)),
    )
    const { vm, wrapper } = render()
    await flushPromises()
    expect(vm.opsTab.value).toBe('daily')
    expect(vm.attentionBadge.value).toEqual({ count: 1, tone: 'danger', hasUrgent: true })

    state.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(vm.opsTab.value).toBe('daily')
    expect(vm.attentionBadge.value).toEqual({ count: 0, tone: null, hasUrgent: false })
    wrapper.unmount()
  })
})
