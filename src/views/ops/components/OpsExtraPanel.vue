<template>
  <SectionCard class="extra-panel-card">
    <div class="extra-panels">
      <!-- A5 + C2: SLA 仪表盘 + 右侧 4 项核心伴随指标与较昨日变化（首行左半幅） -->
      <section class="extra-block extra-block--gauge extra-block--half">
        <div class="extra-block__head">
          <h4 class="extra-title" :title="t('reportExportHub.trendWindowHint')">
            {{ t('opsExtraPanel.slaGaugeTitle') }}
          </h4>
          <span
            v-if="slaRateDeltaBadge"
            class="sla-delta-pill"
            :class="`sla-delta-pill--${slaRateDeltaBadge.tone}`"
          >
            {{ slaRateDeltaBadge.text }}
          </span>
        </div>
        <div class="gauge-layout" :class="{ 'gauge-layout--split': hasSlaMetrics }">
          <div class="extra-chart-stage">
            <VChart
              class="chart chart--gauge"
              :option="slaGaugeOption"
              :theme="chartTheme"
              autoresize
            />
          </div>
          <div v-if="hasSlaMetrics" class="sla-companion-metrics">
            <div class="sla-metric-tile">
              <span class="sla-metric-tile__label">{{ t('opsExtraEnhanced.slaOnTime') }}</span>
              <strong class="sla-metric-tile__val sla-metric-tile__val--success">
                {{ slaMetrics.onTime.toLocaleString() }}
              </strong>
            </div>
            <div class="sla-metric-tile">
              <span class="sla-metric-tile__label">{{ t('opsExtraEnhanced.slaBreached') }}</span>
              <strong
                class="sla-metric-tile__val"
                :class="{ 'sla-metric-tile__val--danger': slaMetrics.breached > 0 }"
              >
                {{ slaMetrics.breached.toLocaleString() }}
              </strong>
            </div>
            <div class="sla-metric-tile">
              <span class="sla-metric-tile__label">{{ t('opsExtraEnhanced.slaSamples') }}</span>
              <strong class="sla-metric-tile__val">
                {{ slaMetrics.totalWithSla.toLocaleString() }}
              </strong>
            </div>
            <div class="sla-metric-tile">
              <span class="sla-metric-tile__label">{{ t('opsExtraEnhanced.slaAvgDuration') }}</span>
              <strong class="sla-metric-tile__val">
                {{ formatDuration(slaMetrics.avgDurationSeconds) }}
              </strong>
            </div>
          </div>
        </div>
      </section>

      <!-- 首行右半幅：租户资源用量（含 4 项资产卡片 + 柱图） -->
      <section class="extra-block extra-block--half">
        <h4 class="extra-title">{{ t('opsExtraPanel.tenantUsage') }}</h4>
        <p class="extra-subtitle">
          {{ t('opsExtraPanel.tenantUsageSummary', { days: usagePeriod }) }}
        </p>
        <div v-if="usageValues.some((item) => item.value > 0)" class="usage-split">
          <div class="usage-assets">
            <div v-for="asset in usageAssetMetrics" :key="asset.name" class="usage-asset-chip">
              <span class="usage-asset-chip__label">{{ asset.name }}</span>
              <strong class="usage-asset-chip__val">{{ asset.value.toLocaleString() }}</strong>
            </div>
          </div>
          <div class="extra-chart-stage">
            <VChart class="chart" :option="tenantUsageOption" :theme="chartTheme" autoresize />
          </div>
        </div>
        <div v-else class="extra-chart-stage">
          <div v-if="extraLoading" class="chart-loading" role="status">
            {{ t('common.loading') }}
          </div>
          <EmptyState
            v-else-if="props.tenantUsageError"
            variant="error"
            :description="t('opsSummary.extraLoadFailedMessage')"
          >
            <template #action>
              <el-button type="primary" :loading="extraLoading" @click="emit('loadExtra')">
                {{ t('common.retry') }}
              </el-button>
            </template>
          </EmptyState>
          <EmptyState v-else :description="t('opsExtraPanel.emptyData')" />
        </div>
      </section>

      <!-- 次行 3 等分：SLA 达成率 Top + 最近执行状态 + 最慢作业耗时 -->
      <section class="extra-block extra-block--third">
        <h4 class="extra-title">{{ t('opsExtraPanel.slaReport') }}</h4>
        <p class="extra-subtitle">{{ t('opsExtraPanel.slaReportSummary', { days: slaPeriod }) }}</p>
        <div class="extra-chart-stage">
          <VChart
            v-if="attainmentRows.length"
            class="chart"
            :option="slaReportOption"
            :theme="chartTheme"
            autoresize
          />
          <div v-else-if="extraLoading" class="chart-loading" role="status">
            {{ t('common.loading') }}
          </div>
          <EmptyState
            v-else-if="props.slaReportError"
            variant="error"
            :description="t('opsSummary.extraLoadFailedMessage')"
          >
            <template #action>
              <el-button type="primary" :loading="extraLoading" @click="emit('loadExtra')">
                {{ t('common.retry') }}
              </el-button>
            </template>
          </EmptyState>
          <EmptyState v-else :description="t('opsExtraPanel.emptyData')" />
        </div>
      </section>

      <section class="extra-block extra-block--third">
        <div class="recent-run-toolbar">
          <div>
            <h4 class="extra-title">{{ t('opsExtraPanel.execProgress') }}</h4>
            <p class="extra-subtitle">
              {{ t('opsExtraPanel.recentRunsSummary', { count: recentRunLimit }) }}
            </p>
          </div>
          <el-select
            v-model="recentRunLimit"
            size="small"
            class="recent-run-limit"
            :aria-label="t('opsExtraPanel.recentRunsLimit')"
          >
            <el-option
              v-for="count in recentRunLimits"
              :key="count"
              :label="String(count)"
              :value="count"
            />
          </el-select>
        </div>
        <div class="extra-chart-stage">
          <VChart
            v-if="recentRunRows.length && !recentRunsLoading"
            class="chart"
            :option="recentRunsOption"
            :theme="chartTheme"
            autoresize
          />
          <EmptyState
            v-else-if="recentRunsFailed && !recentRunsLoading"
            variant="error"
            :description="recentRunsMessage"
          >
            <template #action>
              <el-button type="primary" :loading="recentRunsLoading" @click="loadRecentInstances">
                {{ t('common.retry') }}
              </el-button>
            </template>
          </EmptyState>
          <EmptyState v-else-if="!recentRunsLoading" :description="recentRunsMessage" />
          <div v-else class="chart-loading" role="status">{{ t('common.loading') }}</div>
        </div>
        <div class="recent-run-footer">
          <el-button link type="primary" @click="goToInstances">
            {{ t('opsExtraPanel.linkJobInstances') }}
          </el-button>
        </div>
      </section>

      <!-- A5: 最慢作业平均 vs 最大耗时对比图（复用 slaReport.jobs，零额外请求） -->
      <section class="extra-block extra-block--third extra-block--slowest">
        <h4 class="extra-title">{{ t('opsExtraEnhanced.slowestJobsTitle') }}</h4>
        <p class="extra-subtitle">
          {{ t('opsExtraEnhanced.slowestJobsSubtitle', { days: slaPeriod }) }}
        </p>
        <div class="extra-chart-stage">
          <VChart
            v-if="slowestJobRows.length"
            class="chart"
            :option="slowestJobsOption"
            :theme="chartTheme"
            autoresize
          />
          <div v-else-if="extraLoading" class="chart-loading" role="status">
            {{ t('common.loading') }}
          </div>
          <EmptyState v-else :description="t('opsExtraEnhanced.slowestEmpty')" />
        </div>
      </section>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
  import { ROUTE_PATHS } from '@/constants/routes'
  import '@/charts/echarts'
  import { computed, onMounted, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { fmtDurationSeconds } from '@/utils/datetime'
  import VChart from 'vue-echarts'
  import SectionCard from '@/components/common/SectionCard.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { jobApi } from '@/api/job'
  import type { ConsolePeriodComparisonResponse } from '@/api/dashboard'
  import type { ConsoleJobInstanceResponse } from '@/types/console-api'
  import { useTenantStore } from '@/stores/tenant'
  import { useChartTheme } from '@/composables/useChartTheme'
  import {
    buildGroupedBarOption,
    buildHorizontalTopNOption,
    buildStatusBarOption,
    buildStatusColumnOption,
  } from '@/composables/useChartOptions'
  import { slaAttainmentRows } from './slaAttainment'
  import { ElMessage } from 'element-plus'

  type SlaJob = {
    jobCode?: string
    jobName?: string | null
    totalInstances?: number
    successCount?: number
    failedCount?: number
    slaBreached?: number
    slaOnTime?: number
    slaTotalWithSla?: number
    avgDurationSeconds?: number | null
    maxDurationSeconds?: number | null
  }

  interface SlaSummaryMetrics {
    onTime: number
    breached: number
    totalWithSla: number
    avgDurationSeconds: number | null
  }

  const props = defineProps<{
    extraLoading: boolean
    slaReport: unknown
    tenantUsage: unknown
    slaReportError: unknown
    tenantUsageError: unknown
    slaGaugeOption: Record<string, unknown>
    slaSummary?: SlaSummaryMetrics | null
    periodComparison?: ConsolePeriodComparisonResponse | null
    chartTheme: string | undefined
  }>()
  const emit = defineEmits<{ loadExtra: [] }>()
  const { t } = useI18n({ useScope: 'global' })
  const { chartPalette } = useChartTheme()
  const tenant = useTenantStore()
  const router = useRouter()
  const recentRunLimits = [10, 20, 50]
  const recentRunLimit = ref(10)
  const recentInstances = ref<ConsoleJobInstanceResponse[]>([])
  const recentRunsLoading = ref(false)
  const recentRunsFailed = ref(false)
  let recentRunsRequestId = 0

  const slaData = computed(() => asRecord(props.slaReport))
  const slaRows = computed<SlaJob[]>(() => asArray<SlaJob>(slaData.value.jobs))
  const attainmentRows = computed(() => slaAttainmentRows(slaRows.value))
  const slaPeriod = computed(() => Number(slaData.value.periodDays) || 7)
  const usageData = computed(() => asRecord(props.tenantUsage))
  const usagePeriod = computed(() => Number(usageData.value.periodDays) || 7)

  const slaMetrics = computed<SlaSummaryMetrics>(() => {
    if (props.slaSummary) return props.slaSummary
    let onTime = 0
    let breached = 0
    let totalWithSla = 0
    let avgWeighted = 0
    let avgWeight = 0
    for (const row of slaRows.value) {
      onTime += Number(row.slaOnTime ?? 0)
      breached += Number(row.slaBreached ?? 0)
      totalWithSla += Number(row.slaTotalWithSla ?? 0)
      const inst = Number(row.totalInstances ?? 0)
      if (row.avgDurationSeconds != null && inst > 0) {
        avgWeighted += Number(row.avgDurationSeconds) * inst
        avgWeight += inst
      }
    }
    return {
      onTime,
      breached,
      totalWithSla,
      avgDurationSeconds: avgWeight > 0 ? Math.round((avgWeighted / avgWeight) * 10) / 10 : null,
    }
  })

  const hasSlaMetrics = computed(
    () => slaMetrics.value.totalWithSla > 0 || slaMetrics.value.avgDurationSeconds != null,
  )

  const slaRateDeltaBadge = computed(() => {
    const rate = props.periodComparison?.slaAttainmentRate
    if (!rate || rate.deltaPoints == null) return null
    if (rate.deltaPoints === 0) {
      return {
        text: `${t('opsPulse.deltaVsYesterday')} ${t('opsPulse.deltaFlat')}`,
        tone: 'neutral',
      }
    }
    const sign = rate.deltaPoints > 0 ? '+' : ''
    return {
      text: `${t('opsPulse.deltaVsYesterday')} ${sign}${rate.deltaPoints}pp`,
      tone: rate.deltaPoints > 0 ? 'success' : 'danger',
    }
  })

  function formatDuration(seconds: number | null): string {
    return fmtDurationSeconds(seconds)
  }

  const slaReportOption = computed(() => {
    const palette = chartPalette.value
    const lowestAttainmentRows = [...attainmentRows.value]
      .sort((a, b) => a.value - b.value)
      .slice(0, 8)
    return buildHorizontalTopNOption(
      lowestAttainmentRows.map((row) => ({
        name: row.name,
        value: row.value,
        color:
          row.value >= 99 ? palette.success : row.value >= 95 ? palette.warning : palette.danger,
      })),
      palette.success,
      '',
      '%',
    )
  })

  // A5: 按最大耗时降序取 Top 8 最慢作业
  const slowestJobRows = computed(() =>
    slaRows.value
      .map((row) => ({
        name: row.jobName?.trim() || row.jobCode || '—',
        avg: Number(row.avgDurationSeconds ?? 0),
        max: Number(row.maxDurationSeconds ?? 0),
      }))
      .filter((row) => row.max > 0 || row.avg > 0)
      .sort((a, b) => b.max - a.max || b.avg - a.avg)
      .slice(0, 8),
  )

  const slowestJobsOption = computed(() => {
    const palette = chartPalette.value
    return buildGroupedBarOption({
      x: slowestJobRows.value.map((r) => r.name),
      yAxisName: 's',
      showLabel: true,
      labelSuffix: 's',
      series: [
        {
          name: t('opsExtraEnhanced.slowestAvg'),
          data: slowestJobRows.value.map((r) => Math.round(r.avg * 10) / 10),
          color: palette.primary,
        },
        {
          name: t('opsExtraEnhanced.slowestMax'),
          data: slowestJobRows.value.map((r) => Math.round(r.max * 10) / 10),
          color: palette.orange,
        },
      ],
    })
  })

  const usageAssetMetrics = computed(() => [
    { name: t('opsExtraPanel.jobDefinitions'), value: Number(usageData.value.jobDefinitions) || 0 },
    {
      name: t('opsExtraPanel.workflowDefinitions'),
      value: Number(usageData.value.workflowDefinitions) || 0,
    },
    { name: t('opsExtraPanel.fileChannels'), value: Number(usageData.value.fileChannels) || 0 },
    { name: t('opsExtraPanel.fileTemplates'), value: Number(usageData.value.fileTemplates) || 0 },
  ])
  const usageActivityMetrics = computed(() => [
    {
      name: t('opsExtraPanel.recentJobInstances'),
      value: Number(usageData.value.recentJobInstances) || 0,
    },
    { name: t('opsExtraPanel.recentFiles'), value: Number(usageData.value.recentFiles) || 0 },
  ])
  const usageValues = computed(() => [...usageAssetMetrics.value, ...usageActivityMetrics.value])
  const tenantUsageOption = computed(() => {
    const palette = chartPalette.value
    return buildStatusBarOption([
      {
        name: usageActivityMetrics.value[0]?.name ?? '',
        value: usageActivityMetrics.value[0]?.value ?? 0,
        color: palette.primary,
      },
      {
        name: usageActivityMetrics.value[1]?.name ?? '',
        value: usageActivityMetrics.value[1]?.value ?? 0,
        color: palette.teal,
      },
    ])
  })

  function recentRunStatusColor(status: string): string {
    const palette = chartPalette.value
    const upper = status.toUpperCase()
    if (upper === 'SUCCESS' || upper === 'SUCCEEDED') return palette.success
    if (upper === 'FAILED' || upper === 'PARTIAL_FAILED' || upper === 'TIMEOUT') {
      return palette.danger
    }
    if (upper === 'RUNNING' || upper === 'DISPATCHED') return palette.primary
    if (upper.includes('WAIT') || upper === 'PENDING' || upper === 'RETRYING') {
      return palette.warning
    }
    return palette.neutral
  }

  const recentRunRows = computed(() => {
    const counts = new Map<string, number>()
    for (const instance of recentInstances.value) {
      const status = instance.instanceStatus || 'UNKNOWN'
      counts.set(status, (counts.get(status) ?? 0) + 1)
    }
    return [...counts.entries()].map(([status, count]) => ({
      status,
      name: t(`enum.instanceStatus.${status}`, status),
      value: count,
    }))
  })
  const recentRunsMessage = computed(() =>
    recentRunsFailed.value ? t('opsExtraPanel.recentRunsLoadFailed') : t('opsExtraPanel.emptyData'),
  )
  const recentRunsOption = computed(() =>
    buildStatusColumnOption(
      recentRunRows.value.map((row) => ({
        name: row.name,
        value: row.value,
        color: recentRunStatusColor(row.status),
      })),
    ),
  )

  async function loadRecentInstances() {
    const requestId = ++recentRunsRequestId
    const tenantId = tenant.tenantId
    recentRunsLoading.value = true
    recentRunsFailed.value = false
    recentInstances.value = []
    try {
      const result = await jobApi.listInstances({
        tenantId,
        page: 1,
        pageSize: recentRunLimit.value,
      })
      if (requestId !== recentRunsRequestId || tenantId !== tenant.tenantId) return
      recentInstances.value = result.records
    } catch {
      if (requestId !== recentRunsRequestId || tenantId !== tenant.tenantId) return
      recentInstances.value = []
      recentRunsFailed.value = true
      ElMessage.error(t('opsExtraPanel.recentRunsLoadFailed'))
    } finally {
      if (requestId === recentRunsRequestId) recentRunsLoading.value = false
    }
  }

  function goToInstances() {
    void router.push(ROUTE_PATHS.jobInstances)
  }

  function asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}
  }
  function asArray<T>(value: unknown): T[] {
    return Array.isArray(value) ? (value as T[]) : []
  }

  watch([() => tenant.tenantId, recentRunLimit], () => void loadRecentInstances(), {
    immediate: true,
  })

  onMounted(() => {
    if (
      !props.slaReport &&
      !props.tenantUsage &&
      !props.extraLoading &&
      !props.slaReportError &&
      !props.tenantUsageError
    ) {
      emit('loadExtra')
    }
  })
</script>

<style scoped>
  .extra-panel-card {
    flex: 1 1 0%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    margin-bottom: 0;
  }

  .extra-panel-card :deep(.el-card__body) {
    flex: 1 1 0%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 0;
  }

  /* 6 轨一屏自适应布局：首行 2 张宽卡（span 3），次行 3 张等宽卡（span 2） */
  .extra-panels {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    grid-template-rows: repeat(2, minmax(0, 1fr));
    /* 由 OpsSummary 的一屏 flex 高度链分配高度；低于下限时由外层滚动兜底 */
    flex: 1 1 0%;
    min-height: 420px;
    gap: clamp(8px, 1.1dvh, 14px);
  }

  .extra-block {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    padding: clamp(10px, 1.2dvh, 16px) clamp(12px, 1.15vw, 18px);
  }

  .extra-block--half {
    grid-column: span 3;
  }

  .extra-block--third {
    grid-column: span 2;
  }

  .extra-block__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .sla-delta-pill {
    padding: 1px 8px;
    border-radius: var(--radius-pill);
    font-size: var(--font-size-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .sla-delta-pill--success {
    background: color-mix(in srgb, var(--color-success) 13%, transparent);
    color: var(--color-success-text);
  }
  .sla-delta-pill--danger {
    background: color-mix(in srgb, var(--color-danger) 14%, transparent);
    color: var(--color-danger-text);
  }
  .sla-delta-pill--neutral {
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
  }

  .gauge-layout {
    flex: 1 1 0%;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .gauge-layout--split {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    align-items: stretch;
    gap: 12px;
    margin-top: 6px;
  }

  .gauge-layout--split .extra-chart-stage {
    margin-top: 0;
  }

  .sla-companion-metrics {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    align-content: center;
  }

  .sla-metric-tile {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: clamp(6px, 0.9dvh, 10px) 10px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    min-width: 0;
  }

  .sla-metric-tile__label {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }

  .sla-metric-tile__val {
    font-size: clamp(14px, 1.25vw, 17px);
    font-weight: 700;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .sla-metric-tile__val--success {
    color: var(--color-success-text);
  }

  .sla-metric-tile__val--danger {
    color: var(--color-danger-text);
  }

  .extra-title {
    flex: 0 0 auto;
    margin: 0;
    font-size: var(--ui-font-base);
    font-weight: 650;
    color: var(--color-text-primary);
  }

  .extra-subtitle {
    flex: 0 0 auto;
    margin: 2px 0 0;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
  }

  .extra-chart-stage {
    position: relative;
    flex: 1 1 0%;
    min-height: 0;
    width: 100%;
    margin-top: 6px;
    overflow: hidden;
  }

  .extra-chart-stage > .chart,
  .extra-chart-stage > .chart--gauge {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .extra-chart-stage :deep(.empty-state) {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }

  .recent-run-toolbar {
    flex: 0 0 auto;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-sm);
  }

  .recent-run-footer {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    padding-top: 6px;
  }

  .recent-run-limit {
    width: 80px;
    flex: 0 0 auto;
  }

  .usage-split {
    flex: 1 1 0%;
    display: flex;
    flex-direction: column;
    min-height: 0;
    margin-top: 8px;
    gap: 8px;
  }

  .usage-assets {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .usage-asset-chip {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 10px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    min-width: 0;
  }

  .usage-asset-chip__label {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .usage-asset-chip__val {
    font-size: var(--font-size-md);
    font-weight: 700;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .chart-loading {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-sm);
  }

  /* 中屏或超矮视口：释放一屏固定高度，回退 2 列自然滚动 */
  @container ops-card (max-width: 1040px) {
    .extra-panels {
      height: auto;
      min-height: 0;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-rows: none;
      grid-auto-rows: clamp(236px, 34dvh, 280px);
    }

    .extra-block--half,
    .extra-block--third {
      grid-column: span 1;
    }

    .extra-block--slowest {
      grid-column: 1 / -1;
    }

    .gauge-layout--split {
      grid-template-columns: minmax(0, 1fr);
    }

    .sla-companion-metrics {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  @container ops-card (max-width: 820px) {
    .extra-panels {
      grid-template-columns: minmax(0, 1fr);
      grid-auto-rows: 260px;
    }

    .extra-block--slowest {
      grid-column: span 1;
    }

    .usage-assets {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @container ops-card (max-width: 560px) {
    .recent-run-toolbar {
      align-items: flex-start;
    }
  }
</style>
