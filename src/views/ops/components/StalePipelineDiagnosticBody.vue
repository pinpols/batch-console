<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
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
  const items = computed(() => (Array.isArray(props.data.items) ? props.data.items : []))
</script>

<template>
  <div class="diag-readonly-panel">
    <div class="diag-readonly-meta">
      <span class="diag-meta-pill">
        {{ t('opsDiagnostic.staleThresholdLabel', { threshold: thresholdLabel }) }}
      </span>
      <span class="diag-meta-pill" :class="{ 'is-danger': (data.staleCount ?? 0) > 0 }">
        {{ t('opsDiagnostic.sumStalePipelines', { n: data.staleCount ?? 0 }) }}
      </span>
    </div>

    <div v-if="items.length === 0" class="diag-empty-ok">
      {{ t('opsDiagnostic.staleEmptyOk') }}
    </div>

    <div v-else class="diag-table-scroll">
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
            <td class="mono">{{ item.startedAt }}</td>
            <td class="mono is-danger-text">{{ formatDuration(item.ageSeconds) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="diag-readonly-hint">{{ t('opsDiagnostic.staleReadonlyHint') }}</p>
  </div>
</template>

<style scoped>
  .diag-readonly-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .diag-readonly-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .diag-meta-pill {
    display: inline-flex;
    align-items: center;
    padding: 3px 10px;
    border-radius: 999px;
    font-size: 12px;
    color: var(--color-text-secondary);
    background: var(--color-surface-subtle, rgba(127, 127, 127, 0.08));
  }

  .diag-meta-pill.is-danger {
    color: var(--color-danger);
    background: color-mix(in srgb, var(--color-danger) 12%, transparent);
    font-weight: 600;
  }

  .diag-empty-ok {
    padding: 10px 12px;
    border-radius: 6px;
    font-size: 13px;
    color: var(--color-success);
    background: color-mix(in srgb, var(--color-success) 10%, transparent);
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
    font-size: 12px;
    color: var(--color-text-tertiary);
  }
</style>
