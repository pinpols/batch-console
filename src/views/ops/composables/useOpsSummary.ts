import { ROUTE_PATHS } from '@/constants/routes'
import { ref, computed, watch } from 'vue'
import { getActivePinia } from 'pinia'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElNotification } from 'element-plus'
import { getOpsSummary } from '@/api/ops'
import { AUTHORITY_ROLES } from '@/constants/role'
import { useAuthStore } from '@/stores/auth'
import { useTenantStore } from '@/stores/tenant'
import { useTenantReload } from '@/composables/useTenantReload'
import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
import {
  getDashboardBundle,
  getDashboardPeriodComparison,
  getDashboardRealtimeTrends,
  getDashboardSlaReport,
  getDashboardTenantUsage,
  getDashboardWeeklyJobs,
  type ConsolePeriodComparisonResponse,
  type DashboardLineMetric,
  type ConsoleRealtimeTrendResponse,
  type DashboardBundle,
} from '@/api/dashboard'
import { getSchedulerSnapshot, getSchedulerSnapshotHistory } from '@/api/scheduler'
import { useChartTheme } from '@/composables/useChartTheme'
import { logError } from '@/utils/logger'
import type {
  ConsoleOpsSummaryResponse,
  ConsoleSchedulerSnapshotHistoryResponse,
  ConsoleSchedulerSnapshotResponse,
} from '@/types/console-api'
import {
  isOnboardingDrawerRequested,
  normalizeOpsTab,
  resolveInitialOpsTab,
  summarizeAttention,
  type OpsTab,
} from '../attention'
import { emptyOption } from '@/composables/useChartOptions'
import {
  buildDistributionAndGaugeOptions,
  buildSchedulerHistoryChartOption,
  buildTrendChartOptions,
  resolveTrendRangeSpec,
  type OpsTrendRangeKey,
} from './opsSummaryCharts'

export type { OpsTrendRangeKey }

export function useOpsSummary() {
  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const auth = getActivePinia() ? useAuthStore() : null
  const tenant = useTenantStore()
  const canViewPlatformOverview = computed(
    () =>
      Boolean(auth?.hasPermission(AUTHORITY_ROLES.ADMIN)) ||
      Boolean(auth?.hasPermission(AUTHORITY_ROLES.AUDITOR)),
  )
  const summaryScope = useTenantRequestScope()
  const chartScope = useTenantRequestScope()
  const extraScope = useTenantRequestScope()
  const schedulerScope = useTenantRequestScope()

  // ---- 核心状态 ----
  const loading = ref(Boolean(tenant.tenantId))
  const loadError = ref(false)
  const summary = ref<ConsoleOpsSummaryResponse | null>(null)
  const attentionBadge = computed(() => summarizeAttention(summary.value))

  // ---- 页签与时间范围（默认停留在今日运行，用户手动切换后锁定并同步 URL） ----
  const readRouteTab = () => route?.query?.tab
  const hasExplicitTab = normalizeOpsTab(readRouteTab()) !== null
  const onboardingDrawerOpen = ref(isOnboardingDrawerRequested(route?.query))

  const opsTab = ref<OpsTab>(
    resolveInitialOpsTab({
      routeTab: readRouteTab(),
      summary: null,
      canViewPlatformOverview: canViewPlatformOverview.value,
      hasTenant: Boolean(tenant.tenantId),
    }),
  )
  let autoTabResolved = hasExplicitTab
  let userPinnedTab = hasExplicitTab
  let applyingAutoTab = false
  const rangeKey = ref<OpsTrendRangeKey>('6h')

  function applyAutoTab(next: OpsTab) {
    applyingAutoTab = true
    opsTab.value = next
    applyingAutoTab = false
  }

  function syncRouteTab(tab: OpsTab) {
    if (typeof router?.replace !== 'function') return
    if (route?.path && route.path !== ROUTE_PATHS.opsSummary) return
    if (route?.query?.tab === tab) return
    void router.replace({
      query: {
        ...(route?.query ?? {}),
        tab,
      },
    })
  }

  function selectTab(tab: OpsTab) {
    userPinnedTab = true
    autoTabResolved = true
    if (opsTab.value !== tab) {
      opsTab.value = tab
    }
    syncRouteTab(tab)
  }

  function openOnboardingDrawer() {
    onboardingDrawerOpen.value = true
  }

  function clearOnboardingQuery() {
    if (typeof router?.replace !== 'function') return
    if (route?.path && route.path !== ROUTE_PATHS.opsSummary) return
    if (!isOnboardingDrawerRequested(route?.query)) return
    const nextQuery = { ...(route?.query ?? {}) }
    delete nextQuery.onboarding
    if (nextQuery.tab === 'onboarding') {
      nextQuery.tab = opsTab.value
    }
    void router.replace({ query: nextQuery })
  }

  function closeOnboardingDrawer() {
    onboardingDrawerOpen.value = false
    clearOnboardingQuery()
  }

  // ---- 图表与增强数据状态 ----
  const chartsLoading = ref(false)
  const jobsTrendOption = ref<Record<string, unknown>>({})
  const alertsTrendOption = ref<Record<string, unknown>>({})
  const slaTrendOption = ref<Record<string, unknown>>({})
  const failRateTrendOption = ref<Record<string, unknown>>({})
  const schedulerHistoryOption = ref<Record<string, unknown>>(emptyOption(t('common.loading')))
  const triggerTypeTopNOption = ref<Record<string, unknown>>({})
  const workerLoadTopNOption = ref<Record<string, unknown>>({})
  const hotWorkersOption = ref<Record<string, unknown>>({})
  const workerCapacityOption = ref<Record<string, unknown>>({})
  const jobStatusOption = ref<Record<string, unknown>>({})
  const workerStatusOption = ref<Record<string, unknown>>({})
  const alertSeverityOption = ref<Record<string, unknown>>({})
  const outboxHealthOption = ref<Record<string, unknown>>({})
  const slaGaugeOption = ref<Record<string, unknown>>(
    emptyOption(t('common.loading'), { axes: false }),
  )

  const { isDark, chartTheme } = useChartTheme()
  const latestBundle = ref<DashboardBundle | null>(null)
  const latestRealtime = ref<ConsoleRealtimeTrendResponse | null>(null)
  const dailyComparison = ref<ConsolePeriodComparisonResponse | null>(null)
  const trendComparison = ref<ConsolePeriodComparisonResponse | null>(null)
  const schedulerSnapshot = ref<ConsoleSchedulerSnapshotResponse | null>(null)
  const schedulerSnapshotLoading = ref(false)
  const schedulerSnapshotFailed = ref(false)
  const schedulerHistory = ref<ConsoleSchedulerSnapshotHistoryResponse[]>([])
  const schedulerHistoryLoading = ref(false)
  const schedulerHistoryFailed = ref(false)

  const workerCapacitySummary = computed(() => latestBundle.value?.workerCapacitySummary ?? null)
  // 今日运行页签不保留整包聚合（切走即丢弃），近 7 天迷你图需独立数据源，否则刷新后图表被清空
  const dailyWeeklyJobs = ref<DashboardLineMetric | null>(null)
  const weeklyJobsTrend = computed(() => dailyWeeklyJobs.value ?? latestBundle.value?.jobs ?? null)
  const slaSummary = computed(() => {
    const sla = latestBundle.value?.sla
    if (!sla) return null
    const onTime = sla.onTimeTotal ?? sla.series.onTime.reduce((a, b) => a + b, 0)
    const breached = sla.breachedTotal ?? sla.series.violation.reduce((a, b) => a + b, 0)
    return {
      onTime,
      breached,
      totalWithSla: sla.totalWithSla,
      avgDurationSeconds: sla.avgDurationSeconds ?? null,
    }
  })

  // ---- 扩展面板 ----
  const extraLoading = ref(false)
  const slaReport = ref<unknown>(null)
  const tenantUsage = ref<unknown>(null)
  const slaReportError = ref<unknown>(null)
  const tenantUsageError = ref<unknown>(null)

  function applyChartOptions(dark: boolean) {
    if (!latestBundle.value) return
    const trends = buildTrendChartOptions({
      bundle: latestBundle.value,
      realtime: latestRealtime.value,
      summary: summary.value,
      dark,
      t,
    })
    jobsTrendOption.value = trends.jobsTrendOption
    alertsTrendOption.value = trends.alertsTrendOption
    slaTrendOption.value = trends.slaTrendOption
    failRateTrendOption.value = trends.failRateTrendOption

    const dist = buildDistributionAndGaugeOptions({
      bundle: latestBundle.value,
      summary: summary.value,
      dark,
      t,
    })
    triggerTypeTopNOption.value = dist.triggerTypeTopNOption
    workerLoadTopNOption.value = dist.workerLoadTopNOption
    hotWorkersOption.value = dist.hotWorkersOption
    workerCapacityOption.value = dist.workerCapacityOption
    jobStatusOption.value = dist.jobStatusOption
    workerStatusOption.value = dist.workerStatusOption
    alertSeverityOption.value = dist.alertSeverityOption
    outboxHealthOption.value = dist.outboxHealthOption
    slaGaugeOption.value = dist.slaGaugeOption

    schedulerHistoryOption.value = schedulerHistoryFailed.value
      ? emptyOption(t('opsTrendExtra.schedulerHistoryFailed'))
      : buildSchedulerHistoryChartOption({ history: schedulerHistory.value, dark, t })
  }

  async function loadSchedulerInsights() {
    const request = schedulerScope.begin()
    if (!request.tenantId) return
    const needSnapshot = opsTab.value === 'dist'
    const needHistory = opsTab.value === 'trend'
    if (!needSnapshot && !needHistory) return

    if (needSnapshot) {
      schedulerSnapshotLoading.value = true
      schedulerSnapshotFailed.value = false
    }
    if (needHistory) {
      schedulerHistoryLoading.value = true
      schedulerHistoryFailed.value = false
    }

    const [snapRes, histRes] = await Promise.allSettled([
      needSnapshot && typeof getSchedulerSnapshot === 'function'
        ? getSchedulerSnapshot(request.tenantId, true)
        : Promise.resolve(null),
      needHistory && typeof getSchedulerSnapshotHistory === 'function'
        ? getSchedulerSnapshotHistory(request.tenantId, 48, true)
        : Promise.resolve(null),
    ])
    if (!schedulerScope.isCurrent(request)) return

    if (needSnapshot) {
      schedulerSnapshotLoading.value = false
      if (snapRes.status === 'fulfilled') {
        schedulerSnapshot.value = snapRes.value
      } else {
        schedulerSnapshot.value = null
        schedulerSnapshotFailed.value = true
      }
    }
    if (needHistory) {
      schedulerHistoryLoading.value = false
      if (histRes.status === 'fulfilled' && Array.isArray(histRes.value)) {
        schedulerHistory.value = histRes.value
        schedulerHistoryOption.value = buildSchedulerHistoryChartOption({
          history: histRes.value,
          dark: isDark.value,
          t,
        })
      } else if (histRes.status === 'rejected') {
        schedulerHistory.value = []
        schedulerHistoryFailed.value = true
        schedulerHistoryOption.value = emptyOption(t('opsTrendExtra.schedulerHistoryFailed'))
      }
    }
  }

  /** 需要趋势/分布聚合（dashboard bundle）的页签；今日运行/待处理只用日环比 */
  function tabNeedsChartBundle(tab: string): boolean {
    return tab === 'trend' || tab === 'dist' || tab === 'extra'
  }

  /** 首屏只拉今日运行所需的日环比，避免 5 个聚合接口 + 实时趋势与首屏请求争抢连接 */
  async function loadDailyComparison() {
    const request = chartScope.begin()
    // 新请求作废了可能在途的聚合请求，其 finally 不再复位 loading，这里显式复位，避免图表页签再也不触发加载
    chartsLoading.value = false
    if (!request.tenantId) return
    const [dayCmp, weeklyJobs] = await Promise.all([
      typeof getDashboardPeriodComparison === 'function'
        ? getDashboardPeriodComparison(request.tenantId, 1).catch(() => null)
        : Promise.resolve(null),
      typeof getDashboardWeeklyJobs === 'function'
        ? getDashboardWeeklyJobs(request.tenantId).catch(() => null)
        : Promise.resolve(null),
    ])
    if (!chartScope.isCurrent(request)) return
    dailyComparison.value = dayCmp
    // 拉取失败时保留上一次的趋势，避免刷新后图表闪成「暂无数据」
    if (weeklyJobs) dailyWeeklyJobs.value = weeklyJobs
  }

  /** 进入需要图表的页签时按需加载；已加载的同范围聚合不重复请求 */
  function ensureChartsForTab(tab: string) {
    if (!summary.value || !tabNeedsChartBundle(tab)) return
    if (latestBundle.value || chartsLoading.value) return
    void loadCharts()
  }

  async function loadCharts() {
    if (!summary.value) return
    if (!tabNeedsChartBundle(opsTab.value)) {
      // 当前页签不展示趋势/分布：丢弃旧聚合，下次进入图表页签再按需拉取
      latestBundle.value = null
      await loadDailyComparison()
      return
    }
    const request = chartScope.begin()
    if (!request.tenantId) return
    const requestedRange = rangeKey.value
    const spec = resolveTrendRangeSpec(requestedRange)
    chartsLoading.value = true
    try {
      const realtimePromise =
        spec.mode === 'realtime' && typeof getDashboardRealtimeTrends === 'function'
          ? getDashboardRealtimeTrends(
              request.tenantId,
              spec.windowHours,
              spec.bucketMinutes,
            ).catch(() => null)
          : Promise.resolve(null)
      const cmpPromise =
        typeof getDashboardPeriodComparison === 'function'
          ? getDashboardPeriodComparison(request.tenantId, spec.comparisonDays).catch(() => null)
          : Promise.resolve(null)
      const dailyCmpPromise =
        spec.comparisonDays === 1
          ? cmpPromise
          : typeof getDashboardPeriodComparison === 'function'
            ? getDashboardPeriodComparison(request.tenantId, 1).catch(() => null)
            : Promise.resolve(null)

      const [bundle, realtime, trendCmp, dayCmp] = await Promise.all([
        getDashboardBundle(request.tenantId, spec.bundleDays),
        realtimePromise,
        cmpPromise,
        dailyCmpPromise,
      ])
      if (!chartScope.isCurrent(request) || rangeKey.value !== requestedRange) return
      latestBundle.value = bundle
      latestRealtime.value = realtime
      trendComparison.value = trendCmp
      dailyComparison.value = dayCmp
      applyChartOptions(isDark.value)
    } catch (e) {
      if (!chartScope.isCurrent(request) || rangeKey.value !== requestedRange) return
      logError('opsSummary.charts.load_failed', {
        reason: e instanceof Error ? e.message : String(e),
      })
      ElMessage.error(t('opsSummary.chartsLoadFailed'))
      const failOpt = emptyOption(t('opsSummary.loadFailed'))
      jobsTrendOption.value = failOpt
      alertsTrendOption.value = failOpt
      slaTrendOption.value = failOpt
      failRateTrendOption.value = failOpt
      triggerTypeTopNOption.value = failOpt
      workerLoadTopNOption.value = failOpt
      hotWorkersOption.value = failOpt
      workerCapacityOption.value = failOpt
      jobStatusOption.value = failOpt
      workerStatusOption.value = failOpt
      alertSeverityOption.value = failOpt
      outboxHealthOption.value = emptyOption(t('opsSummary.loadFailed'), { axes: false })
      slaGaugeOption.value = emptyOption(t('opsSummary.loadFailed'), { axes: false })
    } finally {
      if (chartScope.isCurrent(request)) chartsLoading.value = false
    }
  }

  async function load() {
    const request = summaryScope.begin()
    if (!request.tenantId) return
    loading.value = true
    loadError.value = false
    try {
      const nextSummary = await getOpsSummary(request.tenantId)
      if (!summaryScope.isCurrent(request)) return
      if (!autoTabResolved) {
        applyAutoTab(
          resolveInitialOpsTab({
            routeTab: readRouteTab(),
            summary: nextSummary,
          }),
        )
        autoTabResolved = true
      }
      if (
        opsTab.value === 'extra' &&
        !slaReport.value &&
        !tenantUsage.value &&
        !extraLoading.value
      ) {
        void loadExtraPanels()
      }
      summary.value = nextSummary
      void loadCharts()
      void loadSchedulerInsights()
    } catch {
      if (!summaryScope.isCurrent(request)) return
      summary.value = null
      loadError.value = true
      ElMessage.error(t('opsSummary.summaryLoadFailed'))
    } finally {
      if (summaryScope.isCurrent(request)) loading.value = false
    }
  }

  async function loadExtraPanels() {
    const request = extraScope.begin()
    if (!request.tenantId) return
    extraLoading.value = true
    slaReportError.value = null
    tenantUsageError.value = null
    try {
      const [slaResult, usageResult] = await Promise.allSettled([
        getDashboardSlaReport(request.tenantId),
        getDashboardTenantUsage(request.tenantId),
      ])
      if (!extraScope.isCurrent(request)) return
      if (slaResult.status === 'fulfilled') {
        slaReport.value = slaResult.value
      } else {
        slaReport.value = null
        slaReportError.value = slaResult.reason
      }
      if (usageResult.status === 'fulfilled') {
        tenantUsage.value = usageResult.value
      } else {
        tenantUsage.value = null
        tenantUsageError.value = usageResult.reason
      }
      if (slaReportError.value || tenantUsageError.value) {
        ElNotification.error({
          title: t('opsSummary.extraLoadFailedTitle'),
          message: t('opsSummary.extraLoadFailedMessage'),
          duration: 6000,
        })
      }
    } finally {
      if (extraScope.isCurrent(request)) extraLoading.value = false
    }
  }

  function go(path: string) {
    router.push(path)
  }

  function goFailedJobs() {
    router.push({
      path: ROUTE_PATHS.jobInstances,
      query: { statuses: 'FAILED,PARTIAL_FAILED', range: 'all' },
    })
  }

  watch(
    opsTab,
    (next) => {
      if (!applyingAutoTab) {
        userPinnedTab = true
        autoTabResolved = true
        syncRouteTab(next)
      }
      if (next === 'dist' || next === 'trend') {
        void loadSchedulerInsights()
      }
      ensureChartsForTab(next)
      if (next === 'extra' && !slaReport.value && !tenantUsage.value && !extraLoading.value) {
        void loadExtraPanels()
      }
    },
    { flush: 'sync' },
  )

  watch(
    () => [route?.query?.tab, route?.query?.onboarding] as const,
    ([nextTab, nextOnboarding], [prevTab]) => {
      if (route?.path && route.path !== ROUTE_PATHS.opsSummary) return
      if (isOnboardingDrawerRequested({ tab: nextTab, onboarding: nextOnboarding })) {
        onboardingDrawerOpen.value = true
      }
      const normalizedTab = normalizeOpsTab(nextTab)
      if (normalizedTab) {
        userPinnedTab = true
        autoTabResolved = true
        if (opsTab.value !== normalizedTab) applyAutoTab(normalizedTab)
        return
      }
      if (!nextTab && prevTab) {
        userPinnedTab = false
        autoTabResolved = Boolean(summary.value)
        if (summary.value) {
          applyAutoTab(resolveInitialOpsTab({ summary: summary.value }))
        }
      }
    },
  )

  watch(isDark, (dark) => {
    applyChartOptions(dark)
  })

  watch(rangeKey, () => {
    void loadCharts()
  })

  watch(
    () => tenant.tenantId,
    (tenantId) => {
      if (!userPinnedTab && normalizeOpsTab(readRouteTab()) === null) {
        autoTabResolved = false
      }
      summary.value = null
      latestBundle.value = null
      latestRealtime.value = null
      dailyComparison.value = null
      // 切租户必须清空，防止上一租户的 7 天趋势串到新租户
      dailyWeeklyJobs.value = null
      trendComparison.value = null
      schedulerSnapshot.value = null
      schedulerHistory.value = []
      schedulerSnapshotFailed.value = false
      schedulerHistoryFailed.value = false
      loading.value = Boolean(tenantId)
      loadError.value = false
      chartsLoading.value = false
      extraLoading.value = false
      slaReport.value = null
      tenantUsage.value = null
      slaReportError.value = null
      tenantUsageError.value = null
      const loadingOption = emptyOption(t('common.loading'))
      for (const option of [
        jobsTrendOption,
        alertsTrendOption,
        slaTrendOption,
        failRateTrendOption,
        schedulerHistoryOption,
        triggerTypeTopNOption,
        workerLoadTopNOption,
        hotWorkersOption,
        workerCapacityOption,
        jobStatusOption,
        workerStatusOption,
        alertSeverityOption,
        outboxHealthOption,
      ]) {
        option.value = loadingOption
      }
      slaGaugeOption.value = emptyOption(t('common.loading'), { axes: false })
      if (tenantId && opsTab.value === 'extra') void loadExtraPanels()
    },
    { flush: 'sync' },
  )
  useTenantReload(load)

  return {
    loading,
    loadError,
    summary,
    attentionBadge,
    opsTab,
    onboardingDrawerOpen,
    rangeKey,
    chartsLoading,
    chartTheme,
    jobsTrendOption,
    alertsTrendOption,
    slaTrendOption,
    failRateTrendOption,
    schedulerHistoryOption,
    schedulerHistoryLoading,
    triggerTypeTopNOption,
    workerLoadTopNOption,
    hotWorkersOption,
    workerCapacityOption,
    workerCapacitySummary,
    jobStatusOption,
    workerStatusOption,
    alertSeverityOption,
    outboxHealthOption,
    slaGaugeOption,
    slaSummary,
    weeklyJobsTrend,
    dailyComparison,
    trendComparison,
    schedulerSnapshot,
    schedulerSnapshotLoading,
    schedulerSnapshotFailed,
    extraLoading,
    slaReport,
    tenantUsage,
    slaReportError,
    tenantUsageError,
    load,
    loadCharts,
    loadExtraPanels,
    loadSchedulerInsights,
    selectTab,
    openOnboardingDrawer,
    closeOnboardingDrawer,
    clearOnboardingQuery,
    go,
    goFailedJobs,
  }
}
