<template>
  <aside ref="asideRef" class="run-split-aside" tabindex="-1">
    <template v-if="node">
      <div class="run-aside__head">
        <div class="run-aside__title-wrap">
          <h3 class="run-aside__title">{{ nodeTitle }}</h3>
          <span class="run-aside__sub">
            {{ node.nodeCode }}
            <template v-if="node.nodeType"> · {{ node.nodeType }}</template>
            <template v-if="node.runSeq"> · #{{ node.runSeq }}</template>
          </span>
        </div>
        <StatusTag :value="String(node.nodeStatus ?? '')" category="partition" />
      </div>

      <!-- 失败或跳过原因直出 -->
      <div
        v-if="nodeErrorOrSkipText"
        class="run-aside__note"
        :class="{ 'is-danger': isNodeFailed }"
      >
        <span class="run-aside__note-title">
          {{ node.errorCode || t('monitor.nodeColError') }}
        </span>
        <span>{{ nodeErrorOrSkipText }}</span>
      </div>

      <!-- 关联作业实例卡片（有则下钻，失败且无关联则明确提示不猜测） -->
      <div v-if="node.jobInstanceId" class="run-aside__note">
        <span class="run-aside__note-title">
          {{ t('monitor.nodeColJobInstance') }} #{{ node.jobInstanceId }}
        </span>
        <span v-if="partitionSummary">{{ partitionSummary }}</span>
        <div class="run-aside__actions">
          <el-button
            type="primary"
            size="small"
            plain
            @click="emit('open-job', node.jobInstanceId, node.nodeCode)"
          >
            {{ isNodeFailed ? t('monitor.openFailedJob') : t('monitor.openRelatedJob') }} →
          </el-button>
          <el-button
            v-if="canReplayNode"
            type="warning"
            size="small"
            plain
            :icon="RotateCcw"
            :disabled="actionPending || writesFrozen"
            :loading="replayNodeLoadingId === node.id"
            @click="emit('replay-node', node)"
          >
            {{ t('monitor.nodeActionReplayJob') }}
          </el-button>
          <el-button
            v-if="canSkipNode"
            type="warning"
            size="small"
            plain
            :icon="SkipForward"
            :disabled="actionPending || writesFrozen"
            @click="emit('skip-node', node)"
          >
            {{ t('monitor.nodeActionSkip') }}
          </el-button>
        </div>
      </div>
      <div v-else-if="isNodeFailed" class="run-aside__note is-danger">
        <span>{{ t('monitor.nodeNoJobInstance') }}</span>
      </div>
      <div v-else-if="canSkipNode" class="run-aside__actions">
        <el-button
          type="warning"
          size="small"
          plain
          :icon="SkipForward"
          :disabled="actionPending || writesFrozen"
          @click="emit('skip-node', node)"
        >
          {{ t('monitor.nodeActionSkip') }}
        </el-button>
      </div>

      <!-- 节点关键时间与重试 -->
      <div class="run-aside__kv-list">
        <div class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.nodeColStarted') }}</span>
          <span class="run-aside__kv-val">
            <DatetimeText :value="node.startedAt" />
          </span>
        </div>
        <div class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('jobInstanceList.colDuration') }}</span>
          <span class="run-aside__kv-val">
            {{ node.durationMs != null ? fmtDuration(node.durationMs) : '—' }}
          </span>
        </div>
        <div v-if="node.retryCount" class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.nodeColRetry') }}</span>
          <span class="run-aside__kv-val">{{ node.retryCount }}</span>
        </div>
        <div v-if="hasOtherFailedNode && !isNodeFailed" class="run-aside__kv">
          <el-button link size="small" type="danger" @click="emit('focus-failed')">
            {{ t('workflowProgress.attentionTitle') }} →
          </el-button>
        </div>
      </div>

      <!-- 关联作业的步骤/分区快速证据（默认折叠，按需展开避免撑破单屏） -->
      <details v-if="node.jobInstanceId" class="run-aside__fold">
        <summary class="run-aside__fold-summary">
          {{ t('monitor.detailTabSteps') }} · {{ t('monitor.partitionTitle') }}
        </summary>
        <div class="run-aside__fold-body">
          <WorkflowRunNodeDetailExpand
            :job-instance-id="node.jobInstanceId"
            :detail="executionDetail"
            :is-mobile="isMobile"
            :is-compact="true"
            @retry="(id) => emit('retry-detail', id)"
          />
        </div>
      </details>
    </template>

    <div v-else class="run-aside__note">
      <span>{{ t('workflowProgress.selectHint') }}</span>
    </div>

    <!-- 异常工作流的运行诊断分析（折叠收纳，按需展开） -->
    <details v-if="run && showDiagnosis" class="run-aside__fold" @toggle="onDiagnosisToggle">
      <summary class="run-aside__fold-summary">
        <span class="detail-tab-label">
          <span>{{ t('aiDiag.harness.title') }}</span>
          <span class="detail-tab-dot" aria-hidden="true" />
        </span>
      </summary>
      <div v-if="diagnosisOpened" class="run-aside__fold-body">
        <JobInstanceDiagnosisPanel
          flat
          target-type="WORKFLOW_RUN"
          :instance-id="run.id"
          :tenant-id="run.tenantId"
          :instance-status="run.runStatus"
        />
      </div>
    </details>

    <!-- 低频运行标识与时间（默认折叠） -->
    <details v-if="run" class="run-aside__fold">
      <summary class="run-aside__fold-summary">
        {{ t('monitor.detailTimeSection') }} · #{{ run.id }}
      </summary>
      <div class="run-aside__fold-body run-aside__kv-list">
        <div class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.runDetailStarted') }}</span>
          <span class="run-aside__kv-val"><DatetimeText :value="run.startedAt" /></span>
        </div>
        <div class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.runDetailFinished') }}</span>
          <span class="run-aside__kv-val"><DatetimeText :value="run.finishedAt" /></span>
        </div>
        <div class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.runDetailDefId') }}</span>
          <span class="run-aside__kv-val">#{{ run.workflowDefinitionId }}</span>
        </div>
        <div v-if="run.traceId" class="run-aside__kv">
          <span class="run-aside__kv-label">{{ t('monitor.runDetailTrace') }}</span>
          <CopyableText :text="String(run.traceId)" />
        </div>
      </div>
    </details>
  </aside>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { RotateCcw, SkipForward } from '@lucide/vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import JobInstanceDiagnosisPanel from '@/components/diagnosis/JobInstanceDiagnosisPanel.vue'
  import WorkflowRunNodeDetailExpand from './WorkflowRunNodeDetailExpand.vue'
  import { fmtDuration } from '@/utils/datetime'
  import { workflowNodeSkipReasonText } from '../workflowNodeSkipReason'
  import type {
    ConsoleJobInstanceResponse,
    ConsoleJobStepInstanceResponse,
    ConsoleWorkflowNodeRunResponse,
    ConsoleWorkflowRunResponse,
  } from '@/types/console-api'
  import type { ConsoleJobPartitionResponse } from '@/api/queries/partitions'

  const props = defineProps<{
    run: ConsoleWorkflowRunResponse | null
    node: ConsoleWorkflowNodeRunResponse | null
    nodeName?: string | null
    partitionSummary?: string | null
    canReplayNode: boolean
    canSkipNode: boolean
    actionPending: boolean
    writesFrozen: boolean
    replayNodeLoadingId: number | null
    hasOtherFailedNode: boolean
    showDiagnosis: boolean
    isMobile: boolean
    executionDetail?: {
      loading: boolean
      error: boolean
      instance: ConsoleJobInstanceResponse | null
      partitions: ConsoleJobPartitionResponse[]
      partitionTotal: number
      steps: ConsoleJobStepInstanceResponse[]
      stepTotal: number
    }
  }>()

  const emit = defineEmits<{
    'open-job': [jobInstanceId: number, nodeCode?: string | null]
    'replay-node': [node: ConsoleWorkflowNodeRunResponse]
    'skip-node': [node: ConsoleWorkflowNodeRunResponse]
    'retry-detail': [jobInstanceId: number]
    'focus-failed': []
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const asideRef = ref<HTMLElement | null>(null)
  const diagnosisOpened = ref(false)

  const nodeTitle = computed(() => props.nodeName || props.node?.nodeCode || '—')
  const isNodeFailed = computed(() => {
    const s = (props.node?.nodeStatus ?? '').toUpperCase()
    return s === 'FAILED' || s === 'PARTIAL_FAILED' || s === 'ERROR'
  })
  const nodeErrorOrSkipText = computed(() => {
    if (!props.node) return ''
    return [props.node.errorMessage, workflowNodeSkipReasonText(props.node, t)]
      .filter(Boolean)
      .join(' · ')
  })

  function onDiagnosisToggle(event: Event) {
    if ((event.target as HTMLDetailsElement | null)?.open) {
      diagnosisOpened.value = true
    }
  }

  defineExpose({
    focusPanel: () => asideRef.value?.focus({ preventScroll: true }),
  })
</script>
