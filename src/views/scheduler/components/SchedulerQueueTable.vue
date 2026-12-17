<template>
  <el-table v-loading="loading" :data="records" stripe border size="small" class="console-table">
    <template #empty>
      <EmptyState variant="empty" :description="t('common.noData')" :image-size="80" />
    </template>
    <el-table-column :label="t('schedulerSnapshot.colQueue')" :min-width="isMobile ? 160 : 210">
      <template #default="{ row }">
        <div class="cell-inline-pair">
          <CopyableText :text="String(row.queueCode ?? '')" :copyable="false">
            <el-tag size="small" effect="plain" type="success">{{ row.queueCode }}</el-tag>
          </CopyableText>
          <CopyableText
            v-if="row.fairShareGroup"
            :text="String(row.fairShareGroup)"
            :copyable="false"
          >
            <span class="queue-group-chip">{{ row.fairShareGroup }}</span>
          </CopyableText>
          <span
            v-if="row.quotaResetPolicy && row.quotaResetPolicy !== 'NONE'"
            class="cell-inline-pair__sub"
            :title="`${t('schedulerSnapshot.quotaResetPolicyLabel')}: ${row.quotaResetPolicy}`"
          >
            · {{ row.quotaResetPolicy }}
          </span>
        </div>
      </template>
    </el-table-column>
    <el-table-column
      prop="fairShareWeight"
      :label="t('schedulerSnapshot.colWeight')"
      min-width="76"
      align="right"
    />
    <el-table-column
      prop="activeJobs"
      :label="t('schedulerSnapshot.colActiveJobs')"
      min-width="110"
      align="right"
    />
    <el-table-column
      :label="t('schedulerSnapshot.colConcurrencyPair')"
      min-width="168"
      align="right"
    >
      <template #default="{ row }">
        <span class="queue-num-pair">
          {{ row.maxRunningJobs ?? '—' }} / {{ row.effectiveMaxRunningJobs ?? '—' }}
        </span>
      </template>
    </el-table-column>
    <el-table-column :label="t('schedulerSnapshot.partitionCapacity')" min-width="156">
      <template #default="{ row }">
        <template v-if="queuePartitionCapacity(row.activePartitions, row.maxRunningPartitions)">
          <span>{{ row.activePartitions }} / {{ row.maxRunningPartitions }}</span>
          <el-progress
            :percentage="
              queuePartitionCapacity(row.activePartitions, row.maxRunningPartitions)!.percent
            "
            :show-text="false"
          />
        </template>
        <span v-else>{{ t('schedulerSnapshot.partitionCapacityUnknown') }}</span>
      </template>
    </el-table-column>
    <el-table-column :label="t('schedulerSnapshot.colBurstSummary')" min-width="188" align="right">
      <template #default="{ row }">
        <span class="cell-inline-pair">
          <span class="queue-num-pair">{{ row.burstLimit ?? 0 }}</span>
          <span class="cell-inline-pair__sub">
            ·
            {{
              t('schedulerSnapshot.burstSubDetail', {
                remaining: row.quotaBurstRemaining ?? 0,
                peak: row.quotaBurstPeakBorrowed ?? 0,
              })
            }}
          </span>
        </span>
      </template>
    </el-table-column>
    <el-table-column
      prop="groupSharedMaxRunningJobs"
      :label="t('schedulerSnapshot.colGroupSharedMax')"
      min-width="144"
      align="right"
    />
    <DatetimeColumn
      prop="quotaResetWindowExpiresAt"
      :label="t('schedulerSnapshot.colQuotaWindow')"
      min-width="168"
    />
    <el-table-column
      :label="t('schedulerSnapshot.colActions')"
      width="104"
      :fixed="isMobile ? false : 'right'"
    >
      <template #default="{ row }">
        <el-button
          type="primary"
          plain
          size="small"
          :icon="DocumentCopy"
          @click="copyCode(String(row.queueCode ?? ''))"
        >
          {{ t('common.copy') }}
        </el-button>
      </template>
    </el-table-column>
  </el-table>
  <TablePagerBar
    :page="page"
    :page-size="pageSize"
    :total="total"
    @update:page="emit('update:page', $event)"
    @update:page-size="emit('update:pageSize', $event)"
  />
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { Copy as DocumentCopy } from '@lucide/vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import type { ConsoleSchedulerQueueSnapshot } from '@/types/console-api'
  import { queuePartitionCapacity } from '../schedulerSnapshotPresentation'
  import { useResponsive } from '@/composables/useResponsive'
  import { useCopy } from '@/composables/useCopy'

  defineProps<{
    records: ConsoleSchedulerQueueSnapshot[]
    loading: boolean
    page: number
    pageSize: number
    total: number
  }>()
  const emit = defineEmits<{
    'update:page': [page: number]
    'update:pageSize': [pageSize: number]
  }>()
  const { t } = useI18n({ useScope: 'global' })
  const { isMobile } = useResponsive()
  const { copy: copyCode } = useCopy()
</script>

<style scoped>
  .cell-stack {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    max-width: 100%;
  }
  .cell-main {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: nowrap;
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
  }
  .queue-group-chip {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
    color: var(--color-text-secondary);
    padding: 0 5px;
    border-radius: var(--radius-sm);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
  }
  .queue-num-stack {
    align-items: flex-end;
  }
  .queue-num-pair {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    white-space: nowrap;
  }
  .cell-sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
    color: var(--color-text-tertiary);
  }
</style>
