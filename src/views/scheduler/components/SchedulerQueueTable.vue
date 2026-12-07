<template>
  <el-table v-loading="loading" :data="records" stripe border size="small" class="console-table">
    <template #empty>
      <EmptyState variant="empty" :description="t('common.noData')" :image-size="80" />
    </template>
    <el-table-column :label="t('schedulerSnapshot.colQueue')" :min-width="isMobile ? 160 : 168">
      <template #default="{ row }">
        <div class="cell-stack">
          <div class="cell-main">
            <CopyableText :text="String(row.queueCode ?? '')" :copyable="false">
              <el-tag size="small" effect="plain" type="success">{{ row.queueCode }}</el-tag>
            </CopyableText>
            <CopyableText :text="String(row.fairShareGroup ?? '')" :copyable="false">
              <el-tag size="small" effect="plain" :type="tagTypeForKey(row.fairShareGroup)">
                {{ row.fairShareGroup }}
              </el-tag>
            </CopyableText>
          </div>
          <div class="cell-sub">
            {{ t('schedulerSnapshot.quotaResetPolicyLabel') }}:
            <el-tag size="small" effect="plain" type="info">{{ row.quotaResetPolicy }}</el-tag>
          </div>
        </div>
      </template>
    </el-table-column>
    <el-table-column prop="fairShareWeight" :label="t('schedulerSnapshot.colWeight')" width="58" />
    <el-table-column prop="activeJobs" :label="t('schedulerSnapshot.colActiveJobs')" width="84" />
    <el-table-column
      prop="maxRunningJobs"
      :label="t('schedulerSnapshot.colMaxRunningJobs')"
      width="80"
    />
    <el-table-column
      prop="effectiveMaxRunningJobs"
      :label="t('schedulerSnapshot.colEffectiveMaxRunningJobs')"
      width="102"
    />
    <el-table-column :label="t('schedulerSnapshot.partitionCapacity')" min-width="116">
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
    <el-table-column prop="burstLimit" :label="t('schedulerSnapshot.colBurstLimit')" width="78" />
    <el-table-column
      prop="quotaBurstRemaining"
      :label="t('schedulerSnapshot.colQuotaBurstRemaining')"
      width="78"
    />
    <el-table-column
      prop="quotaBurstPeakBorrowed"
      :label="t('schedulerSnapshot.colQuotaBurstPeakBorrowed')"
      width="102"
    />
    <el-table-column
      prop="groupSharedMaxRunningJobs"
      :label="t('schedulerSnapshot.colGroupSharedMax')"
      width="92"
    />
    <DatetimeColumn
      prop="quotaResetWindowExpiresAt"
      :label="t('schedulerSnapshot.colQuotaWindow')"
      width="124"
    />
    <el-table-column
      :label="t('schedulerSnapshot.colActions')"
      width="120"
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
          {{ t('schedulerSnapshot.actionCopyCode') }}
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
  import { queuePartitionCapacity, tagTypeForKey } from '../schedulerSnapshotPresentation'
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
    gap: 6px;
  }
  .cell-main {
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm);
    flex-wrap: wrap;
    min-width: 0;
    max-width: 100%;
  }
  .cell-sub {
    font-size: 12px;
    color: var(--color-text-tertiary);
  }
</style>
