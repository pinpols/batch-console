<template>
  <aside class="run-profile-rail wf-node-rail" :aria-label="t('monitor.profileSectionBasic')">
    <div v-if="node" class="run-profile-rail__scroll">
      <!-- 顶部节点概览：标题 + 唯一完整实例跳转入口 + 双 KPI 指标卡（对齐 JobRunProfileRail） -->
      <section class="run-profile-rail__section">
        <div class="run-profile-rail__heading wf-node-rail__heading">
          <span class="wf-node-rail__title" :title="nodeTitle">{{ nodeTitle }}</span>
          <button
            v-if="node.jobInstanceId"
            type="button"
            class="wf-node-rail__open-link"
            @click="emit('open-job', node.jobInstanceId, node.nodeCode)"
          >
            {{ t('monitor.nodeExecutionOpenInstance') }} →
          </button>
        </div>

        <div class="wf-node-rail__identity">
          <div class="wf-node-rail__identity-meta">
            <StatusTag :value="String(node.nodeStatus ?? '')" category="partition" />
            <span v-if="nodeTitle !== node.nodeCode" class="wf-node-rail__code">
              {{ node.nodeCode }}
            </span>
            <span v-if="node.jobInstanceId" class="wf-node-rail__id">
              #{{ node.jobInstanceId }}
            </span>
          </div>
          <div v-if="canReplay || canSkip" class="wf-node-rail__actions">
            <el-button
              v-if="canReplay"
              size="small"
              type="warning"
              plain
              :disabled="actionDisabled"
              :loading="replayLoading"
              @click="emit('replay', node)"
            >
              {{ t('monitor.nodeActionReplayJob') }}
            </el-button>
            <el-button
              v-if="canSkip"
              size="small"
              plain
              :disabled="actionDisabled"
              @click="emit('skip', node)"
            >
              {{ t('monitor.nodeActionSkip') }}
            </el-button>
          </div>
        </div>

        <div v-if="errorText" class="wf-node-rail__alert">
          {{ errorText }}
        </div>

        <div v-if="detail?.error && !inst" class="wf-node-rail__load-err">
          <span>{{ t('monitor.nodeExecutionLoadFailed') }}</span>
          <el-button
            v-if="node.jobInstanceId"
            link
            size="small"
            type="primary"
            @click="emit('retry', node.jobInstanceId)"
          >
            {{ t('common.retry') }}
          </el-button>
        </div>

        <div v-else-if="detail?.loading && !inst" class="wf-node-rail__skeleton">
          <el-skeleton :rows="5" animated />
        </div>

        <template v-else>
          <div class="run-profile-kpis">
            <div class="run-profile-kpi">
              <span class="run-profile-kpi__label">{{ t('monitor.profileTotalDuration') }}</span>
              <span class="run-profile-kpi__value">{{ durationLabel }}</span>
              <span class="run-profile-kpi__sub">
                {{
                  expectedDurationLabel
                    ? t('monitor.profileExpectedDuration', { duration: expectedDurationLabel })
                    : t('monitor.profileNoSlaTarget')
                }}
              </span>
            </div>
            <div class="run-profile-kpi">
              <span class="run-profile-kpi__label">{{ t('monitor.profilePartitionsDone') }}</span>
              <span
                class="run-profile-kpi__value"
                :class="{
                  'is-danger': hasFailedPartitions,
                  'is-success': allPartitionsSucceeded,
                }"
              >
                {{ partitionRatioLabel }}
              </span>
              <span
                class="run-profile-kpi__sub"
                :class="{
                  'is-danger': hasFailedPartitions,
                  'is-success': allPartitionsSucceeded,
                }"
              >
                {{ partitionSubLabel || '—' }}
              </span>
              <span
                v-if="partitionProgressPct != null"
                class="run-profile-kpi__bar"
                aria-hidden="true"
              >
                <span
                  class="run-profile-kpi__bar-fill"
                  :class="{
                    'is-danger': hasFailedPartitions,
                    'is-success': allPartitionsSucceeded,
                  }"
                  :style="{ width: `${partitionProgressPct}%` }"
                />
              </span>
            </div>
          </div>
        </template>
      </section>

      <!-- 基础属性（核心 6 项，默认展开，可按组折叠） -->
      <section v-if="inst && !(detail?.loading && !inst)" class="run-profile-rail__section">
        <button
          type="button"
          class="run-profile-rail__toggle"
          :aria-expanded="openGroups.basic"
          @click="openGroups.basic = !openGroups.basic"
        >
          <span class="run-profile-rail__toggle-left">
            <ChevronRight :size="13" class="run-profile-rail__chevron" aria-hidden="true" />
            <span>{{ t('monitor.profileSectionBasic') }}</span>
          </span>
        </button>
        <div v-show="openGroups.basic" class="run-profile-kv-list">
          <div v-if="inst.jobCode" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailMetricJobCode') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">{{ inst.jobCode }}</span>
          </div>

          <div v-if="inst.instanceNo" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailMetricInstanceNo') }}</span>
            <div class="run-profile-kv__id-wrap">
              <span
                class="run-profile-kv__val run-profile-kv__val--mono run-profile-kv__id-text"
                :title="inst.instanceNo"
              >
                {{ inst.instanceNo }}
              </span>
              <button
                type="button"
                class="run-profile-kv__copy"
                :title="t('common.copy')"
                :aria-label="t('common.copy')"
                @click="copyValue(inst.instanceNo)"
              >
                <Copy :size="12" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailMetricBizDate') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">
              {{ inst.bizDate || '—' }}
            </span>
          </div>

          <div class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.profileTriggerSource') }}</span>
            <span class="run-profile-kv__val">{{ triggerLabel }}</span>
          </div>

          <div v-if="inst.queueCode" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailMetricQueue') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">{{ inst.queueCode }}</span>
          </div>

          <div v-if="inst.workerGroup" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.profileWorkerGroup') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono run-profile-kv__icon-val">
              <component
                :is="resolveWorkerTypeIcon(inst.workerGroup)"
                :size="12"
                class="run-profile-kv__icon"
                aria-hidden="true"
              />
              <span>{{ inst.workerGroup }}</span>
            </span>
          </div>
        </div>
      </section>

      <!-- 时间与关联链路（默认展开，一屏装下核心信息） -->
      <section v-if="!(detail?.loading && !inst)" class="run-profile-rail__section">
        <button
          type="button"
          class="run-profile-rail__toggle"
          :aria-expanded="openGroups.timeLinks"
          @click="openGroups.timeLinks = !openGroups.timeLinks"
        >
          <span class="run-profile-rail__toggle-left">
            <ChevronRight :size="13" class="run-profile-rail__chevron" aria-hidden="true" />
            <span>{{ t('monitor.profileSectionTimeLinks') }}</span>
          </span>
        </button>
        <div v-show="openGroups.timeLinks" class="run-profile-kv-list">
          <div class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailStarted') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">
              {{ fmtDatetime(startedAt) }}
            </span>
          </div>
          <div class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailFinished') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">
              {{ fmtDatetime(finishedAt) }}
            </span>
          </div>
          <div v-if="inst?.deadlineAt" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailDeadline') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">
              {{ fmtDatetime(inst.deadlineAt) }}
            </span>
          </div>
          <div v-if="inst?.traceId" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailMetricTrace') }}</span>
            <div class="run-profile-kv__id-wrap">
              <router-link
                class="cell-link run-profile-kv__val run-profile-kv__val--mono run-profile-kv__id-text"
                :to="`/observability/trace?traceId=${inst.traceId}`"
                :title="inst.traceId"
              >
                {{ inst.traceId }}
              </router-link>
              <button
                type="button"
                class="run-profile-kv__copy"
                :title="t('common.copy')"
                :aria-label="t('common.copy')"
                @click="copyValue(inst.traceId)"
              >
                <Copy :size="12" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- 运行参数与策略（低频字段独立分组，默认折叠） -->
      <section
        v-if="compactParamFields.length > 0 && !(detail?.loading && !inst)"
        class="run-profile-rail__section"
      >
        <button
          type="button"
          class="run-profile-rail__toggle"
          :aria-expanded="openGroups.params"
          @click="openGroups.params = !openGroups.params"
        >
          <span class="run-profile-rail__toggle-left">
            <ChevronRight :size="13" class="run-profile-rail__chevron" aria-hidden="true" />
            <span>{{ t('monitor.profileSectionParams') }}</span>
          </span>
          <span class="run-profile-rail__badge">
            {{ t('monitor.payloadItemCount', { count: compactParamFields.length }) }}
          </span>
        </button>
        <div v-show="openGroups.params" class="run-profile-kv-list">
          <div v-for="item in compactParamFields" :key="item.key" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ fieldLabel(item) }}</span>
            <div v-if="item.copyValue" class="run-profile-kv__id-wrap">
              <span class="run-profile-kv__val">{{ item.value }}</span>
              <button
                type="button"
                class="run-profile-kv__copy"
                :title="t('common.copy')"
                :aria-label="t('common.copy')"
                @click="copyValue(item.copyValue)"
              >
                <Copy :size="12" aria-hidden="true" />
              </button>
            </div>
            <span
              v-else
              class="run-profile-kv__val"
              :class="item.mono ? 'run-profile-kv__val--mono' : ''"
            >
              {{ item.value }}
            </span>
          </div>
        </div>
      </section>

      <!-- 执行结果摘要（异常/失败自动展开，正常态默认折叠） -->
      <section
        v-if="resultFields.length > 0 && !(detail?.loading && !inst)"
        class="run-profile-rail__section"
      >
        <button
          type="button"
          class="run-profile-rail__toggle"
          :aria-expanded="openGroups.result"
          @click="openGroups.result = !openGroups.result"
        >
          <span class="run-profile-rail__toggle-left">
            <ChevronRight :size="13" class="run-profile-rail__chevron" aria-hidden="true" />
            <span>{{ t('jobInstanceDetail.resultSummary') }}</span>
          </span>
          <span class="run-profile-rail__badge">
            {{ t('monitor.payloadItemCount', { count: resultFields.length }) }}
          </span>
        </button>
        <div v-show="openGroups.result" class="run-profile-kv-list">
          <div v-for="item in resultFields" :key="item.key" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ fieldLabel(item) }}</span>
            <span
              class="run-profile-kv__val"
              :class="[
                item.mono ? 'run-profile-kv__val--mono' : '',
                item.tone ? `is-${item.tone}` : '',
              ]"
            >
              {{ item.value }}
            </span>
          </div>
        </div>
      </section>

      <!-- 无关联作业实例提示（如跳过/未执行节点） -->
      <p v-if="!node.jobInstanceId" class="wf-node-rail__no-inst">
        {{ t('monitor.nodeExecutionNoInstance') }}
      </p>
    </div>

    <div v-else class="wf-node-rail__empty">
      {{ t('common.noData') }}
    </div>
  </aside>
</template>

<script setup lang="ts">
  import { computed, reactive, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ChevronRight, Copy } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import StatusTag from '@/components/common/StatusTag.vue'
  import { resolveWorkerTypeIcon } from '@/constants/semanticIcons'
  import { copyText } from '@/utils/clipboard'
  import { fmtDatetime, fmtDuration } from '@/utils/datetime'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { extractHumanReadableFields, type ReadableFieldItem } from '@/utils/humanReadablePayload'
  import type { ConsoleWorkflowNodeRunResponse } from '@/types/console-api'
  import type { WorkflowNodeExecutionDetailView } from './WorkflowRunNodeDetailExpand.vue'

  const props = defineProps<{
    node: ConsoleWorkflowNodeRunResponse | null
    nodeTitle: string
    detail?: WorkflowNodeExecutionDetailView
    canReplay?: boolean
    canSkip?: boolean
    actionDisabled?: boolean
    replayLoading?: boolean
  }>()

  const emit = defineEmits<{
    (e: 'retry', jobInstanceId: number): void
    (e: 'open-job', jobInstanceId: number, nodeCode?: string | null): void
    (e: 'replay', node: ConsoleWorkflowNodeRunResponse): void
    (e: 'skip', node: ConsoleWorkflowNodeRunResponse): void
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

  const startedAt = computed(() => inst.value?.startedAt || props.node?.startedAt || null)
  const finishedAt = computed(() => inst.value?.finishedAt || props.node?.finishedAt || null)

  const durationLabel = computed(() => {
    if (props.node?.durationMs != null) return fmtDuration(props.node.durationMs)
    if (startedAt.value && finishedAt.value) {
      const ms = new Date(finishedAt.value).getTime() - new Date(startedAt.value).getTime()
      if (Number.isFinite(ms) && ms >= 0) return fmtDuration(ms)
    }
    return '—'
  })

  const expectedDurationLabel = computed(() => {
    const sec = inst.value?.expectedDurationSeconds
    return sec && sec > 0 ? fmtDuration(sec * 1000) : ''
  })

  const totalPartitions = computed(() => inst.value?.totalPartitions ?? null)
  const completedPartitions = computed(() => inst.value?.completedPartitions ?? null)

  const partitionRatioLabel = computed(() => {
    if (totalPartitions.value != null && totalPartitions.value > 0) {
      return `${completedPartitions.value ?? 0} / ${totalPartitions.value}`
    }
    return '—'
  })

  const hasFailedPartitions = computed(() =>
    ['FAILED', 'PARTIAL_FAILED', 'ERROR'].includes(
      (inst.value?.instanceStatus ?? props.node?.nodeStatus ?? '').toUpperCase(),
    ),
  )

  /** 推荐分组默认态：核心 2 组展开（一屏装下）、低频参数组默认折叠、结果摘要失败时自动展开 */
  const openGroups = reactive({
    basic: true,
    timeLinks: true,
    params: false,
    result: false,
  })
  watch(
    [() => props.node?.nodeCode, hasFailedPartitions],
    ([, failed]) => {
      openGroups.result = failed
    },
    { immediate: true },
  )

  const allPartitionsSucceeded = computed(
    () =>
      !hasFailedPartitions.value &&
      totalPartitions.value != null &&
      totalPartitions.value > 0 &&
      completedPartitions.value === totalPartitions.value,
  )

  const partitionProgressPct = computed<number | null>(() => {
    if (totalPartitions.value == null || totalPartitions.value <= 0) return null
    const done = Math.min(completedPartitions.value ?? 0, totalPartitions.value)
    return Math.round((done / totalPartitions.value) * 100)
  })

  const partitionSubLabel = computed(() => {
    if (inst.value?.failureClass) return inst.value.failureClass
    if (inst.value?.dryRun) return 'dry-run'
    if (allPartitionsSucceeded.value) return t('monitor.profileAllPartitionsDone')
    if (partitionProgressPct.value != null) {
      return t('monitor.profileCompletionRate', { pct: partitionProgressPct.value })
    }
    return ''
  })

  const triggerLabel = computed(() => {
    const raw = inst.value?.rootTriggerType || inst.value?.triggerType
    return raw ? resolveEnumLabel('triggerType', raw) : '—'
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
  .wf-node-rail__heading {
    justify-content: space-between;
    gap: 8px;
  }

  .wf-node-rail__title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wf-node-rail__open-link {
    flex-shrink: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-primary-text);
    font-size: var(--font-size-xs);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
  }

  .wf-node-rail__open-link:hover {
    text-decoration: underline;
  }

  .wf-node-rail__open-link:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--color-primary) 55%, transparent);
    outline-offset: 2px;
    border-radius: var(--radius-xs);
  }

  .wf-node-rail__identity {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px;
    padding: 2px 0;
  }

  .wf-node-rail__identity-meta {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    min-width: 0;
  }

  .wf-node-rail__code {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--color-text-tertiary);
    overflow-wrap: anywhere;
  }

  .wf-node-rail__id {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--color-primary-text);
    padding: 0 5px;
    border-radius: var(--radius-xs);
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  }

  .wf-node-rail__actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .wf-node-rail__alert {
    padding: 6px 8px;
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-danger) 26%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-danger) 6%, var(--color-bg-card));
    color: var(--color-danger-text);
    font-family: var(--font-mono);
    font-size: 11.5px;
    overflow-wrap: anywhere;
  }

  .wf-node-rail__load-err {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: var(--font-size-xs);
    color: var(--color-danger-text);
  }

  .wf-node-rail__skeleton {
    padding: 4px 0;
  }

  .wf-node-rail__no-inst {
    margin: 4px 0 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .wf-node-rail__empty {
    flex: 1;
    display: grid;
    place-items: center;
    padding: 24px 12px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .run-profile-kv__val.is-success {
    color: var(--color-success-text);
  }

  .run-profile-kv__val.is-danger {
    color: var(--color-danger-text);
  }
</style>
