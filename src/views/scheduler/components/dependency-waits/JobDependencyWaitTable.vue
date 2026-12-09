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
    <el-table-column prop="jobCode" :label="t('dependencyWaits.jobCode')" min-width="120">
      <template #default="{ row }">
        <CopyableText v-if="row.jobCode" :text="String(row.jobCode)" />
        <span v-else>—</span>
      </template>
    </el-table-column>
    <el-table-column prop="bizDate" :label="t('dependencyWaits.businessDate')" width="98" />
    <el-table-column :label="t('dependencyWaits.status')" width="94">
      <template #default="{ row }">
        <el-tag :type="waitStatusTone(row.waitStatus)">
          {{ t(`dependencyWaits.states.${row.waitStatus}`) }}
        </el-tag>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.dependencies')" min-width="128">
      <template #default="{ row }">
        <CopyableText
          v-if="dependencySnapshotText(row.dependencySnapshot) !== '—'"
          :text="dependencySnapshotText(row.dependencySnapshot)"
          :copyable="false"
        />
        <span v-else>—</span>
      </template>
    </el-table-column>
    <el-table-column
      prop="lastNotReadyReason"
      :label="t('dependencyWaits.blockedReason')"
      min-width="128"
    >
      <template #default="{ row }">
        <CopyableText
          v-if="row.lastNotReadyReason"
          :text="String(row.lastNotReadyReason)"
          :copyable="false"
        />
        <span v-else>—</span>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.lastCheckedAt')" width="136">
      <template #default="{ row }">{{ fmtDatetime(row.lastCheckedAt) }}</template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.timeoutAlertedAt')" width="136">
      <template #default="{ row }">{{ fmtDatetime(row.timeoutAlertedAt) }}</template>
    </el-table-column>
    <el-table-column
      prop="attemptCount"
      :label="t('dependencyWaits.attempts')"
      width="68"
      align="right"
    />
    <el-table-column prop="requestId" :label="t('dependencyWaits.requestId')" min-width="120">
      <template #default="{ row }">
        <CopyableText v-if="row.requestId" :text="String(row.requestId)" />
        <span v-else>—</span>
      </template>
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
