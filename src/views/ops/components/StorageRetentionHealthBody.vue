<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { StorageRetentionResponse } from '@/api/clusterDiagnostic'

  const props = defineProps<{ data: StorageRetentionResponse }>()
  const { t } = useI18n()

  const missingTables = computed(() =>
    Array.isArray(props.data.missingPolicyTables) ? props.data.missingPolicyTables : [],
  )
  const partitionedTables = computed(() =>
    Array.isArray(props.data.partitionedTables) ? props.data.partitionedTables : [],
  )
</script>

<template>
  <div class="diag-readonly-panel">
    <div class="diag-kpi-row">
      <div class="diag-kpi-box">
        <span class="diag-kpi-label">
          {{ t('opsDiagnostic.retentionOldJobs', { days: data.runtimeThresholdDays ?? 30 }) }}
        </span>
        <strong class="diag-kpi-value mono">
          {{ (data.oldTerminalJobInstances ?? 0).toLocaleString() }}
        </strong>
      </div>
      <div class="diag-kpi-box">
        <span class="diag-kpi-label">
          {{ t('opsDiagnostic.retentionOldOutbox', { days: data.outboxThresholdDays ?? 7 }) }}
        </span>
        <strong class="diag-kpi-value mono">
          {{ (data.oldPublishedOutboxEvents ?? 0).toLocaleString() }}
        </strong>
      </div>
      <div class="diag-kpi-box" :class="{ 'is-warn': missingTables.length > 0 }">
        <span class="diag-kpi-label">{{ t('opsDiagnostic.retentionMissingPolicies') }}</span>
        <strong class="diag-kpi-value mono">{{ missingTables.length }}</strong>
      </div>
    </div>

    <div v-if="missingTables.length > 0" class="diag-missing-banner">
      {{ t('opsDiagnostic.retentionMissingTablesDetail', { tables: missingTables.join(', ') }) }}
    </div>

    <div v-if="partitionedTables.length > 0" class="diag-partition-section">
      <div class="diag-table-heading">
        {{ t('opsDiagnostic.retentionPartitionedHeading', { count: partitionedTables.length }) }}
      </div>
      <div class="diag-table-scroll">
        <table class="diag-mini-table">
          <thead>
            <tr>
              <th>{{ t('opsDiagnostic.colTableName') }}</th>
              <th>{{ t('opsDiagnostic.colPartitionCount') }}</th>
              <th>{{ t('opsDiagnostic.colLatestPartition') }}</th>
              <th>{{ t('opsDiagnostic.colEstimatedRows') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="tbl in partitionedTables" :key="tbl.tableName">
              <td class="mono">{{ tbl.tableName }}</td>
              <td class="mono">{{ tbl.partitionCount }}</td>
              <td class="mono">{{ tbl.latestPartitionName ?? '-' }}</td>
              <td class="mono">{{ (tbl.estimatedRows ?? 0).toLocaleString() }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <p class="diag-readonly-hint">{{ t('opsDiagnostic.retentionReadonlyHint') }}</p>
  </div>
</template>

<style scoped>
  .diag-readonly-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .diag-kpi-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 8px;
  }

  .diag-kpi-box {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 12px;
    border-radius: 6px;
    background: var(--color-surface-subtle, rgba(127, 127, 127, 0.08));
  }

  .diag-kpi-box.is-warn {
    background: color-mix(in srgb, var(--color-danger) 10%, transparent);
  }

  .diag-kpi-label {
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .diag-kpi-value {
    font-size: 16px;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .diag-partition-section {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 2px;
  }

  .diag-table-heading {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .diag-table-scroll {
    width: 100%;
    overflow-x: auto;
  }

  .diag-table-scroll :deep(th) {
    white-space: nowrap;
  }

  .diag-kpi-box.is-warn .diag-kpi-value {
    color: var(--color-danger);
  }

  .diag-missing-banner {
    padding: 8px 12px;
    border-radius: 6px;
    font-size: 12px;
    color: var(--color-danger);
    background: color-mix(in srgb, var(--color-danger) 10%, transparent);
    word-break: break-word;
  }

  .diag-readonly-hint {
    margin: 0;
    font-size: 12px;
    color: var(--color-text-tertiary);
  }
</style>
