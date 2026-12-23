<template>
  <section class="ops-insights" :aria-label="t('opsInsights.trend7dTitle')">
    <!-- A3: 近 7 天作业量与失败率迷你趋势（零额外请求，直接复用已拉取的 7 日趋势） -->
    <div class="ops-insight-card">
      <div class="ops-insight-card__head">
        <h3 class="ops-insight-card__title" :title="t('opsInsights.trend7dSubtitle')">
          {{ t('opsInsights.trend7dTitle') }}
        </h3>
        <span
          v-if="weeklyDeltaBadge"
          class="ops-insight-badge"
          :class="`ops-insight-badge--${weeklyDeltaBadge.tone}`"
        >
          {{ weeklyDeltaBadge.text }}
        </span>
      </div>
      <div class="ops-insight-card__stage">
        <VChart
          v-if="hasWeeklyTrend"
          class="ops-insight-card__chart"
          :option="weeklyTrendOption"
          :theme="chartTheme"
          autoresize
        />
        <div v-else class="ops-insight-card__empty">{{ t('common.noData') }}</div>
      </div>
    </div>

    <!-- B3: 今日文件到达概览条（复用 fileApi.summary，按租户异步加载、不阻塞首屏） -->
    <div class="ops-insight-card">
      <div class="ops-insight-card__head">
        <h3 class="ops-insight-card__title" :title="t('opsInsights.fileArrivalSubtitle')">
          {{ t('opsInsights.fileArrivalTitle') }}
        </h3>
        <div class="ops-insight-card__tools">
          <JumpLinkChip to="/files">{{ t('opsInsights.fileOpenCenter') }}</JumpLinkChip>
        </div>
      </div>

      <div v-if="fileError" class="ops-insight-card__empty ops-insight-card__empty--error">
        <span>{{ t('opsInsights.fileLoadFailed') }}</span>
        <el-button size="small" @click="loadFileSummary">{{ t('common.retry') }}</el-button>
      </div>
      <div v-else class="ops-file-body" :class="{ 'is-loading': fileLoading }">
        <div class="ops-file-kpis">
          <button type="button" class="ops-file-kpi" @click="goToFiles({ arrivalToday: '1' })">
            <span class="ops-file-kpi__label">{{ t('opsInsights.fileArrivedToday') }}</span>
            <strong class="ops-file-kpi__val">{{
              fileSummary.arrivedToday.toLocaleString()
            }}</strong>
          </button>
          <button type="button" class="ops-file-kpi" @click="goToFiles({ fileStatus: 'RECEIVED' })">
            <span class="ops-file-kpi__label">
              <i class="ops-file-dot ops-file-dot--primary" aria-hidden="true" />
              {{ t('opsInsights.filePending') }}
            </span>
            <strong class="ops-file-kpi__val ops-file-kpi__val--primary">
              {{ fileSummary.pending.toLocaleString() }}
            </strong>
          </button>
          <button type="button" class="ops-file-kpi" @click="goToFiles({ fileStatus: 'LOADED' })">
            <span class="ops-file-kpi__label">
              <i class="ops-file-dot ops-file-dot--success" aria-hidden="true" />
              {{ t('opsInsights.fileProcessed') }}
            </span>
            <strong class="ops-file-kpi__val ops-file-kpi__val--success">
              {{ fileSummary.processed.toLocaleString() }}
            </strong>
          </button>
          <button type="button" class="ops-file-kpi" @click="goToFiles({ fileStatus: 'FAILED' })">
            <span class="ops-file-kpi__label">
              <i class="ops-file-dot ops-file-dot--danger" aria-hidden="true" />
              {{ t('opsInsights.fileFailed') }}
            </span>
            <strong
              class="ops-file-kpi__val"
              :class="{ 'ops-file-kpi__val--danger': fileSummary.failed > 0 }"
            >
              {{ fileSummary.failed.toLocaleString() }}
            </strong>
          </button>
        </div>

        <div class="ops-file-bar" aria-hidden="true">
          <template v-if="fileStatusTotal > 0">
            <!-- 分段顺序与上方卡片从左到右一致（待处理 → 已处理 → 失败），颜色与卡片圆点同源 -->
            <span
              v-if="fileSummary.pending > 0"
              class="ops-file-bar__seg ops-file-bar__seg--primary"
              :style="{ width: `${fileSegmentPct(fileSummary.pending)}%` }"
            />
            <span
              v-if="fileSummary.processed > 0"
              class="ops-file-bar__seg ops-file-bar__seg--success"
              :style="{ width: `${fileSegmentPct(fileSummary.processed)}%` }"
            />
            <span
              v-if="fileSummary.failed > 0"
              class="ops-file-bar__seg ops-file-bar__seg--danger"
              :style="{ width: `${fileSegmentPct(fileSummary.failed)}%` }"
            />
          </template>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import '@/charts/echarts'
  import { computed, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import JumpLinkChip from '@/components/common/JumpLinkChip.vue'
  import VChart from 'vue-echarts'
  import { fileApi } from '@/api/file'
  import type { ConsolePeriodComparisonResponse, DashboardLineMetric } from '@/api/dashboard'
  import { useChartTheme } from '@/composables/useChartTheme'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import type { ConsoleFileSummaryResponse } from '@/types/console-api'

  const props = defineProps<{
    weeklyJobsTrend: DashboardLineMetric | null
    weeklyComparison?: ConsolePeriodComparisonResponse | null
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const { chartTheme, chartPalette } = useChartTheme()
  const fileScope = useTenantRequestScope()

  const fileSummary = ref<ConsoleFileSummaryResponse>({
    arrivedToday: 0,
    pending: 0,
    processed: 0,
    failed: 0,
  })
  const fileLoading = ref(false)
  const fileError = ref(false)

  const hasWeeklyTrend = computed(() => (props.weeklyJobsTrend?.labels.length ?? 0) > 0)

  const weeklyDeltaBadge = computed(() => {
    const metric = props.weeklyComparison?.jobTotal
    if (!metric || metric.deltaPercent == null) return null
    const sign = metric.deltaPercent > 0 ? '+' : ''
    const days = props.weeklyComparison?.periodDays ?? 7
    const suffix =
      days === 1 ? t('opsPulse.deltaVsYesterday') : t('opsPulse.deltaVsPrevPeriod', { days })
    return {
      text: `${sign}${metric.deltaPercent}% ${suffix}`,
      tone: metric.deltaPercent === 0 ? 'neutral' : 'info',
    }
  })

  const weeklyTrendOption = computed(() => {
    const trend = props.weeklyJobsTrend
    if (!trend || !trend.labels.length) return {}
    const palette = chartPalette.value
    const activeData = trend.series.running ?? []
    const failedData = trend.series.failed ?? []
    const failRateData = trend.labels.map((_, idx) => {
      const ok = activeData[idx] ?? 0
      const fail = failedData[idx] ?? 0
      const total = ok + fail
      return total > 0 ? Math.round((fail / total) * 1000) / 10 : 0
    })
    return {
      backgroundColor: 'transparent',
      grid: { left: 10, right: 12, top: 28, bottom: 6, containLabel: true },
      tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
      legend: {
        top: 0,
        right: 2,
        icon: 'roundRect',
        itemWidth: 9,
        itemHeight: 6,
        itemGap: 10,
        textStyle: { fontSize: 11 },
      },
      xAxis: {
        type: 'category',
        data: trend.labels.map((label) => (label.length >= 10 ? label.slice(5, 10) : label)),
        axisLabel: { fontSize: 11, hideOverlap: true },
      },
      yAxis: [
        {
          type: 'value',
          min: 0,
          minInterval: 1,
          splitNumber: 2,
          axisLabel: { fontSize: 10.5 },
          splitLine: { lineStyle: { type: 'dashed' } },
        },
        {
          type: 'value',
          min: 0,
          splitNumber: 2,
          max: (value: { max: number }) => Math.max(10, Math.ceil(value.max / 10) * 10),
          axisLabel: { fontSize: 10.5, formatter: '{value}%' },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: t('opsInsights.trend7dSuccess'),
          type: 'bar',
          stack: 'jobs',
          barMaxWidth: 16,
          itemStyle: { color: palette.primary, borderRadius: [4, 4, 0, 0] },
          data: activeData,
        },
        {
          name: t('opsInsights.trend7dFailed'),
          type: 'bar',
          stack: 'jobs',
          barMaxWidth: 16,
          itemStyle: { color: palette.danger, borderRadius: [4, 4, 0, 0] },
          data: failedData,
        },
        {
          name: t('opsInsights.trend7dFailRate'),
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.3,
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { width: 2, color: palette.orange },
          itemStyle: { color: palette.orange },
          data: failRateData,
        },
      ],
    }
  })

  const fileStatusTotal = computed(
    () => fileSummary.value.processed + fileSummary.value.pending + fileSummary.value.failed,
  )

  function fileSegmentPct(count: number) {
    if (fileStatusTotal.value <= 0) return 0
    return Math.max(3, Math.round((count / fileStatusTotal.value) * 100))
  }

  async function loadFileSummary() {
    const request = fileScope.begin()
    if (!request.tenantId) return
    fileLoading.value = true
    fileError.value = false
    try {
      const next = await fileApi.summary(request.tenantId)
      if (!fileScope.isCurrent(request)) return
      fileSummary.value = next
    } catch {
      if (!fileScope.isCurrent(request)) return
      fileError.value = true
    } finally {
      if (fileScope.isCurrent(request)) fileLoading.value = false
    }
  }

  function goToFiles(query?: Record<string, string>) {
    void router.push({ path: '/files', ...(query ? { query } : {}) })
  }

  useTenantReload(loadFileSummary)

  // 刷新统一由页面顶部「刷新」按当前页签分派，卡片内不再单独放刷新按钮
  defineExpose({ refresh: loadFileSummary })
</script>

<style scoped>
  .ops-insights {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    gap: clamp(10px, 1.3dvh, 14px);
  }

  .ops-insight-card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: clamp(7px, 0.8dvh, 10px) clamp(10px, 1vw, 14px);
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    min-width: 0;
  }

  .ops-insight-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 22px;
  }

  .ops-insight-card__title {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .ops-insight-card__tools {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .ops-insight-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    font-size: var(--font-size-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .ops-insight-badge--info {
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary-text);
  }

  .ops-insight-badge--neutral {
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
  }

  .ops-insight-card__stage {
    position: relative;
    flex: 1 1 auto;
    min-height: clamp(82px, 10.5dvh, 110px);
    width: 100%;
    overflow: hidden;
  }

  .ops-insight-card__chart {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .ops-insight-card__empty {
    height: 100%;
    min-height: 112px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  /* 图表舞台内空态跟随舞台高度居中，避免 min-height 超出舞台被裁切导致文字下沉 */
  .ops-insight-card__stage .ops-insight-card__empty {
    min-height: 0;
  }

  .ops-insight-card__empty--error {
    color: var(--color-warning-text);
  }

  .ops-file-body {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    transition: opacity var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ops-file-body.is-loading {
    opacity: 0.6;
  }

  /* 卡片区吃掉固定高度内的剩余空间，状态条紧贴卡片下方，不再被推到底部 */
  .ops-file-kpis {
    flex: 1 1 auto;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .ops-file-kpi {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: space-between;
    gap: 4px;
    padding: clamp(6px, 0.7dvh, 9px) 10px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    text-align: left;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-emphasized);
  }

  .ops-file-kpi:hover {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border));
    background: color-mix(in srgb, var(--color-primary) 5%, var(--surface-recessed));
  }

  .ops-file-kpi:active {
    transform: scale(0.985);
  }

  @media (prefers-reduced-motion: reduce) {
    .ops-file-kpi {
      transition: none;
    }

    .ops-file-kpi:active {
      transform: none;
    }
  }

  .ops-file-kpi:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .ops-file-kpi__label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }

  .ops-file-kpi__val {
    font-size: 18px;
    font-weight: 700;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
    line-height: 1.1;
  }

  .ops-file-kpi__val--primary {
    color: var(--color-primary-text);
  }
  .ops-file-kpi__val--success {
    color: var(--color-success-text);
  }
  .ops-file-kpi__val--danger {
    color: var(--color-danger-text);
  }

  .ops-file-bar {
    display: flex;
    width: 100%;
    height: 6px;
    border-radius: 999px;
    overflow: hidden;
    gap: 2px;
    background: var(--surface-recessed);
  }

  .ops-file-bar__seg {
    height: 100%;
    transition: width var(--motion-duration-md) var(--motion-ease-standard);
  }

  .ops-file-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .ops-file-dot--success,
  .ops-file-bar__seg--success {
    background: color-mix(in srgb, var(--color-success) 62%, var(--color-bg-card));
  }
  .ops-file-dot--primary,
  .ops-file-bar__seg--primary {
    background: color-mix(in srgb, var(--color-primary) 72%, var(--color-bg-card));
  }
  .ops-file-dot--danger,
  .ops-file-bar__seg--danger {
    background: color-mix(in srgb, var(--color-danger) 76%, var(--color-bg-card));
  }

  @container ops-card (max-width: 1040px) {
    .ops-insights {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ops-file-body,
    .ops-file-kpi,
    .ops-file-bar__seg {
      transition: none;
    }
  }
</style>
