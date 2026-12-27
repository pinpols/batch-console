<template>
  <aside ref="asideRef" class="run-split-aside" tabindex="-1">
    <!-- 选中步骤详情（主区点击步骤立即同步） -->
    <template v-if="selectedStep">
      <div class="run-aside__head">
        <div class="run-aside__title-wrap">
          <h3 class="run-aside__title">{{ selectedStep.stepCode }}</h3>
          <span class="run-aside__sub">
            {{ selectedStep.stepType || 'STEP' }} · {{ t('monitor.stepColRetry') }}
            {{ selectedStep.retryCount ?? 0 }}
          </span>
        </div>
        <StatusTag :value="String(selectedStep.stepStatus ?? '')" category="partition" />
      </div>

      <div
        v-if="selectedStep.errorCode || selectedStep.errorMessage"
        class="run-aside__note is-danger"
      >
        <span v-if="selectedStep.errorCode" class="run-aside__note-title">
          {{ selectedStep.errorCode }}
        </span>
        <span v-if="selectedStep.errorCode === 'EXTERNAL_OUTCOME_UNKNOWN'">
          {{ t('filePipelineObservability.externalOutcomeUnknown') }}
        </span>
        <span v-if="selectedStep.errorMessage">{{ selectedStep.errorMessage }}</span>
        <div class="run-aside__actions">
          <el-button
            v-if="row.traceId"
            size="small"
            type="primary"
            plain
            @click="emit('open-logs')"
          >
            {{ t('monitor.viewExecLogs') }} →
          </el-button>
          <el-button
            v-if="canRetryFailedPartitions && canWriteSystem"
            size="small"
            type="warning"
            plain
            :disabled="writesFrozen"
            @click="emit('retry-failed-partitions')"
          >
            {{ t('monitor.detailRetryFailedPartitions') }}
          </el-button>
        </div>
      </div>

      <div class="run-aside__kv-list">
        <div class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.stepColStarted') }}</span>
          <span class="run-aside__kv-val">{{ fmtDatetime(selectedStep.startedAt) }}</span>
        </div>
        <div class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.stepColFinished') }}</span>
          <span class="run-aside__kv-val">{{ fmtDatetime(selectedStep.finishedAt) }}</span>
        </div>
        <div class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('jobInstanceList.colDuration') }}</span>
          <span class="run-aside__kv-val">{{ stepDurationLabel || '—' }}</span>
        </div>
        <div v-if="selectedStep.relatedPipelineInstanceId" class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.stepColPipelineProgress') }}</span>
          <router-link
            class="cell-link"
            :to="`/files/pipeline-obs?pipelineInstanceId=${selectedStep.relatedPipelineInstanceId}`"
          >
            #{{ selectedStep.relatedPipelineInstanceId }} →
          </router-link>
        </div>
      </div>
    </template>

    <!-- 执行语句预览（若有 SQL，支持一键复制） -->
    <div v-if="overviewSummary.sqlPreview" class="run-aside__note">
      <div class="run-aside__head">
        <span class="run-aside__note-title">
          {{ overviewSummary.taskType ? overviewSummary.taskType.toUpperCase() : 'SQL' }}
        </span>
        <el-button link size="small" @click="emit('copy', overviewSummary.sqlPreview)">
          {{ t('common.copy') }}
        </el-button>
      </div>
      <code class="job-inspector-sql">{{ overviewSummary.sqlPreview }}</code>
    </div>

    <!-- 快捷操作入口 -->
    <div v-if="row.traceId && !selectedStep?.errorCode" class="run-aside__actions">
      <el-button size="small" plain @click="emit('open-logs')">
        {{ t('monitor.viewExecLogs') }} →
      </el-button>
    </div>

    <!-- 运行时间与 SLA（次要标识默认折叠，保持右栏单屏清爽） -->
    <details class="run-aside__fold">
      <summary class="run-aside__fold-summary">
        {{ t('monitor.detailTimeSection') }} · #{{ row.id }}
      </summary>
      <div class="run-aside__fold-body run-aside__kv-list">
        <div class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.detailStarted') }}</span>
          <span class="run-aside__kv-val">{{ fmtDatetime(row.startedAt) }}</span>
        </div>
        <div class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.detailFinished') }}</span>
          <span class="run-aside__kv-val">{{ fmtDatetime(row.finishedAt) }}</span>
        </div>
        <div class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.detailDeadline') }}</span>
          <span class="run-aside__kv-val">{{ fmtDatetime(row.deadlineAt) }}</span>
        </div>
        <div v-if="overviewSummary.triggerType" class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('jobInstanceList.colTrigger') }}</span>
          <span class="run-aside__kv-val">{{ overviewSummary.triggerType }}</span>
        </div>
        <div v-if="row.slaAlertedAt" class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.detailSlaAlerted') }}</span>
          <span class="run-aside__kv-val">{{ fmtDatetime(row.slaAlertedAt) }}</span>
        </div>
        <div v-if="row.parentInstanceId" class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.detailParentInstance') }}</span>
          <router-link class="cell-link" :to="`/monitor/job-instances/${row.parentInstanceId}`">
            #{{ row.parentInstanceId }}
          </router-link>
        </div>
        <div v-if="row.relatedFileId" class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.detailRelatedFile') }}</span>
          <router-link class="cell-link" :to="`/files/list?fileId=${row.relatedFileId}`">
            #{{ row.relatedFileId }}
          </router-link>
        </div>
      </div>
    </details>

    <!-- 运行参数与原始报文（默认折叠，按需查阅） -->
    <details class="run-aside__fold">
      <summary class="run-aside__fold-summary">
        {{ t('monitor.rawPayloadFold') }}
      </summary>
      <div class="run-aside__fold-body job-inspector-raw">
        <div class="job-inspector-raw__block">
          <span class="run-aside__kv-label">{{ t('jobInstanceDetail.paramsSnapshot') }}</span>
          <JsonPreview :data="row.paramsSnapshot" />
        </div>
        <div class="job-inspector-raw__block">
          <span class="run-aside__kv-label">{{ t('jobInstanceDetail.resultSummary') }}</span>
          <JsonPreview :data="row.resultSummary" />
        </div>
      </div>
    </details>
  </aside>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { fmtDatetime } from '@/utils/datetime'
  import StatusTag from '@/components/common/StatusTag.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import type {
    ConsoleJobInstanceResponse,
    ConsoleJobStepInstanceResponse,
  } from '@/types/console-api'
  import { buildJobOverviewSummary } from '../jobOverviewSummary'

  const props = defineProps<{
    row: ConsoleJobInstanceResponse
    selectedStep: ConsoleJobStepInstanceResponse | null
    stepDurationLabel: string
    canRetryFailedPartitions: boolean
    canWriteSystem: boolean
    writesFrozen: boolean
  }>()

  const emit = defineEmits<{
    'open-logs': []
    'retry-failed-partitions': []
    copy: [text: string]
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const asideRef = ref<HTMLElement | null>(null)

  const overviewSummary = computed(() =>
    buildJobOverviewSummary({
      resultSummary: props.row.resultSummary,
      paramsSnapshot: props.row.paramsSnapshot,
      failureClass: props.row.failureClass,
    }),
  )

  defineExpose({
    focusPanel: () => asideRef.value?.focus({ preventScroll: true }),
  })
</script>

<style scoped>
  .job-inspector-sql {
    display: block;
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1.5;
    color: var(--color-text-primary);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .job-inspector-raw {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .job-inspector-raw__block {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
</style>
