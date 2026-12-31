<template>
  <PageContainer fit class="ops-viewport">
    <div ref="fitViewportRef" class="fit-dashboard-viewport">
      <div
        class="workspace-card workspace-card--flat-body ops-summary-card fit-dashboard"
        :class="{ 'fit-dashboard--fallback': fitFallback }"
        :style="fitStyle"
      >
        <div class="workspace-card__bar">
          <div class="workspace-card__bar-left">
            <el-tabs
              v-if="summary || isPlatformScopeUser"
              :model-value="opsTab"
              class="pill-tabs pill-tabs--nav-only ops-tabs"
              @update:model-value="onTabSelect"
            >
              <el-tab-pane
                v-if="isPlatformScopeUser"
                :label="t('opsSummary.tabPlatform')"
                name="platform"
              />
              <el-tab-pane :label="t('opsSummary.tabDaily')" name="daily" />
              <el-tab-pane name="attention">
                <template #label>
                  <span class="pill-tab-label">
                    <span>{{ t('opsSummary.tabAttention') }}</span>
                    <span
                      v-if="attentionBadge.count > 0 && attentionBadge.tone"
                      class="pill-tab-dot"
                      :class="`pill-tab-dot--${attentionBadge.tone}`"
                      :title="attentionBadgeTitle"
                      aria-hidden="true"
                    />
                    <span v-if="attentionBadgeSrText" class="sr-only">
                      {{ attentionBadgeSrText }}
                    </span>
                  </span>
                </template>
              </el-tab-pane>
              <el-tab-pane :label="t('opsSummary.tabTrend')" name="trend" />
              <el-tab-pane :label="t('opsSummary.tabDist')" name="dist" />
              <el-tab-pane :label="t('opsSummary.tabExtra')" name="extra" />
            </el-tabs>
          </div>
          <div class="workspace-card__bar-right">
            <RelatedPageLinks :paths="['/reports', '/observability/usage']" />
            <el-tooltip
              v-if="showOnboardingTrigger"
              :content="onboardingTooltip"
              placement="top"
              :trigger-keys="[]"
            >
              <button
                type="button"
                class="ops-onboarding-trigger"
                :class="{
                  'is-blocked': onboarding.hasBlockedStep.value,
                  'is-active': onboardingDrawerOpen,
                }"
                :data-onboarding="onboardingDrawerOpen ? undefined : 'onboarding-center'"
                :aria-label="onboardingTooltip"
                :aria-expanded="onboardingDrawerOpen"
                @click="openOnboardingDrawer"
              >
                <span class="ops-onboarding-trigger__dot" aria-hidden="true" />
                <span class="ops-onboarding-trigger__label">{{
                  t('opsSummary.tabOnboarding')
                }}</span>
                <span class="ops-onboarding-trigger__badge" aria-hidden="true">
                  {{ onboarding.remainingCount.value }}
                </span>
              </button>
            </el-tooltip>
            <el-button
              :icon="Refresh"
              :loading="loading || refresh.loading.value || activeTabLoading"
              @click="refreshCurrentTab"
            >
              {{ t('opsSummary.btnRefresh') }}
            </el-button>
            <PrintButton />
          </div>
        </div>

        <div class="workspace-card__body ops-summary-body">
          <PlatformTenantOverview
            v-if="opsTab === 'platform' && isPlatformScopeUser"
            ref="platformOverviewRef"
            @enter-tenant-daily="selectTab('daily')"
          />

          <div
            v-else-if="summary"
            class="ops-panels"
            :class="{ 'ops-panels--fit-viewport': isChartFitTab }"
          >
            <AttentionQueue
              v-if="opsTab === 'attention'"
              :summary="summary"
              @open="openAttention"
            />

            <div v-else-if="opsTab === 'daily'" class="ops-daily-stack">
              <template v-if="tenant.tenantId">
                <!-- A1 + C2 + C3: 首屏紧凑运行脉搏条（复用首页已拉取数据，零额外首屏请求） -->
                <OpsDailyPulseBar
                  :summary="summary"
                  :job-total="dailyJobTotal"
                  :sla-on-time="slaSummary?.onTime"
                  :sla-total="slaSummary?.totalWithSla"
                  :worker-capacity-summary="workerCapacitySummary"
                  :period-comparison="dailyComparison"
                  @navigate="go"
                  @failed-jobs="goFailedJobs"
                />

                <!-- 入口受理与消化能力联动预警（仅存在积压超期风险时展示） -->
                <IntakeDigestWarningBar
                  :input="intakeDigestInput"
                  :server-digest="summary.intakeDigest"
                />

                <section class="ops-daily-workspace">
                  <div class="ops-daily-subbar">
                    <StatusSegment
                      role-mode="tablist"
                      class="ops-daily-subtabs"
                      :model-value="dailySubTab"
                      :items="dailySubTabItems"
                      :aria-label="t('opsSummary.tabDaily')"
                      @update:model-value="onDailySubTabSelect"
                    />
                    <div class="ops-daily-subbar__date">
                      <LiveStatusBadge
                        v-if="dailySubTab === 'progress' && dailyProgressLiveStatus"
                        :status="dailyProgressLiveStatus"
                        :last-refreshed-at="dailyProgressLastRefreshedAt"
                        class="ops-daily-subbar__live"
                      />
                      <label class="sr-only" for="ops-daily-biz-date">{{
                        t('dailyProgress.date')
                      }}</label>
                      <el-date-picker
                        id="ops-daily-biz-date"
                        v-model="dailyBizDate"
                        type="date"
                        size="small"
                        value-format="YYYY-MM-DD"
                        :clearable="false"
                        :aria-label="t('dailyProgress.date')"
                      />
                      <el-button size="small" @click="dailyBizDate = todayBusinessDate()">
                        {{ t('dailyProgress.today') }}
                      </el-button>
                    </div>
                  </div>

                  <div
                    class="ops-daily-panel"
                    :class="{ 'is-refreshing': refresh.loading.value }"
                    :aria-busy="refresh.loading.value"
                  >
                    <BusinessDayTimetable
                      v-if="dailySubTab === 'timetable'"
                      ref="timetableRef"
                      v-model:biz-date="dailyBizDate"
                    />
                    <!-- FE-AI-H09: 业务日运行日报与值班交接只读诊断（独立子页签，避免挤占计划与执行首屏） -->
                    <JobInstanceDiagnosisPanel
                      v-else-if="dailySubTab === 'diagnosis' && dailyBizDate"
                      flat
                      target-type="DAILY_REPORT"
                      :instance-id="dailyBizDate"
                      :biz-date="dailyBizDate"
                      :version-key="dailyDiagnosisRefreshKey"
                    />
                    <template v-else>
                      <TenantDailyProgress
                        ref="dailyProgressRef"
                        v-model:biz-date="dailyBizDate"
                        hide-date-picker
                      />
                      <!-- A3 + B3 + C2: 近 7 天作业量/失败率迷你趋势 & 今日文件到达概览 -->
                      <OpsDailyInsights
                        ref="dailyInsightsRef"
                        :weekly-jobs-trend="weeklyJobsTrend"
                        :weekly-comparison="dailyComparison"
                      />
                    </template>
                  </div>
                </section>
              </template>
              <EmptyState v-else :description="t('apiError.selectTenantFirst')" />
            </div>

            <OpsTrendPanel
              v-else-if="opsTab === 'trend'"
              active
              v-model:range-key="rangeKey"
              :charts-loading="chartsLoading"
              :chart-theme="chartTheme"
              :jobs-trend-option="jobsTrendOption"
              :alerts-trend-option="alertsTrendOption"
              :sla-trend-option="slaTrendOption"
              :fail-rate-trend-option="failRateTrendOption"
              :scheduler-history-option="schedulerHistoryOption"
              :scheduler-history-loading="schedulerHistoryLoading"
              :trend-comparison="trendComparison"
            />

            <OpsDistPanel
              v-else-if="opsTab === 'dist'"
              :active="true"
              :charts-loading="chartsLoading"
              :chart-theme="chartTheme"
              :trigger-type-top-n-option="triggerTypeTopNOption"
              :worker-load-top-n-option="workerLoadTopNOption"
              :hot-workers-option="hotWorkersOption"
              :worker-capacity-option="workerCapacityOption"
              :worker-capacity-summary="workerCapacitySummary"
              :job-status-option="jobStatusOption"
              :worker-status-option="workerStatusOption"
              :alert-severity-option="alertSeverityOption"
              :outbox-health-option="outboxHealthOption"
              :scheduler-snapshot="schedulerSnapshot"
              :scheduler-snapshot-loading="schedulerSnapshotLoading"
              :scheduler-snapshot-failed="schedulerSnapshotFailed"
              @retry-scheduler="loadSchedulerInsights"
            />

            <OpsExtraPanel
              v-else-if="opsTab === 'extra'"
              :extra-loading="extraLoading"
              :sla-report="slaReport"
              :tenant-usage="tenantUsage"
              :sla-report-error="slaReportError"
              :tenant-usage-error="tenantUsageError"
              :sla-gauge-option="slaGaugeOption"
              :sla-summary="slaSummary"
              :period-comparison="dailyComparison"
              :chart-theme="chartTheme"
              @load-extra="loadExtraPanels"
            />
          </div>

          <SectionCard v-else-if="loading">
            <el-skeleton :rows="6" animated />
          </SectionCard>

          <TenantSelectGuideCard
            v-else-if="!tenant.tenantId"
            :show-platform-link="isPlatformScopeUser"
            @go-platform="selectTab('platform')"
          />

          <SectionCard v-else-if="loadError">
            <EmptyState variant="error" :description="t('opsSummary.errorDesc')" />
          </SectionCard>
        </div>
      </div>
    </div>

    <el-drawer
      v-if="onboardingDrawerMounted"
      v-model="onboardingDrawerOpen"
      direction="rtl"
      size="var(--drawer-w-md)"
      append-to-body
      destroy-on-close
      class="ops-onboarding-drawer"
      @closed="onOnboardingDrawerClosed"
    >
      <template #header>
        <div class="ops-onboarding-drawer__hd">
          <span
            class="ops-onboarding-drawer__icon"
            :class="{
              'is-done': onboarding.checklist.value.activated,
              'is-blocked': onboarding.hasBlockedStep.value,
            }"
            aria-hidden="true"
          >
            <ListChecks :size="15" />
          </span>
          <span class="ops-onboarding-drawer__title">{{ t('opsSummary.tabOnboarding') }}</span>
          <span
            class="ops-onboarding-drawer__progress"
            :class="{ 'is-done': onboarding.checklist.value.activated }"
          >
            {{
              t('opsSummary.onboardingDrawerProgress', {
                completed: onboarding.checklist.value.completedCount,
                total: onboarding.checklist.value.totalCount,
              })
            }}
          </span>
          <el-button
            size="small"
            text
            :icon="Refresh"
            :loading="onboarding.loading.value"
            class="ops-onboarding-drawer__refresh"
            @click="onboarding.load()"
          >
            {{ t('opsSummary.btnRefresh') }}
          </el-button>
        </div>
      </template>
      <OnboardingCenter
        :state="onboarding"
        embedded
        @navigate="onOnboardingNavigate"
        @dismiss="closeOnboardingDrawer"
      />
    </el-drawer>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, defineAsyncComponent, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
  import { getActivePinia } from 'pinia'
  import { useI18n } from 'vue-i18n'
  import { ListChecks, RefreshCw as Refresh } from '@lucide/vue'
  import JobInstanceDiagnosisPanel from '@/components/diagnosis/JobInstanceDiagnosisPanel.vue'
  import { useRefreshAction } from '@/composables/useRefreshAction'
  import { useFitDashboardScale } from '@/composables/useFitDashboardScale'
  import { useOnboardingChecklist } from '@/composables/useOnboardingChecklist'
  import PageContainer from '@/components/common/PageContainer.vue'
  import RelatedPageLinks from '@/components/common/RelatedPageLinks.vue'
  import PrintButton from '@/components/common/PrintButton.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import LiveStatusBadge from '@/components/common/LiveStatusBadge.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import TenantDailyProgress from './components/TenantDailyProgress.vue'
  import OpsDailyPulseBar from './components/OpsDailyPulseBar.vue'
  import IntakeDigestWarningBar from './components/IntakeDigestWarningBar.vue'
  import { minutesUntilDailyCutoff } from './composables/intakeDigestCapacity'
  import OnboardingCenter from '@/components/onboarding/OnboardingCenter.vue'
  import BusinessDayTimetable from './components/BusinessDayTimetable.vue'
  import AttentionQueue from './components/AttentionQueue.vue'
  import { useOpsSummary } from './composables/useOpsSummary'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import TenantSelectGuideCard from '@/components/common/TenantSelectGuideCard.vue'
  import { todayBusinessDate } from '@/utils/datetime'
  import { isOpsTab, type AttentionAction } from './attention'

  const PlatformTenantOverview = defineAsyncComponent(
    () => import('./components/PlatformTenantOverview.vue'),
  )
  const OpsDailyInsights = defineAsyncComponent(() => import('./components/OpsDailyInsights.vue'))
  const OpsTrendPanel = defineAsyncComponent(() => import('./components/OpsTrendPanel.vue'))
  const OpsDistPanel = defineAsyncComponent(() => import('./components/OpsDistPanel.vue'))
  const OpsExtraPanel = defineAsyncComponent(() => import('./components/OpsExtraPanel.vue'))

  const refresh = useRefreshAction()
  const { t, locale } = useI18n({ useScope: 'global' })
  const onboarding = useOnboardingChecklist()
  const fitViewportRef = ref<HTMLElement | null>(null)
  const { fallback: fitFallback, style: fitStyle } = useFitDashboardScale(fitViewportRef, () => ({
    baseWidth: 1160,
    baseHeight: locale.value === 'en-US' ? 830 : 760,
    minScale: 0.85,
    minReadableFontPx: 11,
    baseMinFontPx: 12,
    minHitPx: 24,
    baseMinHitPx: 30,
  }))

  const {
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
    loadExtraPanels,
    loadSchedulerInsights,
    selectTab,
    openOnboardingDrawer,
    closeOnboardingDrawer,
    clearOnboardingQuery,
    go,
    goFailedJobs,
  } = useOpsSummary()

  // O1: 今日应办严格采信后端 activeBizDate 全状态实例计数（含已成功项），避免完成越多分母越小
  const dailyJobTotal = computed(() =>
    typeof summary.value?.bizDateTotalJobs === 'number' ? summary.value.bizDateTotalJobs : 0,
  )

  const intakeDigestInput = computed(() => {
    const s = summary.value
    const serverDigest = s?.intakeDigest
    if (serverDigest) {
      return {
        backlogCount: serverDigest.backlogCount ?? 0,
        maxConcurrentSlots:
          workerCapacitySummary.value?.totalMaxConcurrent ?? Math.max(0, s?.onlineWorkers ?? 0),
        minutesToCutoff: serverDigest.minutesToCutoff ?? minutesUntilDailyCutoff(),
      }
    }
    const backlogCount = (s?.runningJobs ?? 0) + (s?.notStartedJobs ?? 0) + (s?.waitingJobs ?? 0)
    const maxConcurrentSlots =
      workerCapacitySummary.value?.totalMaxConcurrent ?? Math.max(0, s?.onlineWorkers ?? 0)
    return {
      backlogCount,
      maxConcurrentSlots,
      minutesToCutoff: minutesUntilDailyCutoff(),
    }
  })

  const auth = getActivePinia() ? useAuthStore() : null
  const tenant = useTenantStore()
  const isPlatformScopeUser = computed(
    () =>
      Boolean(auth?.hasPermission(AUTHORITY_ROLES.ADMIN)) ||
      Boolean(auth?.hasPermission(AUTHORITY_ROLES.AUDITOR)),
  )
  const platformOverviewRef = ref<{ load: () => Promise<void>; loading: boolean } | null>(null)
  watch(
    () => [opsTab.value, isPlatformScopeUser.value] as const,
    ([tab, allowed]) => {
      if (tab === 'platform' && !allowed) selectTab('daily')
    },
    { immediate: true },
  )
  const dailySubTab = ref<'timetable' | 'progress' | 'diagnosis'>('progress')
  const dailySubTabItems = computed<StatusSegmentItem[]>(() => [
    { value: 'progress', label: t('opsToday.tabProgress') },
    { value: 'timetable', label: t('opsToday.tabTimetable') },
    { value: 'diagnosis', label: t('opsToday.tabDiagnosis') },
  ])
  function onDailySubTabSelect(next: string) {
    if (next === 'timetable' || next === 'diagnosis') {
      dailySubTab.value = next
    } else {
      dailySubTab.value = 'progress'
    }
  }
  const dailyBizDate = ref(todayBusinessDate())
  const dailyDiagnosisRefreshKey = ref(0)
  const timetableRef = ref<InstanceType<typeof BusinessDayTimetable> | null>(null)
  const dailyProgressRef = ref<InstanceType<typeof TenantDailyProgress> | null>(null)
  // OpsDailyInsights 为异步组件，按其 defineExpose 契约声明最小类型
  const dailyInsightsRef = ref<{ refresh?: () => Promise<void> | void } | null>(null)

  const dailyProgressLiveStatus = computed(() => dailyProgressRef.value?.status ?? null)
  const dailyProgressLastRefreshedAt = computed(
    () => dailyProgressRef.value?.lastRefreshedAt ?? null,
  )

  // 惰性挂载抽屉并在离页(KeepAlive)或导航跳转前同步卸载，杜绝 append-to-body 遮罩残留
  const onboardingDrawerMounted = ref(onboardingDrawerOpen.value)
  watch(onboardingDrawerOpen, (open) => {
    if (open) onboardingDrawerMounted.value = true
  })

  function onOnboardingDrawerClosed() {
    onboardingDrawerMounted.value = false
    clearOnboardingQuery()
  }

  function onOnboardingNavigate() {
    closeOnboardingDrawer()
    onboardingDrawerMounted.value = false
  }

  function forceUnmountOnboardingDrawer() {
    onboardingDrawerOpen.value = false
    onboardingDrawerMounted.value = false
  }

  onDeactivated(forceUnmountOnboardingDrawer)
  onBeforeUnmount(forceUnmountOnboardingDrawer)

  // 全部初始化步骤完成后自动隐藏入口图标，避免对成熟租户造成常驻视觉干扰
  const showOnboardingTrigger = computed(() => onboarding.hasPendingWork.value)

  const onboardingTooltip = computed(() => {
    const params = {
      remaining: onboarding.remainingCount.value,
      completed: onboarding.checklist.value.completedCount,
      total: onboarding.checklist.value.totalCount,
    }
    return onboarding.hasBlockedStep.value
      ? t('opsSummary.onboardingTooltipBlocked', params)
      : t('opsSummary.onboardingTooltip', params)
  })

  const attentionBadgeTitle = computed(() => {
    const { count, tone } = attentionBadge.value
    if (!count || !tone) return ''
    return tone === 'danger'
      ? t('opsSummary.attentionBadgeDanger', { count })
      : t('opsSummary.attentionBadgeWarning', { count })
  })

  const attentionBadgeSrText = computed(() => {
    const { count, tone } = attentionBadge.value
    if (!count || !tone) return ''
    return tone === 'danger'
      ? t('opsSummary.attentionSrDanger')
      : t('opsSummary.attentionSrWarning')
  })

  // 顶部刷新按钮按当前页签分发加载态
  const isChartFitTab = computed(
    () => opsTab.value === 'trend' || opsTab.value === 'dist' || opsTab.value === 'extra',
  )

  const activeTabLoading = computed(() => {
    if (opsTab.value === 'daily') {
      return (dailyProgressRef.value?.loading ?? false) || (timetableRef.value?.loading ?? false)
    }
    if (opsTab.value === 'extra') return extraLoading.value
    if (opsTab.value === 'trend' || opsTab.value === 'dist') return chartsLoading.value
    return false
  })

  function onTabSelect(name: string | number) {
    if (isOpsTab(name)) selectTab(name)
  }

  function openAttention(action: AttentionAction) {
    if (action.kind === 'failedJobs') goFailedJobs()
    else go(action.path)
  }

  /** 顶部刷新按当前页签/子页签收集需刷新的数据源，全部完成后才结束 loading。 */
  async function refreshActiveTarget() {
    if (opsTab.value === 'daily') {
      // 同步刷新汇总，确保页签角标与待办状态保持最新
      const tasks: Array<Promise<unknown> | unknown> = [load()]
      if (dailySubTab.value === 'timetable') {
        tasks.push(timetableRef.value?.refresh())
      } else if (dailySubTab.value === 'diagnosis') {
        // 诊断面板监听 versionKey 自行重拉，面板内展示加载态
        dailyDiagnosisRefreshKey.value += 1
      } else {
        tasks.push(dailyProgressRef.value?.refresh())
        // 异步组件尚未加载完成时 refresh 可能不存在，需做存在性判断
        tasks.push(dailyInsightsRef.value?.refresh?.())
      }
      await Promise.all(tasks)
      return
    }
    if (opsTab.value === 'platform') {
      await platformOverviewRef.value?.load()
      return
    }
    if (opsTab.value === 'extra') {
      await loadExtraPanels()
      return
    }
    await load()
  }

  // 所有页签统一走 useRefreshAction：按钮转圈（最短 280ms）+「已刷新」/「刷新失败」提示，避免部分页签点击无反馈
  function refreshCurrentTab() {
    void refresh.run(refreshActiveTarget).catch(() => undefined)
  }
</script>

<style scoped>
  .ops-tabs {
    margin-top: 0;
  }

  .ops-summary-card {
    flex: 1 0 auto;
    min-height: 0;
  }

  /* ≤1439px 才为看板交互控件补最小命中区，1440×900 参照基线保持不变。 */
  @media (max-width: 1439px) {
    .ops-summary-card :deep(.el-button.is-link) {
      min-height: 27px;
      display: inline-flex;
      align-items: center;
    }

    .ops-summary-card :deep(.status-segment__item) {
      min-height: 27px;
    }

    .ops-summary-card :deep(.timetable__segment) {
      min-width: 24px;
      min-height: 24px;
    }
  }

  .ops-summary-body {
    flex: 1 1 0%;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .ops-panels {
    position: relative;
    flex: 1 1 0%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    margin-top: 0;
    /* 紧凑底部留白，保证一屏内容不因底部 padding 触发多余滚动条 */
    padding-bottom: 2px;
    overflow: visible;
  }

  /* 运行趋势 / 状态分布 / SLA 与用量：按视口高度一屏适配，大小屏自动缩放 */
  .ops-panels--fit-viewport {
    padding-bottom: 0;
  }

  .ops-daily-stack {
    flex: 1 1 0%;
    display: flex;
    flex-direction: column;
    gap: clamp(5px, 0.65dvh, 8px);
    min-height: 0;
  }

  /* 子页签栏与下方内容区合成单一整体工作区卡片，消除顶栏悬浮割裂感 */
  .ops-daily-workspace {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .ops-daily-subbar {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 14px;
    padding: 5px 12px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--surface-recessed) 58%, var(--color-bg-card));
  }

  .ops-daily-subtabs {
    min-width: 0;
  }

  .ops-daily-subbar__date {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .ops-daily-subbar__live {
    margin-right: 4px;
    font-size: var(--font-size-xs);
  }

  .ops-daily-subbar__date :deep(.el-date-editor) {
    width: 136px;
  }

  .ops-daily-panel {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: clamp(5px, 0.65dvh, 8px);
    padding: clamp(6px, 0.75dvh, 9px) 12px;
    min-height: 0;
  }

  /* 手动刷新期间整块内容统一淡出，进度卡/表格/趋势图/时间线/诊断反馈一致；子组件自带的 is-loading 不再叠加 */
  .ops-daily-panel > :deep(*) {
    transition: opacity var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .ops-daily-panel.is-refreshing > :deep(*) {
    opacity: 0.6;
  }

  .ops-daily-panel.is-refreshing :deep(.is-loading) {
    opacity: 1;
  }

  /* 计划与执行卡按内容高度排布，剩余首屏高度交给底部洞察区（趋势图随之拉伸），避免中间出现空白带 */
  .ops-daily-panel :deep(.daily-progress-card) {
    flex: 0 0 auto;
  }

  /* 交接诊断在固定高度工作区内铺满：检查项/规则发现两列向下延展，知识参考与反馈底栏贴底 */
  .ops-daily-panel :deep(.diag-harness-panel) {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
    margin-bottom: 0;
  }

  .ops-daily-panel :deep(.diag-harness-panel > .el-card__body),
  .ops-daily-panel :deep(.diag-harness__body),
  .ops-daily-panel :deep(.diag-harness__primary-grid) {
    flex: 1 1 auto;
  }

  .ops-daily-panel :deep(.diag-harness-panel > .el-card__body) {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  /* 共享诊断面板的视口断点不适用于已缩放的桌面工作区。 */
  .ops-daily-panel :deep(.diag-harness__primary-grid) {
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  }

  .ops-daily-panel :deep(.diag-harness__fact-grid) {
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  }

  .ops-daily-panel :deep(.ops-insights) {
    flex: 1 1 auto;
    min-height: 0;
  }

  /* 嵌入整体工作区后去掉运行时间线自身外框，避免双层边框 */
  .ops-daily-panel :deep(.timetable) {
    border: 0;
    border-radius: 0;
    padding: 0;
    background: transparent;
  }

  .pill-tab-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .pill-tab-dot--danger {
    background: var(--color-danger);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-danger) 24%, transparent);
  }

  .pill-tab-dot--warning {
    background: var(--color-warning);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-warning) 24%, transparent);
  }

  /* 接入清单轻量胶囊入口：中性卡片底 + 语义圆点 + 内嵌计数，全部就绪后由 v-if 自动隐藏 */
  .ops-onboarding-trigger {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: var(--control-height-md);
    padding: 0 9px 0 10px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-button);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .ops-onboarding-trigger:hover,
  .ops-onboarding-trigger.is-active {
    border-color: var(--color-border-strong);
    background: var(--color-bg-hover);
    color: var(--color-text-primary);
  }

  .ops-onboarding-trigger:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .ops-onboarding-trigger__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-primary);
    flex-shrink: 0;
  }

  .ops-onboarding-trigger.is-blocked .ops-onboarding-trigger__dot {
    background: var(--color-warning);
  }

  .ops-onboarding-trigger__label {
    font-weight: 500;
  }

  .ops-onboarding-trigger__badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary-text);
    font-size: var(--font-size-xs);
    font-weight: 600;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .ops-onboarding-trigger.is-blocked .ops-onboarding-trigger__badge {
    background: color-mix(in srgb, var(--color-warning) 16%, transparent);
    color: var(--color-warning-text);
  }

  .ops-onboarding-drawer__hd {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    width: 100%;
  }

  .ops-onboarding-drawer__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: var(--radius-button);
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary-text);
    flex-shrink: 0;
  }

  .ops-onboarding-drawer__icon.is-blocked {
    background: color-mix(in srgb, var(--color-warning) 14%, transparent);
    color: var(--color-warning-text);
  }

  .ops-onboarding-drawer__icon.is-done {
    background: color-mix(in srgb, var(--color-success) 14%, transparent);
    color: var(--color-success-text);
  }

  .ops-onboarding-drawer__title {
    font-size: var(--font-size-md);
    font-weight: 650;
    color: var(--color-text-primary);
  }

  .ops-onboarding-drawer__progress {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .ops-onboarding-drawer__progress.is-done {
    border-color: color-mix(in srgb, var(--color-success) 32%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-success) 10%, transparent);
    color: var(--color-success-text);
  }

  .ops-onboarding-drawer__refresh {
    margin-left: auto;
  }

  @media (prefers-reduced-motion: reduce) {
    .ops-onboarding-trigger {
      transition: none;
    }

    .ops-onboarding-trigger:active {
      transform: none;
    }
  }
</style>
