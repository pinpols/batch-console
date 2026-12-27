<template>
  <div v-if="jobInstanceId" class="wf-expand-card" :class="{ 'wf-expand-card--flat': flat }">
    <div v-if="detail?.error && !detail?.instance" class="wf-expand-card__error-load">
      <span>{{ t('monitor.nodeExecutionLoadFailed') }}</span>
      <el-button link size="small" type="primary" @click="emit('retry', jobInstanceId)">
        {{ t('common.retry') }}
      </el-button>
    </div>

    <div v-else-if="detail?.loading && !inst" class="wf-expand-card__skeleton">
      <el-skeleton :rows="3" animated />
    </div>

    <template v-else>
      <!-- 顶部摘要条：作业编码、实例号、分片、队列/分组与可选跳转入口 -->
      <div class="wf-expand-card__head">
        <div class="wf-expand-card__head-left">
          <span v-if="inst?.jobCode" class="wf-expand-card__job">{{ inst.jobCode }}</span>
          <span v-if="inst?.instanceNo" class="wf-expand-card__chip">{{ inst.instanceNo }}</span>
          <span v-if="partitionSummary" class="wf-expand-card__meta">
            {{ t('monitor.profilePartitionsDone') }} <strong>{{ partitionSummary }}</strong>
          </span>
          <span v-if="inst?.queueCode" class="wf-expand-card__meta">
            {{ t('monitor.detailMetricQueue') }} <strong>{{ inst.queueCode }}</strong>
          </span>
          <span v-if="inst?.workerGroup" class="wf-expand-card__meta">
            {{ t('monitor.profileWorkerGroup') }} <strong>{{ inst.workerGroup }}</strong>
          </span>
          <span v-if="triggerLabel" class="wf-expand-card__meta">
            {{ t('monitor.profileTriggerSource') }} <strong>{{ triggerLabel }}</strong>
          </span>
        </div>
        <router-link
          v-if="!hideHeaderLink"
          class="wf-expand-card__link"
          :to="`/monitor/job-instances/${jobInstanceId}`"
        >
          {{ t('monitor.nodeExecutionOpenInstance') }} →
        </router-link>
      </div>

      <!-- 错误直达条（仅失败态展示） -->
      <div v-if="errorText" class="wf-expand-card__alert">
        {{ errorText }}
      </div>

      <!-- 均衡双栏键值网格（运行档案 + 结果摘要自然流式排布，避免左右高度失衡留白） -->
      <div v-if="inst || timeRangeText" class="wf-expand-card__kv-grid">
        <div class="wf-expand-card__kv">
          <span class="wf-expand-card__label">{{ t('monitor.detailMetricBizDate') }}</span>
          <span class="wf-expand-card__val wf-expand-card__val--mono">
            {{ inst?.bizDate || '—' }}
          </span>
        </div>
        <div class="wf-expand-card__kv">
          <span class="wf-expand-card__label">{{ t('monitor.partColTimeRange') }}</span>
          <span class="wf-expand-card__val wf-expand-card__val--mono">
            {{ timeRangeText || '—' }}
          </span>
        </div>
        <div v-if="inst?.deadlineAt" class="wf-expand-card__kv">
          <span class="wf-expand-card__label">{{ t('monitor.detailDeadline') }}</span>
          <span class="wf-expand-card__val wf-expand-card__val--mono">
            {{ fmtDatetime(inst.deadlineAt) }}
          </span>
        </div>
        <div v-if="inst?.traceId" class="wf-expand-card__kv">
          <span class="wf-expand-card__label">{{ t('monitor.detailMetricTrace') }}</span>
          <router-link
            class="cell-link wf-expand-card__val wf-expand-card__val--mono"
            :to="`/observability/trace?traceId=${inst.traceId}`"
          >
            {{ inst.traceId }}
          </router-link>
        </div>
        <div v-for="item in resultFields" :key="`res-${item.key}`" class="wf-expand-card__kv">
          <span class="wf-expand-card__label">{{ fieldLabel(item) }}</span>
          <span
            class="wf-expand-card__val"
            :class="[
              item.mono ? 'wf-expand-card__val--mono' : '',
              item.tone ? `is-${item.tone}` : '',
            ]"
          >
            {{ item.value }}
          </span>
        </div>
        <div
          v-for="item in compactParamFields"
          :key="`param-${item.key}`"
          class="wf-expand-card__kv"
        >
          <span class="wf-expand-card__label">{{ fieldLabel(item) }}</span>
          <div v-if="item.copyValue" class="wf-expand-card__copy-wrap">
            <span class="wf-expand-card__val">{{ item.value }}</span>
            <button
              type="button"
              class="wf-expand-card__copy-btn"
              @click.stop="copyValue(item.copyValue)"
            >
              <Copy :size="11" aria-hidden="true" />
              <span>{{ t('common.copy') }}</span>
            </button>
          </div>
          <span
            v-else
            class="wf-expand-card__val"
            :class="item.mono ? 'wf-expand-card__val--mono' : ''"
          >
            {{ item.value }}
          </span>
        </div>
      </div>
    </template>
  </div>
  <div
    v-else
    class="wf-expand-card wf-expand-card--empty"
    :class="{ 'wf-expand-card--flat': flat }"
  >
    {{ t('monitor.nodeExecutionNoInstance') }}
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Copy } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { copyText } from '@/utils/clipboard'
  import { fmtDatetime } from '@/utils/datetime'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { extractHumanReadableFields, type ReadableFieldItem } from '@/utils/humanReadablePayload'
  import type { ConsoleJobPartitionResponse } from '@/api/queries/partitions'
  import type {
    ConsoleJobInstanceResponse,
    ConsoleJobStepInstanceResponse,
    ConsoleWorkflowNodeRunResponse,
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

  const props = defineProps<{
    jobInstanceId?: number | null
    detail?: WorkflowNodeExecutionDetailView
    node?: ConsoleWorkflowNodeRunResponse | null
    isMobile: boolean
    isCompact: boolean
    hideHeaderLink?: boolean
    flat?: boolean
  }>()

  const emit = defineEmits<{
    (e: 'retry', jobInstanceId: number): void
  }>()

  const { t, te } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel()

  const inst = computed(() => props.detail?.instance ?? null)

  const formatOpts = computed(() => ({
    yesLabel: t('common.yes'),
    noLabel: t('common.no'),
    countLabel: (count: number) => t('monitor.payloadItemCount', { count }),
    resolveEnum: resolveEnumLabel,
  }))

  const partitionSummary = computed(() => {
    if (inst.value?.totalPartitions != null && inst.value.totalPartitions > 0) {
      return `${inst.value.completedPartitions ?? 0} / ${inst.value.totalPartitions}`
    }
    return ''
  })

  const triggerLabel = computed(() => {
    const raw = inst.value?.rootTriggerType || inst.value?.triggerType
    return raw ? resolveEnumLabel('triggerType', raw) : ''
  })

  const timeRangeText = computed(() => {
    const start = inst.value?.startedAt || props.node?.startedAt
    const end = inst.value?.finishedAt || props.node?.finishedAt
    if (start && end) return `${fmtDatetime(start)} ~ ${fmtDatetime(end)}`
    if (start) return fmtDatetime(start)
    if (end) return fmtDatetime(end)
    return ''
  })

  const PARAM_OMIT_KEYS = new Set(['jobCode', 'traceId', 'triggerType', 'bizDate'])
  const compactParamFields = computed(() =>
    extractHumanReadableFields(inst.value?.paramsSnapshot, formatOpts.value).filter(
      (item) => !PARAM_OMIT_KEYS.has(item.key) && !item.multiline,
    ),
  )

  const resultFields = computed(() =>
    extractHumanReadableFields(inst.value?.resultSummary, formatOpts.value).filter(
      (item) => item.key !== 'jobInstanceId',
    ),
  )

  const errorText = computed(() => {
    const code = props.node?.errorCode
    const msg = props.node?.errorMessage
    if (!code && !msg) return ''
    const body =
      code === 'EXTERNAL_OUTCOME_UNKNOWN'
        ? t('filePipelineObservability.externalOutcomeUnknown')
        : msg
    return [code ? `[${code}]` : '', body].filter(Boolean).join(' ')
  })

  function fieldLabel(item: ReadableFieldItem): string {
    if (item.labelKey && te(item.labelKey)) return t(item.labelKey)
    return item.rawKey
  }

  async function copyValue(text: string) {
    const ok = await copyText(text)
    if (ok) ElMessage.success(t('common.copied'))
  }
</script>

<style scoped>
  .wf-expand-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 14px;
    background: var(--color-bg-subtle);
    font-size: var(--font-size-xs);
  }

  .wf-expand-card--flat {
    padding: 0;
    background: transparent;
  }

  .wf-expand-card--empty {
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 20px 14px;
    color: var(--color-text-tertiary);
  }

  .wf-expand-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    flex-wrap: wrap;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--color-border-lighter);
  }

  .wf-expand-card__head-left {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 12px;
    min-width: 0;
  }

  .wf-expand-card__job {
    font-family: var(--font-mono);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .wf-expand-card__chip {
    padding: 1px 7px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 11px;
  }

  .wf-expand-card__meta {
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }

  .wf-expand-card__meta strong {
    margin-left: 3px;
    font-family: var(--font-mono);
    font-weight: 500;
    color: var(--color-text-primary);
  }

  .wf-expand-card__skeleton {
    padding: 4px 0;
  }

  .wf-expand-card__link {
    color: var(--color-primary-text);
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
  }

  .wf-expand-card__link:hover {
    text-decoration: underline;
  }

  .wf-expand-card__kv-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 24px;
    padding: 4px 12px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .wf-expand-card--flat .wf-expand-card__kv-grid {
    padding: 2px 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }

  .wf-expand-card__kv {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    padding: 5.5px 0;
    border-bottom: 1px solid var(--color-border-lighter);
    line-height: 1.45;
    min-width: 0;
  }

  .wf-expand-card__label {
    color: var(--color-text-tertiary);
    flex-shrink: 0;
    white-space: nowrap;
  }

  .wf-expand-card__val {
    color: var(--color-text-primary);
    font-weight: 500;
    text-align: right;
    min-width: 0;
    overflow-wrap: anywhere;
    font-variant-numeric: tabular-nums;
  }

  .wf-expand-card__val--mono {
    font-family: var(--font-mono);
  }

  .wf-expand-card__val.is-success {
    color: var(--color-success-text);
  }

  .wf-expand-card__val.is-danger {
    color: var(--color-danger-text);
  }

  .wf-expand-card__copy-wrap {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .wf-expand-card__copy-btn {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 20px;
    padding: 0 6px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-xs);
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-size: 11px;
    cursor: pointer;
  }

  .wf-expand-card__copy-btn:hover {
    color: var(--color-primary-text);
    border-color: color-mix(in srgb, var(--color-primary) 30%, var(--color-border-light));
  }

  .wf-expand-card__copy-btn:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--color-primary) 55%, transparent);
    outline-offset: 1px;
  }

  .wf-expand-card__empty-col {
    padding: 12px 0;
    text-align: center;
    color: var(--color-text-tertiary);
  }

  .wf-expand-card__error-load {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--color-danger-text);
  }

  .wf-expand-card__alert {
    padding: 6px 10px;
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-danger) 26%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-danger) 6%, var(--color-bg-card));
    color: var(--color-danger-text);
    font-family: var(--font-mono);
    overflow-wrap: anywhere;
  }

  @media (max-width: 960px) {
    .wf-expand-card__kv-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
