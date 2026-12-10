<template>
  <section class="ops-panel" :class="{ 'ops-panel--active': active }" :aria-hidden="!active">
    <div class="charts-header">
      <div>
        <div class="charts-title">{{ t('opsTrendPanel.title') }}</div>
        <div class="charts-subtitle">{{ dynamicSubtitle }}</div>
      </div>
      <div class="charts-actions">
        <el-radio-group :model-value="rangeKey" size="small" @update:model-value="onRangeChange">
          <el-radio-button value="1h">{{ t('opsTrendExtra.range1h') }}</el-radio-button>
          <el-radio-button value="6h">{{ t('opsTrendExtra.range6h') }}</el-radio-button>
          <el-radio-button value="24h">{{ t('opsTrendExtra.range24h') }}</el-radio-button>
          <el-radio-button value="7d">{{ t('opsTrendExtra.range7d') }}</el-radio-button>
          <el-radio-button value="14d">{{ t('opsTrendExtra.range14d') }}</el-radio-button>
          <el-radio-button value="30d">{{ t('opsTrendExtra.range30d') }}</el-radio-button>
        </el-radio-group>
      </div>
    </div>

    <!-- C2: 周期同比增减摘要条 -->
    <OpsPeriodComparisonStrip :comparison="trendComparison ?? null" />

    <div class="charts-grid">
      <div class="chart-panel">
        <div class="panel-title">
          <span class="dot dot--primary" />
          {{ t('opsTrendPanel.runFailTrend') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="jobsTrendOption"
            :theme="chartTheme"
            autoresize
            :loading="chartsLoading"
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>

      <div class="chart-panel">
        <div class="panel-title">
          <span class="dot dot--warning" />
          {{ t('opsTrendPanel.alertTrend') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="alertsTrendOption"
            :theme="chartTheme"
            autoresize
            :loading="chartsLoading"
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>

      <div class="chart-panel">
        <div class="panel-title">
          <span class="dot dot--success" />
          {{ t('opsTrendPanel.slaTrend') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="slaTrendOption"
            :theme="chartTheme"
            autoresize
            :loading="chartsLoading"
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>

      <div class="chart-panel">
        <div class="panel-title">
          <span class="dot dot--danger" />
          {{ t('opsTrendPanel.failRateTrend') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="failRateTrendOption"
            :theme="chartTheme"
            autoresize
            :loading="chartsLoading"
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>

      <!-- B2: 亚日级调度并发 vs 有效上限曲线 -->
      <div class="chart-panel chart-panel--wide">
        <div class="panel-title">
          <span class="dot dot--teal" />
          {{ t('opsTrendExtra.schedulerHistoryTitle') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="schedulerHistoryOption ?? {}"
            :theme="chartTheme"
            autoresize
            :loading="Boolean(schedulerHistoryLoading)"
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import '@/charts/echarts'
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import VChart from 'vue-echarts'
  import type { ConsolePeriodComparisonResponse } from '@/api/dashboard'
  import { useChartTheme } from '@/composables/useChartTheme'
  import { resolveTrendRangeSpec, type OpsTrendRangeKey } from '../composables/opsSummaryCharts'
  import OpsPeriodComparisonStrip from './OpsPeriodComparisonStrip.vue'

  const { t } = useI18n({ useScope: 'global' })
  const { chartLoadingOptions } = useChartTheme()

  const props = defineProps<{
    active: boolean
    rangeKey: OpsTrendRangeKey
    chartsLoading: boolean
    chartTheme: string | undefined
    jobsTrendOption: Record<string, unknown>
    alertsTrendOption: Record<string, unknown>
    slaTrendOption: Record<string, unknown>
    failRateTrendOption: Record<string, unknown>
    schedulerHistoryOption?: Record<string, unknown>
    schedulerHistoryLoading?: boolean
    trendComparison?: ConsolePeriodComparisonResponse | null
  }>()

  const emit = defineEmits<{
    'update:rangeKey': [value: OpsTrendRangeKey]
  }>()

  const VALID_RANGES: readonly OpsTrendRangeKey[] = ['1h', '6h', '24h', '7d', '14d', '30d']

  const dynamicSubtitle = computed(() => {
    const spec = resolveTrendRangeSpec(props.rangeKey)
    return spec.mode === 'realtime'
      ? t('opsTrendExtra.realtimeSubtitle', {
          hours: spec.windowHours,
          minutes: spec.bucketMinutes,
        })
      : t('opsTrendExtra.dailySubtitle', { days: spec.bundleDays })
  })

  function onRangeChange(v: string | number | boolean | undefined) {
    if (typeof v === 'string' && VALID_RANGES.includes(v as OpsTrendRangeKey)) {
      emit('update:rangeKey', v as OpsTrendRangeKey)
    }
  }
</script>

<style scoped>
  .ops-panel {
    position: absolute;
    inset: 0;
    visibility: hidden;
    pointer-events: none;
    opacity: 0;
    overflow: visible;
  }

  .ops-panel--active {
    position: relative;
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    visibility: visible;
    pointer-events: auto;
    opacity: 1;
  }

  .charts-header {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--ops-section-gap);
    flex-wrap: wrap;
    padding: 2px 2px 0;
    margin-bottom: clamp(10px, 1.4dvh, 14px);
  }

  .charts-title {
    font-size: var(--ui-font-base);
    font-weight: 700;
    color: var(--color-text-primary);
    line-height: var(--line-height-tight);
  }

  .charts-subtitle {
    margin-top: 2px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    line-height: 1.4;
  }

  .charts-actions {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    flex-wrap: wrap;
  }

  .charts-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    /* 行高严格由视口计算，避免 ECharts autoresize 反向撑开造成高度循环放大 */
    grid-auto-rows: clamp(238px, calc(41dvh - 104px), 368px);
    gap: clamp(12px, 1.5dvh, 18px);
    padding: 0;
  }

  .chart-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: clamp(12px, 1.6dvh, 18px) clamp(14px, 1.35vw, 22px);
    min-height: 0;
    overflow: hidden;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .chart-panel--wide {
    grid-column: 1 / -1;
  }

  .panel-title {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm);
    font-size: var(--ui-font-base);
    font-weight: 650;
    color: var(--color-text-primary);
    margin-bottom: clamp(6px, 0.9dvh, 12px);
  }

  .dot {
    width: 9px;
    height: 9px;
    border-radius: var(--radius-content);
  }
  .dot--primary {
    background: var(--color-primary);
  }
  .dot--warning {
    background: var(--color-warning);
  }
  .dot--success {
    background: var(--color-success);
  }
  .dot--danger {
    background: var(--color-danger);
  }
  .dot--teal {
    background: var(--color-info, #0891b2);
  }

  .chart-stage {
    position: relative;
    flex: 1 1 0%;
    min-height: 0;
    width: 100%;
    overflow: hidden;
  }

  .chart-stage > .chart {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  @media (max-width: 1100px) {
    .charts-grid {
      grid-template-columns: 1fr;
      grid-auto-rows: 256px;
    }
  }
</style>
