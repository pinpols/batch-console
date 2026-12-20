<template>
  <el-table
    v-loading="props.loading"
    :data="props.waits"
    row-key="requestId"
    stripe
    border
    size="small"
    class="console-table"
    :aria-label="t('dependencyWaits.jobTab')"
  >
    <template #empty>
      <EmptyState variant="empty" :description="t('dependencyWaits.noJobWaits')" :image-size="80" />
    </template>
    <el-table-column prop="jobCode" :label="t('dependencyWaits.jobCode')" min-width="170">
      <template #default="{ row }">
        <CopyableText v-if="row.jobCode" :text="String(row.jobCode)" />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <el-table-column prop="bizDate" :label="t('dependencyWaits.businessDate')" width="118" />
    <el-table-column :label="t('dependencyWaits.status')" width="128">
      <template #default="{ row }">
        <span class="cell-inline-pair">
          <el-tag size="small" :type="waitStatusTone(row.waitStatus)">
            {{ t(`dependencyWaits.states.${row.waitStatus}`) }}
          </el-tag>
          <span v-if="row.attemptCount" class="cell-inline-pair__sub"
            >· {{ t('dependencyWaits.attempts') }} {{ row.attemptCount }}</span
          >
        </span>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.dependencies')" min-width="160">
      <template #default="{ row }">
        <CopyableText
          v-if="dependencySnapshotText(row.dependencySnapshot) !== '—'"
          :text="dependencySnapshotText(row.dependencySnapshot)"
          :copyable="false"
        />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <el-table-column
      prop="lastNotReadyReason"
      :label="t('dependencyWaits.blockedReason')"
      min-width="150"
    >
      <template #default="{ row }">
        <CopyableText
          v-if="row.lastNotReadyReason"
          :text="String(row.lastNotReadyReason)"
          :copyable="false"
        />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.lastCheckedAt')" width="160">
      <template #default="{ row }">{{ fmtDatetime(row.lastCheckedAt) }}</template>
    </el-table-column>
  </el-table>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import type { JobDependencyWait } from '@/api/dependencyWaits'
  import { fmtDatetime } from '@/utils/datetime'
  import { dependencySnapshotText, waitStatusTone } from '../../dependencyWaitsPresentation'

  const props = defineProps<{ waits: JobDependencyWait[]; loading: boolean }>()
  const { t } = useI18n({ useScope: 'global' })
</script>
