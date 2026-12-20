<template>
  <div v-if="jobInstanceId" class="node-execution-detail">
    <el-skeleton v-if="detail?.loading" animated :rows="3" />
    <el-alert
      v-else-if="detail?.error"
      type="error"
      show-icon
      :closable="false"
      :title="t('monitor.nodeExecutionLoadFailed')"
    >
      <template #default>
        <el-button link type="primary" @click="emit('retry', jobInstanceId)">
          {{ t('common.retry') }}
        </el-button>
      </template>
    </el-alert>
    <template v-else-if="detail?.instance">
      <div class="node-execution-detail__heading">
        <el-descriptions :column="isMobile ? 1 : isCompact ? 2 : 3" border size="small">
          <el-descriptions-item :label="t('monitor.nodeExecutionJob')">
            {{ detail.instance.jobCode }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('monitor.nodeExecutionStatus')">
            <StatusTag :value="String(detail.instance.instanceStatus ?? '')" category="partition" />
          </el-descriptions-item>
          <el-descriptions-item :label="t('monitor.nodeExecutionInstanceNo')">
            {{ detail.instance.instanceNo || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <router-link class="cell-link" :to="`/monitor/job-instances/${jobInstanceId}`">
          {{ t('monitor.nodeExecutionOpenInstance') }} →
        </router-link>
      </div>
      <div class="node-execution-detail__section">
        <strong>
          {{ t('monitor.nodeExecutionPartitions') }}
          <span v-if="detail.partitionTotal">
            ({{ detail.partitions.length }}/{{ detail.partitionTotal }})
          </span>
        </strong>
        <el-table
          :data="detail.partitions"
          size="small"
          stripe
          border
          class="console-table detail-table"
          :empty-text="t('common.noData')"
        >
          <el-table-column
            prop="partitionNo"
            :label="t('monitor.nodeExecutionPartitionNo')"
            width="100"
          />
          <el-table-column
            prop="partitionKey"
            :label="t('monitor.nodeExecutionPartitionKey')"
            min-width="160"
          >
            <template #default="{ row: partition }">
              <CopyableText
                v-if="partition.partitionKey"
                :text="String(partition.partitionKey)"
                :copyable="false"
              />
              <span v-else>{{ partition.partitionKey }}</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('monitor.nodeExecutionStatus')" width="120">
            <template #default="{ row: partition }">
              <StatusTag :value="String(partition.partitionStatus ?? '')" category="partition" />
            </template>
          </el-table-column>
          <el-table-column prop="retryCount" :label="t('monitor.nodeColRetry')" width="80" />
          <el-table-column prop="errorMessage" :label="t('monitor.nodeColError')" min-width="180">
            <template #default="{ row: partition }">
              <CopyableText
                v-if="partition.errorMessage"
                :text="String(partition.errorMessage)"
                :copyable="false"
              />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <div class="node-execution-detail__section">
        <strong>
          {{ t('monitor.nodeExecutionStages') }}
          <span v-if="detail.stepTotal"> ({{ detail.steps.length }}/{{ detail.stepTotal }}) </span>
        </strong>
        <el-table
          :data="detail.steps"
          size="small"
          stripe
          border
          class="console-table detail-table"
          :empty-text="t('common.noData')"
        >
          <el-table-column prop="stepCode" :label="t('monitor.nodeExecutionStage')" min-width="140">
            <template #default="{ row: step }">
              <CopyableText v-if="step.stepCode" :text="String(step.stepCode)" />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column prop="stepType" :label="t('monitor.nodeColType')" width="120" />
          <el-table-column :label="t('monitor.nodeExecutionStatus')" width="120">
            <template #default="{ row: step }">
              <StatusTag :value="String(step.stepStatus ?? '')" category="partition" />
            </template>
          </el-table-column>
          <el-table-column :label="t('monitor.nodeExecutionPipeline')" min-width="150">
            <template #default="{ row: step }">
              <router-link
                v-if="step.relatedPipelineInstanceId"
                class="cell-link"
                :to="`/files/pipeline-obs?pipelineInstanceId=${step.relatedPipelineInstanceId}`"
              >
                {{ t('monitor.nodeExecutionOpenPipeline') }} →
              </router-link>
              <span v-else class="muted">—</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </template>
  </div>
  <EmptyState v-else :description="t('monitor.nodeExecutionNoInstance')" :image-size="48" />
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import StatusTag from '@/components/common/StatusTag.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import type { ConsoleJobPartitionResponse } from '@/api/queries/partitions'
  import type {
    ConsoleJobInstanceResponse,
    ConsoleJobStepInstanceResponse,
  } from '@/types/console-api'

  export interface WorkflowNodeExecutionDetailView {
    loading: boolean
    error: boolean
    instance: ConsoleJobInstanceResponse | null
    partitions: ConsoleJobPartitionResponse[]
    partitionTotal: number
    steps: ConsoleJobStepInstanceResponse[]
    stepTotal: number
  }

  defineProps<{
    jobInstanceId?: number | null
    detail?: WorkflowNodeExecutionDetailView
    isMobile: boolean
    isCompact: boolean
  }>()

  const emit = defineEmits<{
    (e: 'retry', jobInstanceId: number): void
  }>()

  const { t } = useI18n({ useScope: 'global' })
</script>
