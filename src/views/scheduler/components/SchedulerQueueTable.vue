<template>
  <el-table v-loading="loading" :data="records" stripe border size="small" class="console-table">
    <template #empty>
      <EmptyState variant="empty" :description="t('common.noData')" :image-size="80" />
    </template>
    <el-table-column :label="t('schedulerSnapshot.colQueue')" :min-width="isMobile ? 160 : 176">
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
      v-if="isDesktop"
      prop="fairShareWeight"
      :label="t('schedulerSnapshot.colWeight')"
      width="68"
      align="right"
    />
    <el-table-column
      prop="activeJobs"
      :label="t('schedulerSnapshot.colActiveJobs')"
      width="88"
      align="right"
    />
    <el-table-column :label="t('schedulerSnapshot.colConcurrencyPair')" width="132" align="right">
      <template #default="{ row }">
        <span class="cell-metric-pair">
          <span class="cell-metric-pair__primary">{{ row.maxRunningJobs ?? '—' }}</span>
          <span class="cell-metric-pair__sep">/</span>
          <span class="cell-metric-pair__secondary">{{ row.effectiveMaxRunningJobs ?? '—' }}</span>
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
        <span v-else class="queue-capacity-unknown">{{
          t('schedulerSnapshot.partitionCapacityUnknown')
        }}</span>
      </template>
    </el-table-column>
    <el-table-column :label="t('schedulerSnapshot.colBurstSummary')" width="172" align="right">
      <template #default="{ row }">
        <span class="cell-inline-pair queue-burst-pair">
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
      v-if="isDesktop"
      prop="groupSharedMaxRunningJobs"
      :label="t('schedulerSnapshot.colGroupSharedMax')"
      width="104"
      align="right"
    />
    <DatetimeColumn
      v-if="!isCompact"
      prop="quotaResetWindowExpiresAt"
      :label="t('schedulerSnapshot.colQuotaWindow')"
      :width="COL_WIDTH.DATETIME"
    />
    <el-table-column
      :label="t('schedulerSnapshot.colActions')"
      :width="COL_WIDTH.ACTION_1"
      :fixed="isMobile ? false : 'right'"
    >
      <template #default="{ row }">
        <CopyButton :text="String(row.queueCode ?? '')" />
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
  import { COL_WIDTH } from '@/constants/tableColumns'
  import { useI18n } from 'vue-i18n'
  import CopyButton from '@/components/common/CopyButton.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import type { ConsoleSchedulerQueueSnapshot } from '@/types/console-api'
  import { queuePartitionCapacity } from '../schedulerSnapshotPresentation'
  import { useResponsive } from '@/composables/useResponsive'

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
  const { isMobile, isDesktop, isCompact } = useResponsive()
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
    font-size: var(--font-size-xs);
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
    font-size: var(--font-size-xs);
    white-space: nowrap;
  }
  .queue-burst-pair {
    justify-content: flex-end;
    gap: 4px;
  }
  .queue-capacity-unknown {
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    white-space: nowrap;
  }
  .cell-sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }
</style>
