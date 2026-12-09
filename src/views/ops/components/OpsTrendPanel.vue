<template>
  <section class="ops-panel" :class="{ 'ops-panel--active': active }" :aria-hidden="!active">
    <div class="charts-header">
      <div>
        <div class="charts-title">{{ t('opsTrendPanel.title') }}</div>
        <div class="charts-subtitle">{{ t('opsTrendPanel.subtitle') }}</div>
      </div>
      <div class="charts-actions">
        <el-radio-group :model-value="rangeKey" size="small" @update:model-value="onRangeChange">
          <el-radio-button value="1h">1h</el-radio-button>
          <el-radio-button value="6h">6h</el-radio-button>
          <el-radio-button value="24h">24h</el-radio-button>
        </el-radio-group>
      </div>
    </div>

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
          />
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import '@/charts/echarts'
  import { useI18n } from 'vue-i18n'
  import VChart from 'vue-echarts'

  const { t } = useI18n({ useScope: 'global' })

  defineProps<{
    active: boolean
    rangeKey: '1h' | '6h' | '24h'
    chartsLoading: boolean
    chartTheme: string | undefined
    jobsTrendOption: Record<string, unknown>
    alertsTrendOption: Record<string, unknown>
    slaTrendOption: Record<string, unknown>
    failRateTrendOption: Record<string, unknown>
  }>()

  const emit = defineEmits<{
    'update:rangeKey': [value: '1h' | '6h' | '24h']
  }>()

  function onRangeChange(v: string | number | boolean | undefined) {
    // el-radio-group 的 modelValue 是 union;限定到三档 enum 再 emit。
    if (v === '1h' || v === '6h' || v === '24h') emit('update:rangeKey', v)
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
    margin-bottom: clamp(10px, 1.4dvh, 16px);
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
    grid-auto-rows: clamp(248px, calc(43dvh - 104px), 392px);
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
      grid-auto-rows: 260px;
    }
  }
</style>
