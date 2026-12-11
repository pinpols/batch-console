<template>
  <DetailDrawer
    :visible="claimedTasksVisible"
    :title="t('workerManagement.claimedTasksTitle')"
    size="920px"
    @update:visible="emit('update:claimedTasksVisible', $event)"
  >
    <div v-if="claimedTasksWorker" class="claimed-tasks-context">
      {{ t('workerManagement.claimedTasksWorker', { code: claimedTasksWorker }) }}
      <span v-if="!claimedTasksLoading">
        · {{ t('workerManagement.claimedTasksCount', { n: claimedTaskRows.length }) }}
      </span>
    </div>
    <el-alert
      v-if="claimedTasksError"
      type="error"
      :closable="false"
      show-icon
      :title="t('workerManagement.claimedTasksLoadFailed')"
    />
    <el-table v-else v-loading="claimedTasksLoading" :data="claimedTaskRows" size="small" stripe>
      <el-table-column :label="t('workerManagement.claimedTaskId')" width="144">
        <template #default="{ row }">
          <div class="cell-stack mono">
            <span>#{{ row.id }}</span>
            <span class="cell-sub"
              >J:{{ row.jobInstanceId ?? '—' }} · P:{{ row.jobPartitionId ?? '—' }}</span
            >
          </div>
        </template>
      </el-table-column>
      <el-table-column :label="t('workerManagement.claimedTaskTypeSeq')" min-width="144">
        <template #default="{ row }">{{ row.taskType }} / {{ row.taskSeq }}</template>
      </el-table-column>
      <el-table-column
        prop="taskStatus"
        :label="t('workerManagement.claimedTaskStatus')"
        width="118"
      >
        <template #default="{ row }">
          <StatusTag :value="String(row.taskStatus ?? '')" category="task" />
        </template>
      </el-table-column>
      <el-table-column
        prop="errorCode"
        :label="t('workerManagement.claimedTaskErrorCode')"
        min-width="148"
      >
        <template #default="{ row }"
          ><CopyableText v-if="row.errorCode" :text="row.errorCode" /><span v-else
            >—</span
          ></template
        >
      </el-table-column>
      <el-table-column :label="t('workerManagement.claimedTaskStarted')" width="164">
        <template #default="{ row }">{{ fmtDatetime(row.startedAt) }}</template>
      </el-table-column>
      <template #empty>
        {{ t('workerManagement.claimedTasksEmpty') }}
      </template>
    </el-table>
  </DetailDrawer>

  <DetailDrawer
    :visible="channelDetailVisible"
    :title="t('workerManagement.channelDetailTitle')"
    size="640px"
    @update:visible="emit('update:channelDetailVisible', $event)"
  >
    <el-descriptions v-if="channelDetailRow" :column="isMobile ? 1 : 2" border size="small">
      <el-descriptions-item :label="t('workerManagement.channelCodeLabel')">{{
        channelDetailRow.channelCode
      }}</el-descriptions-item>
      <el-descriptions-item :label="t('workerManagement.channelTypeLabel')">{{
        channelDetailRow.channelType
      }}</el-descriptions-item>
      <el-descriptions-item :label="t('workerManagement.channelColEnabled')">
        {{ channelDetailRow.enabled ? t('workerManagement.yes') : t('workerManagement.no') }}
      </el-descriptions-item>
      <el-descriptions-item :label="t('workerManagement.channelColTimeout')">{{
        channelDetailRow.timeoutSeconds ?? '—'
      }}</el-descriptions-item>
      <el-descriptions-item
        :label="t('workerManagement.channelColUpdated')"
        :span="isMobile ? 1 : 2"
        >{{ channelDetailRow.updatedAt || '—' }}</el-descriptions-item
      >
      <el-descriptions-item
        :label="t('workerManagement.channelDetailRawResponse')"
        :span="isMobile ? 1 : 2"
      >
        <JsonPreview :data="channelDetailRow" />
      </el-descriptions-item>
    </el-descriptions>
  </DetailDrawer>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import { fmtDatetime } from '@/utils/datetime'
  import type {
    ConsoleFileChannelResponse,
    ConsoleWorkerClaimedTaskResponse,
  } from '@/types/console-api'

  defineProps<{
    claimedTasksVisible: boolean
    claimedTasksWorker: string
    claimedTasksLoading: boolean
    claimedTasksError: boolean
    claimedTaskRows: ConsoleWorkerClaimedTaskResponse[]
    channelDetailVisible: boolean
    channelDetailRow: ConsoleFileChannelResponse | null
    isMobile: boolean
  }>()

  const emit = defineEmits<{
    (e: 'update:claimedTasksVisible', value: boolean): void
    (e: 'update:channelDetailVisible', value: boolean): void
  }>()

  const { t } = useI18n({ useScope: 'global' })
</script>
