<template>
  <section class="ops-panel" :class="{ 'ops-panel--active': active }" :aria-hidden="!active">
    <div class="charts-header">
      <div>
        <div class="charts-title">{{ t('opsDistPanel.title') }}</div>
        <div class="charts-subtitle">{{ t('opsDistPanel.subtitle') }}</div>
      </div>
    </div>

    <div class="charts-grid charts-grid--dist">
      <div class="chart-panel">
        <div class="panel-title">
          <span class="dot dot--info" />
          {{ t('opsDistPanel.triggerType') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="triggerTypeTopNOption"
            :theme="chartTheme"
            autoresize
            :loading="chartsLoading"
          />
        </div>
      </div>
      <div class="chart-panel">
        <div class="panel-title">
          <span class="dot dot--success" />
          {{ t('opsDistPanel.workerGroup') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="workerLoadTopNOption"
            :theme="chartTheme"
            autoresize
            :loading="chartsLoading"
          />
        </div>
      </div>
      <div class="chart-panel">
        <div class="panel-title">
          <span class="dot dot--primary" />
          {{ t('opsDistPanel.jobStatus') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="jobStatusOption"
            :theme="chartTheme"
            autoresize
            :loading="chartsLoading"
          />
        </div>
      </div>
      <div class="chart-panel">
        <div class="panel-title">
          <span class="dot dot--success" />
          {{ t('opsDistPanel.workerStatus') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="workerStatusOption"
            :theme="chartTheme"
            autoresize
            :loading="chartsLoading"
          />
        </div>
      </div>
      <div class="chart-panel">
        <div class="panel-title">
          <span class="dot dot--danger" />
          {{ t('opsDistPanel.alertSeverity') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="alertSeverityOption"
            :theme="chartTheme"
            autoresize
            :loading="chartsLoading"
          />
        </div>
      </div>
      <div class="chart-panel">
        <div class="panel-title">
          <span class="dot dot--warning" />
          {{ t('opsDistPanel.outboxHealth') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="outboxHealthOption"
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
    chartsLoading: boolean
    chartTheme: string | undefined
    triggerTypeTopNOption: Record<string, unknown>
    workerLoadTopNOption: Record<string, unknown>
    jobStatusOption: Record<string, unknown>
    workerStatusOption: Record<string, unknown>
    alertSeverityOption: Record<string, unknown>
    outboxHealthOption: Record<string, unknown>
  }>()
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
    /* 行高严格由视口计算，避免 ECharts autoresize 反向撑开造成高度循环放大 */
    grid-auto-rows: clamp(244px, calc(43dvh - 108px), 388px);
    gap: clamp(12px, 1.5dvh, 18px);
    padding: 0;
  }

  .charts-grid--dist {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .chart-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: clamp(12px, 1.6dvh, 18px) clamp(14px, 1.35vw, 20px);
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
  .dot--info {
    background: var(--color-text-tertiary);
  }
  .dot--success {
    background: var(--color-success);
  }
  .dot--primary {
    background: var(--color-primary);
  }
  .dot--warning {
    background: var(--color-warning);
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
    .charts-grid--dist {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-auto-rows: 250px;
    }
  }
  @media (max-width: 900px) {
    .charts-grid--dist {
      grid-template-columns: 1fr;
      grid-auto-rows: 250px;
    }
  }
</style>
