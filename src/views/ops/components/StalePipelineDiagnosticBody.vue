<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { CircleCheck } from '@lucide/vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import type { StalePipelinesResponse } from '@/api/clusterDiagnostic'

  const props = defineProps<{ data: StalePipelinesResponse }>()
  const { t } = useI18n()

  function formatDuration(seconds: number): string {
    const safe = Math.max(0, Math.floor(seconds))
    const days = Math.floor(safe / 86400)
    const hours = Math.floor((safe % 86400) / 3600)
    const minutes = Math.floor((safe % 3600) / 60)
    if (days > 0) return `${days}d ${hours}h`
    if (hours > 0) return `${hours}h ${minutes}m`
    return `${minutes}m`
  }

  const thresholdLabel = computed(() => formatDuration(props.data.maxAgeSeconds ?? 86400))
  const staleCount = computed(() => props.data.staleCount ?? 0)
  const items = computed(() => (Array.isArray(props.data.items) ? props.data.items : []))
</script>

<template>
  <div class="diag-readonly-panel">
    <div class="diag-kpi-row">
      <div class="diag-kpi-box">
        <span class="diag-kpi-label">{{ t('opsDiagnostic.staleThresholdTitle') }}</span>
        <strong class="diag-kpi-value mono">&gt; {{ thresholdLabel }}</strong>
      </div>
      <div class="diag-kpi-box" :class="{ 'is-warn': staleCount > 0 }">
        <span class="diag-kpi-label">{{ t('opsDiagnostic.staleCountTitle') }}</span>
        <strong class="diag-kpi-value mono">{{ staleCount.toLocaleString() }}</strong>
      </div>
    </div>

    <div v-if="items.length === 0" class="diag-empty-ok" role="status">
      <span class="diag-empty-ok__icon" aria-hidden="true">
        <CircleCheck :size="20" />
      </span>
      <strong class="diag-empty-ok__title">{{ t('opsDiagnostic.staleEmptyOk') }}</strong>
      <p class="diag-empty-ok__hint">{{ t('opsDiagnostic.staleReadonlyHint') }}</p>
    </div>

    <template v-else>
      <div class="diag-table-scroll">
        <table class="diag-mini-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>{{ t('opsDiagnostic.colJobCode') }}</th>
              <th>{{ t('opsDiagnostic.colPipelineType') }}</th>
              <th>{{ t('opsDiagnostic.colStartedAt') }}</th>
              <th>{{ t('opsDiagnostic.colStaleAge') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in items" :key="item.id">
              <td class="mono">{{ item.id }}</td>
              <td class="mono">{{ item.jobCode }}</td>
              <td>{{ item.pipelineType }}</td>
              <td class="mono"><DatetimeText :value="item.startedAt" /></td>
              <td class="mono is-danger-text">{{ formatDuration(item.ageSeconds) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="diag-readonly-hint">{{ t('opsDiagnostic.staleReadonlyHint') }}</p>
    </template>
  </div>
</template>

<style scoped>
  .diag-readonly-panel {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .diag-kpi-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .diag-kpi-box {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 14px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .diag-kpi-box.is-warn {
    border-color: color-mix(in srgb, var(--color-danger) 28%, transparent);
    background: color-mix(in srgb, var(--color-danger) 8%, transparent);
  }

  .diag-kpi-label {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .diag-kpi-value {
    font-size: 16px;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .diag-kpi-box.is-warn .diag-kpi-value {
    color: var(--color-danger);
  }

  .diag-empty-ok {
    flex: 1 1 auto;
    min-height: 180px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 28px 20px;
    border-radius: var(--radius-control);
    border: 1px dashed color-mix(in srgb, var(--color-success) 32%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-success) 4%, var(--color-bg-card));
    text-align: center;
  }

  .diag-empty-ok__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    margin-bottom: 4px;
    border-radius: 999px;
    color: var(--color-success);
    background: color-mix(in srgb, var(--color-success) 12%, transparent);
  }

  .diag-empty-ok__title {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .diag-empty-ok__hint {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    line-height: 1.5;
  }

  .is-danger-text {
    color: var(--color-danger);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .diag-table-scroll {
    width: 100%;
    overflow-x: auto;
  }

  .diag-table-scroll :deep(th) {
    white-space: nowrap;
  }

  .diag-readonly-hint {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }
</style>
