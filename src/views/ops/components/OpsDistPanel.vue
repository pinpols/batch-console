<template>
  <section class="ops-panel" :class="{ 'ops-panel--active': active }" :aria-hidden="!active">
    <div class="charts-header">
      <div>
        <div class="charts-title">{{ t('opsDistPanel.title') }}</div>
        <div class="charts-subtitle">{{ t('opsDistPanel.subtitle') }}</div>
      </div>
    </div>

    <!-- 6 轨自适应栅格：前两行 3+3（每卡 span 2），第三行 2 张半宽卡（每卡 span 3），无落单留白 -->
    <div class="charts-grid charts-grid--dist">
      <!-- A4: 全量作业状态圆环 -->
      <div class="chart-panel chart-panel--third">
        <div class="panel-title">
          <span class="dot dot--primary" />
          {{ t('opsDistExtra.jobStatusFullTitle') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="jobStatusOption"
            :theme="chartTheme"
            autoresize
            :loading="chartsLoading"
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>

      <!-- C3: Worker 槽位容量水位 -->
      <div class="chart-panel chart-panel--third">
        <div class="panel-head-row">
          <div class="panel-title">
            <span class="dot dot--success" />
            {{ t('opsDistExtra.workerCapacityTitle') }}
          </div>
          <span
            v-if="capacityBadgeText"
            class="panel-badge"
            :class="`panel-badge--${capacityTone}`"
          >
            {{ capacityBadgeText }}
          </span>
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="workerCapacityOption ?? {}"
            :theme="chartTheme"
            autoresize
            :loading="chartsLoading"
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>

      <!-- A4: 热节点活跃分片排行 -->
      <div class="chart-panel chart-panel--third">
        <div class="panel-title">
          <span class="dot dot--teal" />
          {{ t('opsDistExtra.hotWorkersTitle') }}
        </div>
        <div class="chart-stage">
          <VChart
            class="chart"
            :option="hotWorkersOption ?? {}"
            :theme="chartTheme"
            autoresize
            :loading="chartsLoading"
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>

      <div class="chart-panel chart-panel--third">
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
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>

      <div class="chart-panel chart-panel--third">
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
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>

      <div class="chart-panel chart-panel--third">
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
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>

      <div class="chart-panel chart-panel--half">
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
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>

      <div class="chart-panel chart-panel--half">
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
            :loading-options="chartLoadingOptions"
          />
        </div>
      </div>
    </div>

    <!-- B1: 调度队列饱和度与瓶颈原因卡片 -->
    <OpsQueueSaturationCard
      :snapshot="schedulerSnapshot ?? null"
      :loading="Boolean(schedulerSnapshotLoading)"
      :failed="Boolean(schedulerSnapshotFailed)"
      @retry="emit('retryScheduler')"
    />
  </section>
</template>

<script setup lang="ts">
  import '@/charts/echarts'
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import VChart from 'vue-echarts'
  import type { WorkerCapacitySummary } from '@/api/dashboard'
  import type { ConsoleSchedulerSnapshotResponse } from '@/types/console-api'
  import { useChartTheme } from '@/composables/useChartTheme'
  import OpsQueueSaturationCard from './OpsQueueSaturationCard.vue'

  const { t } = useI18n({ useScope: 'global' })
  const { chartLoadingOptions } = useChartTheme()

  const props = defineProps<{
    active: boolean
    chartsLoading: boolean
    chartTheme: string | undefined
    triggerTypeTopNOption: Record<string, unknown>
    workerLoadTopNOption: Record<string, unknown>
    hotWorkersOption?: Record<string, unknown>
    workerCapacityOption?: Record<string, unknown>
    workerCapacitySummary?: WorkerCapacitySummary | null
    jobStatusOption: Record<string, unknown>
    workerStatusOption: Record<string, unknown>
    alertSeverityOption: Record<string, unknown>
    outboxHealthOption: Record<string, unknown>
    schedulerSnapshot?: ConsoleSchedulerSnapshotResponse | null
    schedulerSnapshotLoading?: boolean
    schedulerSnapshotFailed?: boolean
  }>()

  const emit = defineEmits<{ retryScheduler: [] }>()

  const capacityTone = computed<'success' | 'warning' | 'danger'>(() => {
    const pct = Number(props.workerCapacitySummary?.utilizationPercent ?? 0)
    if (pct >= 90) return 'danger'
    if (pct >= 70) return 'warning'
    return 'success'
  })

  const capacityBadgeText = computed(() => {
    const cap = props.workerCapacitySummary
    if (!cap) return ''
    const max = cap.onlineMaxConcurrent > 0 ? cap.onlineMaxConcurrent : cap.totalMaxConcurrent
    if (max <= 0) return ''
    const used = cap.onlineMaxConcurrent > 0 ? cap.onlineCurrentLoad : cap.totalCurrentLoad
    const pct = Number(cap.utilizationPercent ?? 0)
      .toFixed(1)
      .replace(/\.0$/, '')
    return t('opsDistExtra.workerCapacitySummary', { used, max, pct })
  })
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

  .charts-grid {
    display: grid;
    grid-auto-rows: clamp(238px, calc(41dvh - 108px), 360px);
    gap: clamp(12px, 1.5dvh, 18px);
    padding: 0;
  }

  .charts-grid--dist {
    grid-template-columns: repeat(6, minmax(0, 1fr));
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

  .chart-panel--third {
    grid-column: span 2;
  }

  .chart-panel--half {
    grid-column: span 3;
  }

  .panel-head-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: clamp(6px, 0.9dvh, 12px);
    min-width: 0;
  }

  .panel-head-row .panel-title {
    margin-bottom: 0;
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
    min-width: 0;
  }

  .panel-badge {
    flex-shrink: 0;
    padding: 1px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .panel-badge--success {
    background: color-mix(in srgb, var(--color-success) 13%, transparent);
    color: var(--color-success-text);
  }
  .panel-badge--warning {
    background: color-mix(in srgb, var(--color-warning) 16%, transparent);
    color: var(--color-warning-text);
  }
  .panel-badge--danger {
    background: color-mix(in srgb, var(--color-danger) 15%, transparent);
    color: var(--color-danger-text);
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
    .charts-grid--dist {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-auto-rows: 248px;
    }

    .chart-panel--third,
    .chart-panel--half {
      grid-column: span 1;
    }
  }

  @media (max-width: 780px) {
    .charts-grid--dist {
      grid-template-columns: 1fr;
      grid-auto-rows: 248px;
    }
  }
</style>
