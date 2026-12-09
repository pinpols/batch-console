import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElNotification } from 'element-plus'
import { getOpsSummary } from '@/api/ops'
import { useTenantStore } from '@/stores/tenant'
import { useTenantReload } from '@/composables/useTenantReload'
import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
import { getDashboardBundle, getDashboardSlaReport, getDashboardTenantUsage } from '@/api/dashboard'
import { logError } from '@/utils/logger'
import type { ConsoleOpsSummaryResponse } from '@/types/console-api'
import {
  isOnboardingDrawerRequested,
  normalizeOpsTab,
  resolveInitialOpsTab,
  summarizeAttention,
  type OpsTab,
} from '../attention'
import {
  buildLineOption,
  buildStackBarOption,
  buildHorizontalTopNOption,
  buildHorizontalStackedStatusOption,
  buildStatusBarOption,
  buildStatusColumnOption,
  buildPieOption,
  buildGaugeOption,
  emptyOption,
  OPS_CHART_COLORS,
} from './useChartOptions'

export function useOpsSummary() {
  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const tenant = useTenantStore()
  const summaryScope = useTenantRequestScope()
  const chartScope = useTenantRequestScope()
  const extraScope = useTenantRequestScope()

  // ---- 核心状态 ----
  const loading = ref(false)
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
    }),
  )
  let autoTabResolved = hasExplicitTab
  let userPinnedTab = hasExplicitTab
  let applyingAutoTab = false
  const rangeKey = ref<'1h' | '6h' | '24h'>('6h')

  function applyAutoTab(next: OpsTab) {
    applyingAutoTab = true
    opsTab.value = next
    applyingAutoTab = false
  }

  function syncRouteTab(tab: OpsTab) {
    if (typeof router?.replace !== 'function') return
    if (route?.path && route.path !== '/ops/summary') return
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
    if (route?.path && route.path !== '/ops/summary') return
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

  // ---- 图表配置 ----
  const chartsLoading = ref(false)
  // 趋势(trend): 折线/堆叠柱,看时间序列上的变化
  const jobsTrendOption = ref<Record<string, unknown>>({})
  const alertsTrendOption = ref<Record<string, unknown>>({})
  // 历史命名遗留(变量名 outbox 实际显示 SLA),保留为兼容 prop 名;新代码用 slaTrendOption。
  const slaTrendOption = ref<Record<string, unknown>>({})
  const failRateTrendOption = ref<Record<string, unknown>>({})
  // 分布(distribution):按类别使用横条、堆叠条、对比柱和圆环表达
  const triggerTypeTopNOption = ref<Record<string, unknown>>({})
  const workerLoadTopNOption = ref<Record<string, unknown>>({})
  const jobStatusOption = ref<Record<string, unknown>>({})
  const workerStatusOption = ref<Record<string, unknown>>({})
  const alertSeverityOption = ref<Record<string, unknown>>({})
  const outboxHealthOption = ref<Record<string, unknown>>({})
  // 扩展(extra): gauge / 单值
  // 初始 emptyOption('加载中…'),避免 loadCharts 还没跑完时 VChart 拿到 {} 渲染空白卡
  const initialSlaGaugeOption = emptyOption(t('common.loading'), { axes: false })
  const slaGaugeOption = ref<Record<string, unknown>>(initialSlaGaugeOption)

  // 用品牌主题(echarts.ts 里 registerTheme 注册),不再用 echarts 内置 'dark'。
  // 跟 tokens.css 的 --color-primary / 网格灰阶 / SectionCard 暗底配色都对得上。
  const chartTheme = computed(() =>
    document.documentElement.classList.contains('dark') ? 'console-dark' : 'console-light',
  )

  // ---- 扩展面板 ----
  // 注:执行进度(execution-progress)接口要求 jobCode + bizDate 都必填,
  // 本页是租户级概览没法填,曾在这里调用时一直报"参数缺失 (jobCode)"。
  // 已撤掉调用,UI 改成提示用户去 Job 实例详情查看。
  const extraLoading = ref(false)
  const slaReport = ref<unknown>(null)
  const tenantUsage = ref<unknown>(null)
  // 错误态:dashboard 接口失败时上抛,UI 区块据此渲染重试态而不是悄悄渲染 0(误导 oncall)
  const slaReportError = ref<unknown>(null)
  const tenantUsageError = ref<unknown>(null)

  // ---- 操作 ----

  async function loadCharts() {
    if (!summary.value) return
    const request = chartScope.begin()
    if (!request.tenantId) return
    const requestedRange = rangeKey.value
    chartsLoading.value = true
    try {
      const days = requestedRange === '1h' ? 1 : requestedRange === '6h' ? 1 : 7
      const bundle = await getDashboardBundle(request.tenantId, days)
      if (!chartScope.isCurrent(request) || rangeKey.value !== requestedRange) return
      jobsTrendOption.value = buildLineOption({
        x: bundle.jobs.labels.length ? bundle.jobs.labels : [t('opsSummary.legendNow')],
        series: [
          {
            name: t('opsSummary.legendRunning'),
            data: bundle.jobs.series.running.length
              ? bundle.jobs.series.running
              : [Number(summary.value?.runningJobs ?? 0)],
            color: OPS_CHART_COLORS.primary,
            area: true,
          },
          {
            name: t('opsSummary.legendFailed'),
            data: bundle.jobs.series.failed.length
              ? bundle.jobs.series.failed
              : [Number(summary.value?.failedJobs ?? 0)],
            color: OPS_CHART_COLORS.danger,
          },
        ],
      })

      alertsTrendOption.value = buildStackBarOption({
        x: bundle.alerts.labels,
        series: [
          { name: 'OPEN', data: bundle.alerts.series.open, color: OPS_CHART_COLORS.danger },
          { name: 'ACKED', data: bundle.alerts.series.acked, color: OPS_CHART_COLORS.primary },
          { name: 'CLOSED', data: bundle.alerts.series.closed, color: OPS_CHART_COLORS.neutral },
        ],
      })

      slaTrendOption.value = buildLineOption({
        x: bundle.sla.labels,
        series: [
          {
            name: t('opsSummary.legendSlaOnTime'),
            data: bundle.sla.series.onTime,
            color: OPS_CHART_COLORS.success,
            area: true,
          },
          {
            name: t('opsSummary.legendSlaViolation'),
            data: bundle.sla.series.violation,
            color: OPS_CHART_COLORS.danger,
          },
        ],
      })

      // 失败率趋势:failed / (failed + running),用 % 表示;数据全 0 时显示空
      const failRateSeries = bundle.jobs.labels.map((_, i) => {
        const r = bundle.jobs.series.running[i] ?? 0
        const f = bundle.jobs.series.failed[i] ?? 0
        const total = r + f
        return total > 0 ? Math.round((f / total) * 10000) / 100 : 0
      })
      failRateTrendOption.value =
        bundle.jobs.labels.length === 0
          ? emptyOption(t('common.noData'))
          : buildLineOption({
              x: bundle.jobs.labels,
              series: [
                {
                  name: t('opsSummary.legendFailRate'),
                  data: failRateSeries,
                  color: OPS_CHART_COLORS.orange,
                  area: true,
                },
              ],
              yAxisName: '%',
            })

      triggerTypeTopNOption.value =
        bundle.triggerTypes.items.length === 0
          ? emptyOption(t('common.noData'))
          : buildHorizontalTopNOption(bundle.triggerTypes.items, OPS_CHART_COLORS.primary)
      workerLoadTopNOption.value =
        bundle.workerLoads.items.length === 0
          ? emptyOption(t('common.noData'))
          : buildHorizontalTopNOption(bundle.workerLoads.items, OPS_CHART_COLORS.success)

      // 状态分布(数据来源:summary KPI 实时快照)
      const s = summary.value
      const running = Number(s?.runningJobs ?? 0)
      const failed = Number(s?.failedJobs ?? 0)
      const slaBreach = Number(s?.slaBreaches ?? 0)
      jobStatusOption.value =
        running + failed + slaBreach === 0
          ? emptyOption(t('common.noData'))
          : buildHorizontalStackedStatusOption([
              {
                name: t('opsSummary.legendRunning'),
                value: running,
                color: OPS_CHART_COLORS.primary,
              },
              {
                name: t('opsSummary.legendFailed'),
                value: failed,
                color: OPS_CHART_COLORS.danger,
              },
              {
                name: t('opsSummary.legendSlaViolation'),
                value: slaBreach,
                color: OPS_CHART_COLORS.orange,
              },
            ])

      const online = Number(s?.onlineWorkers ?? 0)
      const draining = Number(s?.drainingWorkers ?? 0)
      const offline = Number(s?.offlineWorkers ?? 0)
      workerStatusOption.value =
        online + draining + offline === 0
          ? emptyOption(t('common.noData'))
          : buildStatusColumnOption([
              {
                name: t('opsSummary.legendOnline'),
                value: online,
                color: OPS_CHART_COLORS.success,
              },
              {
                name: t('opsSummary.legendDraining'),
                value: draining,
                color: OPS_CHART_COLORS.warning,
              },
              {
                name: t('opsSummary.legendOffline'),
                value: offline,
                color: OPS_CHART_COLORS.neutral,
              },
            ])

      const openAlerts = Number(s?.openAlerts ?? 0)
      const critical = Number(s?.criticalAlerts ?? 0)
      const otherOpen = Math.max(openAlerts - critical, 0)
      alertSeverityOption.value =
        openAlerts === 0
          ? emptyOption(t('opsSummary.noActiveAlerts'))
          : buildStatusBarOption([
              {
                name: t('opsSummary.legendCritical'),
                value: critical,
                color: OPS_CHART_COLORS.danger,
              },
              {
                name: t('opsSummary.legendOtherOpen'),
                value: otherOpen,
                color: OPS_CHART_COLORS.warning,
              },
            ])

      const retry = Number(s?.outboxRetryBacklog ?? 0)
      const delivFail = Number(s?.outboxDeliveryFailures ?? 0)
      outboxHealthOption.value =
        retry + delivFail === 0
          ? emptyOption(t('opsSummary.outboxHealthy'), { axes: false })
          : buildPieOption({
              items: [
                {
                  name: t('opsSummary.legendRetryBacklog'),
                  value: retry,
                  color: OPS_CHART_COLORS.warning,
                },
                {
                  name: t('opsSummary.legendDeliveryFail'),
                  value: delivFail,
                  color: OPS_CHART_COLORS.danger,
                },
              ],
              innerRadius: '40%',
            })

      // SLA 仪表盘:按时数 / 有 SLA 的正式终态数,百分比
      const onTimeTotal = bundle.sla.series.onTime.reduce((a, b) => a + b, 0)
      const totalWithSla = bundle.sla.totalWithSla
      if (totalWithSla === 0) {
        slaGaugeOption.value = emptyOption(t('opsExtraPanel.noSlaSamples'), { axes: false })
      } else {
        const slaPct = Math.round((onTimeTotal / totalWithSla) * 1000) / 10
        slaGaugeOption.value = buildGaugeOption({
          value: slaPct,
          max: 100,
          unit: '%',
          color:
            slaPct >= 99
              ? OPS_CHART_COLORS.success
              : slaPct >= 95
                ? OPS_CHART_COLORS.warning
                : OPS_CHART_COLORS.danger,
        })
      }
    } catch (e) {
      if (!chartScope.isCurrent(request) || rangeKey.value !== requestedRange) return
      logError('opsSummary.charts.load_failed', {
        reason: e instanceof Error ? e.message : String(e),
      })
      ElMessage.error(t('opsSummary.chartsLoadFailed'))
      jobsTrendOption.value = emptyOption(t('opsSummary.loadFailed'))
      alertsTrendOption.value = emptyOption(t('opsSummary.loadFailed'))
      slaTrendOption.value = emptyOption(t('opsSummary.loadFailed'))
      failRateTrendOption.value = emptyOption(t('opsSummary.loadFailed'))
      triggerTypeTopNOption.value = emptyOption(t('opsSummary.loadFailed'))
      workerLoadTopNOption.value = emptyOption(t('opsSummary.loadFailed'))
      jobStatusOption.value = emptyOption(t('opsSummary.loadFailed'))
      workerStatusOption.value = emptyOption(t('opsSummary.loadFailed'))
      alertSeverityOption.value = emptyOption(t('opsSummary.loadFailed'))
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
      summary.value = nextSummary
      void loadCharts()
    } catch {
      if (!summaryScope.isCurrent(request)) return
      summary.value = null
      ElMessage.error(t('opsSummary.summaryLoadFailed'))
    } finally {
      if (summaryScope.isCurrent(request)) loading.value = false
    }
  }

  async function loadExtraPanels() {
    const request = extraScope.begin()
    if (!request.tenantId) return
    extraLoading.value = true
    // SLA 达标率 gauge 依赖 dashboard bundle,与 SLA 报告 / 租户用量 一起刷,
    // 避免「点了 extra 刷新但 gauge 不动」的不一致体验
    // 注:dashboard 子接口的错误必须保留(以前用 .catch(()=>null) 静默吞,会让 OpsSummary 渲染全 0,
    //     oncall 工程师误判为"昨晚没事"),改为捕获到 *Error ref 让 UI 显式展示加载失败态。
    slaReportError.value = null
    tenantUsageError.value = null
    try {
      const [slaResult, usageResult] = await Promise.allSettled([
        getDashboardSlaReport(request.tenantId),
        getDashboardTenantUsage(request.tenantId),
      ])
      if (!extraScope.isCurrent(request)) return
      // 图表刷新失败 loadCharts 内部已有 ElMessage.error + emptyOption(t('opsSummary.loadFailed')) 兜底,这里 fire-and-forget
      void loadCharts()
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
    // 卡片统计是全量(不限 bizDate)且同时计入 FAILED + PARTIAL_FAILED,
    // 列表必须用 statuses CSV 才能匹配同一计数语义。range=all 清今日锚定。
    router.push({
      path: '/monitor/job-instances',
      query: { statuses: 'FAILED,PARTIAL_FAILED', range: 'all' },
    })
  }

  watch(
    opsTab,
    (next) => {
      if (applyingAutoTab) return
      userPinnedTab = true
      autoTabResolved = true
      syncRouteTab(next)
    },
    { flush: 'sync' },
  )

  watch(
    () => [route?.query?.tab, route?.query?.onboarding] as const,
    ([nextTab, nextOnboarding], [prevTab]) => {
      if (route?.path && route.path !== '/ops/summary') return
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
      // 从 ?tab=xxx 返回干净首页路径时解除手动锁定，按当前汇总重新落点
      if (!nextTab && prevTab) {
        userPinnedTab = false
        autoTabResolved = Boolean(summary.value)
        if (summary.value) {
          applyAutoTab(
            resolveInitialOpsTab({
              summary: summary.value,
            }),
          )
        }
      }
    },
  )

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
      loading.value = false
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
        triggerTypeTopNOption,
        workerLoadTopNOption,
        jobStatusOption,
        workerStatusOption,
        alertSeverityOption,
        outboxHealthOption,
      ])
        option.value = loadingOption
      slaGaugeOption.value = emptyOption(t('common.loading'), { axes: false })
      if (tenantId && opsTab.value === 'extra') void loadExtraPanels()
    },
    { flush: 'sync' },
  )
  useTenantReload(load)

  return {
    // 状态
    loading,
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
    triggerTypeTopNOption,
    workerLoadTopNOption,
    jobStatusOption,
    workerStatusOption,
    alertSeverityOption,
    outboxHealthOption,
    slaGaugeOption,
    extraLoading,
    slaReport,
    tenantUsage,
    slaReportError,
    tenantUsageError,
    // 操作
    load,
    loadCharts,
    loadExtraPanels,
    selectTab,
    openOnboardingDrawer,
    closeOnboardingDrawer,
    clearOnboardingQuery,
    go,
    goFailedJobs,
  }
}
