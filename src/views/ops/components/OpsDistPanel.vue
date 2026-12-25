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

  /* 由 OpsSummary 的一屏 flex 高度链分配高度；统一外层卡片容器，与其余 Tab 切换保持视觉连续 */
  .ops-panel--active {
    position: relative;
    flex: 1 1 0%;
    display: flex;
    flex-direction: column;
    gap: clamp(8px, 1dvh, 12px);
    min-height: 440px;
    padding: clamp(10px, 1.2dvh, 14px) clamp(12px, 1.15vw, 16px);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    box-sizing: border-box;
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
    margin-bottom: 0;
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
    flex: 1 1 0%;
    min-height: 0;
    display: grid;
    gap: clamp(8px, 1dvh, 12px);
    padding: 0;
  }

  /* 桌面宽屏（>=1280px）：4 列 × 2 行一屏铺满 8 张分布图，底部紧接队列饱和度条 */
  .charts-grid--dist {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    grid-template-rows: repeat(2, minmax(0, 1fr));
  }

  .chart-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: clamp(8px, 1dvh, 12px) clamp(10px, 1vw, 16px);
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .chart-panel--third,
  .chart-panel--half {
    grid-column: span 1;
  }

  .panel-head-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: clamp(4px, 0.7dvh, 8px);
    min-width: 0;
    flex-wrap: wrap;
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
    margin-bottom: clamp(4px, 0.7dvh, 8px);
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .panel-badge {
    flex-shrink: 0;
    padding: 1px 8px;
    border-radius: var(--radius-pill);
    font-size: var(--font-size-xs);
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
    background: var(--color-info);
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

  /* 中屏或超矮视口：回退 6 轨（3+3+2）自然流式布局，防止圆环与条形图被压扁 */
  @container ops-card (max-width: 1040px) {
    .ops-panel--active {
      height: auto;
      min-height: 0;
    }

    .charts-grid {
      flex: 0 0 auto;
    }

    .charts-grid--dist {
      grid-template-columns: repeat(6, minmax(0, 1fr));
      grid-template-rows: none;
      grid-auto-rows: clamp(210px, 30dvh, 250px);
    }

    .chart-panel--third {
      grid-column: span 2;
    }

    .chart-panel--half {
      grid-column: span 3;
    }
  }

  @container ops-card (max-width: 960px) {
    .charts-grid--dist {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-auto-rows: 236px;
    }

    .chart-panel--third,
    .chart-panel--half {
      grid-column: span 1;
    }
  }

  @container ops-card (max-width: 680px) {
    .charts-grid--dist {
      grid-template-columns: 1fr;
      grid-auto-rows: 228px;
    }
  }
</style>
