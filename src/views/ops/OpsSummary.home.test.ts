// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { computed, nextTick, ref } from 'vue'
import zhCN from '@/locales/zh-CN'
import { summarizeAttention, type OpsTab } from './attention'
import OpsSummary from './OpsSummary.vue'

const tenantState = vi.hoisted(() => ({ tenantId: 'tenant-a' as string | null }))
const tabState = vi.hoisted(() => ({ tab: 'daily' as OpsTab }))
const summaryState = vi.hoisted(() => ({
  value: {
    runningJobs: 0,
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
  } as Record<string, number>,
}))
const onboardingState = vi.hoisted(() => ({
  loaded: true,
  activated: false,
  completedCount: 1,
  totalCount: 5,
  hasBlockedStep: false,
  drawerOpen: false,
}))
const refreshSpies = vi.hoisted(() => ({
  daily: vi.fn(),
  onboarding: vi.fn(),
  summary: vi.fn(),
  timetable: vi.fn(),
  insights: vi.fn(),
  feedback: vi.fn(),
  extra: vi.fn(),
  failedJobs: vi.fn(),
  go: vi.fn(),
  selectTab: vi.fn(),
  clearOnboardingQuery: vi.fn(),
}))
vi.mock('@/stores/tenant', () => ({
  useTenantStore: () => ({
    get tenantId() {
      return tenantState.tenantId
    },
  }),
}))
vi.mock('@/composables/useDailyProgress', () => ({
  useDailyProgress: () => ({
    progress: ref(null),
    status: ref('live'),
    loading: ref(false),
    error: ref(null),
    lastRefreshedAt: ref(null),
    refresh: refreshSpies.daily,
  }),
}))
vi.mock('@/composables/useOnboardingChecklist', () => ({
  useOnboardingChecklist: () => {
    const checklist = ref({
      activated: onboardingState.activated,
      completedCount: onboardingState.completedCount,
      totalCount: onboardingState.totalCount,
      steps: onboardingState.hasBlockedStep
        ? [{ id: 'configuration-readiness', status: 'blocked', route: '/config/tenant-package' }]
        : [],
    })
    const loaded = ref(onboardingState.loaded)
    const remainingCount = computed(() =>
      Math.max(0, checklist.value.totalCount - checklist.value.completedCount),
    )
    const hasBlockedStep = computed(() => onboardingState.hasBlockedStep)
    const hasPendingWork = computed(
      () => loaded.value && !checklist.value.activated && remainingCount.value > 0,
    )
    return {
      role: ref('ROLE_ADMIN'),
      evidence: ref({ failedSources: [] }),
      checklist,
      loading: ref(false),
      loaded,
      remainingCount,
      hasBlockedStep,
      hasPendingWork,
      collapsed: ref(false),
      progressPercentage: computed(() =>
        checklist.value.totalCount === 0
          ? 0
          : Math.round((checklist.value.completedCount / checklist.value.totalCount) * 100),
      ),
      load: refreshSpies.onboarding,
      setCollapsed: vi.fn(),
      trackStepAction: vi.fn(),
    }
  },
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
// 顺序点击不受最短 loading 时长与防连点影响，同时断言所有页签都经统一刷新反馈入口
vi.mock('@/composables/useRefreshAction', async () => {
  const { ref } = await import('vue')
  return {
    useRefreshAction: () => ({
      loading: ref(false),
      run: async (fn: () => unknown) => {
        refreshSpies.feedback()
        await fn()
      },
    }),
  }
})
vi.mock('./composables/useOpsSummary', () => ({
  useOpsSummary: () => {
    const opsTab = ref<OpsTab>(tabState.tab)
    const onboardingDrawerOpen = ref(onboardingState.drawerOpen)
    const summary = ref(summaryState.value)
    return {
      loading: ref(false),
      summary,
      opsTab,
      onboardingDrawerOpen,
      attentionBadge: computed(() => summarizeAttention(summary.value as never)),
      rangeKey: ref('7d'),
      chartsLoading: ref(false),
      chartTheme: ref('console-light'),
      jobsTrendOption: ref({}),
      alertsTrendOption: ref({}),
      slaTrendOption: ref({}),
      failRateTrendOption: ref({}),
      schedulerHistoryOption: ref({}),
      schedulerHistoryLoading: ref(false),
      triggerTypeTopNOption: ref({}),
      workerLoadTopNOption: ref({}),
      hotWorkersOption: ref({}),
      workerCapacityOption: ref({}),
      workerCapacitySummary: ref(null),
      jobStatusOption: ref({}),
      workerStatusOption: ref({}),
      alertSeverityOption: ref({}),
      outboxHealthOption: ref({}),
      slaGaugeOption: ref({}),
      slaSummary: ref(null),
      weeklyJobsTrend: ref(null),
      dailyComparison: ref(null),
      trendComparison: ref(null),
      schedulerSnapshot: ref(null),
      schedulerSnapshotLoading: ref(false),
      schedulerSnapshotFailed: ref(false),
      extraLoading: ref(false),
      slaReport: ref(null),
      tenantUsage: ref(null),
      slaReportError: ref(null),
      tenantUsageError: ref(null),
      load: refreshSpies.summary,
      loadCharts: vi.fn(),
      loadExtraPanels: refreshSpies.extra,
      loadSchedulerInsights: vi.fn(),
      selectTab: (next: OpsTab) => {
        opsTab.value = next
        refreshSpies.selectTab(next)
      },
      openOnboardingDrawer: () => {
        onboardingDrawerOpen.value = true
      },
      closeOnboardingDrawer: () => {
        onboardingDrawerOpen.value = false
        refreshSpies.clearOnboardingQuery()
      },
      clearOnboardingQuery: refreshSpies.clearOnboardingQuery,
      go: refreshSpies.go,
      goFailedJobs: refreshSpies.failedJobs,
    }
  },
}))

enableAutoUnmount(afterEach)
afterEach(async () => {
  // 首页的异步子组件可能仍在加载样式，等待模块加载结束后再销毁测试环境。
  await vi.dynamicImportSettled()
  tenantState.tenantId = 'tenant-a'
  tabState.tab = 'daily'
  onboardingState.loaded = true
  onboardingState.activated = false
  onboardingState.completedCount = 1
  onboardingState.totalCount = 5
  onboardingState.hasBlockedStep = false
  onboardingState.drawerOpen = false
  summaryState.value = {
    runningJobs: 0,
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
  }
  vi.clearAllMocks()
})

const slotStub = { template: '<div><slot /></div>' }
const elTabsStub = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<div class="el-tabs-stub"><slot /></div>',
}
const elTabPaneStub = {
  props: ['label', 'name'],
  template:
    '<div class="el-tab-pane-stub" :data-name="name"><slot name="label">{{ label }}</slot></div>',
}
const elDrawerStub = {
  props: ['modelValue'],
  emits: ['update:modelValue', 'closed'],
  template:
    '<div v-if="modelValue" class="el-drawer-stub"><div class="el-drawer-stub__hd"><slot name="header" /></div><div class="el-drawer-stub__body"><slot /></div></div>',
}
const insightsStub = {
  setup(_: unknown, { expose }: { expose: (exposed: Record<string, unknown>) => void }) {
    expose({ refresh: refreshSpies.insights })
  },
  template: '<div class="insights-stub" />',
}
const timetableStub = {
  props: ['bizDate'],
  emits: ['update:bizDate'],
  setup(_: unknown, { expose }: { expose: (exposed: Record<string, unknown>) => void }) {
    expose({ refresh: refreshSpies.timetable, loading: false })
  },
  template: '<div class="timetable-stub" :data-biz-date="bizDate" />',
}

function mountHome() {
  return mount(OpsSummary, {
    global: {
      plugins: [createI18n({ legacy: false, locale: 'zh-CN', messages: { 'zh-CN': zhCN } })],
      stubs: {
        RelatedPageLinks: true,
        PageContainer: slotStub,
        PrintButton: true,
        BusinessDayTimetable: timetableStub,
        OpsDailyInsights: insightsStub,
        JobInstanceDiagnosisPanel: {
          props: ['targetType', 'instanceId', 'bizDate', 'versionKey'],
          template:
            '<div class="daily-diagnosis-stub" :data-target-type="targetType" :data-version-key="String(versionKey ?? \'\')" />',
        },
        OpsTrendPanel: true,
        OpsDistPanel: true,
        OpsExtraPanel: true,
        DocsDrawer: true,
        LiveStatusBadge: true,
        DataState: slotStub,
        ElCard: {
          template:
            '<div class="el-card"><div v-if="$slots.header" class="el-card__header"><slot name="header" /></div><div class="el-card__body"><slot /></div></div>',
        },
        ElButton: { template: '<button><slot /></button>' },
        ElTooltip: slotStub,
        ElDrawer: elDrawerStub,
        ElDatePicker: true,
        ElAlert: true,
        ElProgress: true,
        ElTag: true,
        ElSkeleton: true,
        ElIcon: slotStub,
        ElTabs: elTabsStub,
        ElTabPane: elTabPaneStub,
      },
    },
  })
}

describe('首页收敛 5 页签结构与角标提示', () => {
  it('页签栏位于顶栏左侧且只保留 5 个运维视图，切到趋势时不常驻时刻轨道与待办', () => {
    tabState.tab = 'trend'
    const wrapper = mountHome()
    expect(wrapper.find('.workspace-card__bar-left .ops-tabs').exists()).toBe(true)
    const tabNames = wrapper
      .findAll('.el-tab-pane-stub')
      .map((node) => node.attributes('data-name'))
    expect(tabNames).toEqual(['daily', 'attention', 'trend', 'dist', 'extra'])
    expect(wrapper.find('.timetable-stub').exists()).toBe(false)
    expect(wrapper.find('.ops-board').exists()).toBe(false)
  })

  it('我的待办页签展示异常圆点提示与严重度样式，全 0 时隐藏圆点', () => {
    summaryState.value = { ...summaryState.value, failedJobs: 7, openAlerts: 2198 }
    const dangerWrapper = mountHome()
    const dangerDot = dangerWrapper.get('[data-name="attention"] .pill-tab-dot')
    expect(dangerDot.classes()).toContain('pill-tab-dot--danger')
    dangerWrapper.unmount()

    summaryState.value = { ...summaryState.value, failedJobs: 0, openAlerts: 120 }
    const warningWrapper = mountHome()
    const warningDot = warningWrapper.get('[data-name="attention"] .pill-tab-dot')
    expect(warningDot.classes()).toContain('pill-tab-dot--warning')
    warningWrapper.unmount()

    summaryState.value = { ...summaryState.value, failedJobs: 0, openAlerts: 0 }
    const quietWrapper = mountHome()
    expect(quietWrapper.find('[data-name="attention"] .pill-tab-dot').exists()).toBe(false)
    quietWrapper.unmount()
  })

  it('今日运行页签拆分为计划进度、时刻轨道与交接诊断三个子页签，且共享业务日期', async () => {
    tabState.tab = 'daily'
    const wrapper = mountHome()
    const panels = wrapper.get('.ops-panels')
    const subTabs = panels.findAll('.ops-daily-subtabs [role="tab"]')
    expect(subTabs.map((node) => node.attributes('data-tab'))).toEqual([
      'progress',
      'timetable',
      'diagnosis',
    ])
    expect(panels.find('.timetable-stub').exists()).toBe(false)
    expect(panels.find('.daily-progress-card').exists()).toBe(true)
    expect(panels.find('.el-card__header').exists()).toBe(false)
    await nextTick()
    expect(panels.find('.ops-daily-subbar__date .ops-daily-subbar__live').exists()).toBe(true)

    await panels.get('[data-tab="timetable"]').trigger('click')
    expect(panels.find('.timetable-stub').exists()).toBe(true)
    expect(panels.find('.ops-daily-subbar__date .ops-daily-subbar__live').exists()).toBe(false)
    expect(panels.get('.ops-daily-panel').find('.el-card__header').exists()).toBe(false)

    await panels.findComponent(timetableStub).vm.$emit('update:bizDate', '2026-12-09')
    expect(panels.get('.timetable-stub').attributes('data-biz-date')).toBe('2026-12-09')
  })

  it('快速开始存在未完成项时在顶栏右侧展示带剩余数角标的图标，点击展开抽屉，全部完成后隐藏图标', async () => {
    onboardingState.completedCount = 2
    onboardingState.totalCount = 5
    onboardingState.hasBlockedStep = true
    const wrapper = mountHome()

    const trigger = wrapper.get('.ops-onboarding-trigger')
    expect(trigger.classes()).toContain('is-blocked')
    expect(trigger.get('.ops-onboarding-trigger__badge').text()).toBe('3')
    expect(wrapper.find('.el-drawer-stub').exists()).toBe(false)

    await trigger.trigger('click')
    const drawer = wrapper.get('.el-drawer-stub')
    expect(drawer.get('[data-onboarding="onboarding-center"] h2').text()).toBe('首条链路')
    await drawer.get('.ops-onboarding-drawer__refresh').trigger('click')
    expect(refreshSpies.onboarding).toHaveBeenCalledTimes(1)
    wrapper.unmount()

    onboardingState.activated = true
    onboardingState.completedCount = 5
    onboardingState.totalCount = 5
    onboardingState.hasBlockedStep = false
    const completedWrapper = mountHome()
    expect(completedWrapper.find('.ops-onboarding-trigger').exists()).toBe(false)
    completedWrapper.unmount()
  })

  it('无租户时今日运行不渲染时刻轨道与计划进度', () => {
    tabState.tab = 'daily'
    tenantState.tenantId = null
    const wrapper = mountHome()
    expect(wrapper.find('.timetable-stub').exists()).toBe(false)
    expect(wrapper.get('.ops-panels').text()).not.toContain('租户今日计划与执行')
  })
})

describe('首页我的待办双层看板与顶部刷新分发', () => {
  it('待办事项与运行状态严格互补覆盖 11 项，点击待办与基线卡片分别跳转', async () => {
    tabState.tab = 'attention'
    summaryState.value = {
      ...summaryState.value,
      failedJobs: 2,
      pendingApprovals: 1,
      runningJobs: 4,
      onlineWorkers: 6,
    }
    const wrapper = mountHome()
    const attentionItems = wrapper.findAll('.attention__item')
    const baselineItems = wrapper.findAll('.baseline__item')
    expect(attentionItems).toHaveLength(2)
    expect(baselineItems).toHaveLength(9)
    expect(attentionItems.map((item) => item.get('.attention__title').text())).toEqual([
      '作业运行失败',
      '待审批',
    ])

    await attentionItems[0].trigger('click')
    expect(refreshSpies.failedJobs).toHaveBeenCalledTimes(1)
    await attentionItems[1].trigger('click')
    expect(refreshSpies.go).toHaveBeenCalledWith('/approvals?status=PENDING')
    await baselineItems[0].trigger('click')
    expect(refreshSpies.go).toHaveBeenCalledWith('/monitor/job-instances?status=RUNNING&range=all')
  })

  it('全部为 0 时展示清空状态并平铺 11 项安静基线卡片', () => {
    tabState.tab = 'attention'
    const wrapper = mountHome()
    expect(wrapper.text()).toContain('当前暂无待办')
    expect(wrapper.findAll('.attention__item')).toHaveLength(0)
    expect(wrapper.findAll('.baseline__item')).toHaveLength(11)
    expect(wrapper.findAll('.baseline__dot.is-idle')).toHaveLength(11)
  })

  it('顶部刷新在今日运行页签按当前子页签分发刷新并同步刷新待办汇总', async () => {
    tabState.tab = 'daily'
    const wrapper = mountHome()
    const topRefresh = wrapper.findAll('button').find((button) => button.text() === '刷新')
    await topRefresh!.trigger('click')
    expect(refreshSpies.daily).toHaveBeenCalledTimes(1)
    // 文件到达概览卡不再自带刷新按钮，由顶部刷新在计划与执行子页签一并刷新
    expect(refreshSpies.insights).toHaveBeenCalledTimes(1)
    expect(refreshSpies.timetable).not.toHaveBeenCalled()
    expect(refreshSpies.summary).toHaveBeenCalledTimes(1)

    await wrapper.get('.ops-panels [data-tab="timetable"]').trigger('click')
    await topRefresh!.trigger('click')
    expect(refreshSpies.timetable).toHaveBeenCalledTimes(1)
    expect(refreshSpies.summary).toHaveBeenCalledTimes(2)

    await wrapper.get('.ops-panels [data-tab="diagnosis"]').trigger('click')
    expect(wrapper.get('.daily-diagnosis-stub').attributes('data-version-key')).toBe('0')
    await topRefresh!.trigger('click')
    expect(wrapper.get('.daily-diagnosis-stub').attributes('data-version-key')).toBe('1')
    expect(refreshSpies.summary).toHaveBeenCalledTimes(3)
    // 三个子页签的刷新都有统一反馈（转圈 + 已刷新提示）
    expect(refreshSpies.feedback).toHaveBeenCalledTimes(3)
  })

  it('顶部刷新在 SLA 与用量页签刷新扩展面板并给出统一反馈', async () => {
    tabState.tab = 'extra'
    const wrapper = mountHome()
    const topRefresh = wrapper.findAll('button').find((button) => button.text() === '刷新')
    await topRefresh!.trigger('click')
    expect(refreshSpies.extra).toHaveBeenCalled()
    expect(refreshSpies.feedback).toHaveBeenCalledTimes(1)
  })

  it('顶部刷新在我的待办页签刷新汇总', async () => {
    tabState.tab = 'attention'
    const wrapper = mountHome()
    const topRefresh = wrapper.findAll('button').find((button) => button.text() === '刷新')
    await topRefresh!.trigger('click')
    expect(refreshSpies.summary).toHaveBeenCalledTimes(1)
    expect(refreshSpies.timetable).not.toHaveBeenCalled()
  })
})
