<template>
  <aside class="run-profile-rail" :aria-label="t('monitor.profileSectionBasic')">
    <div class="run-profile-rail__scroll">
      <!-- 核心运行概览指标（双卡等高平衡 + 轻底层次） -->
      <section class="run-profile-rail__section">
        <h2 class="run-profile-rail__heading">{{ t('monitor.profileSectionStatusSla') }}</h2>
        <div class="run-profile-kpis">
          <div class="run-profile-kpi">
            <span class="run-profile-kpi__label">{{ t('monitor.profileTotalDuration') }}</span>
            <span class="run-profile-kpi__value">{{ durationLabel || '—' }}</span>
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
      </section>

      <!-- 基础属性（默认展开，可按组折叠） -->
      <section class="run-profile-rail__section">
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
          <div class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailMetricInstanceNo') }}</span>
            <div v-if="row.instanceNo" class="run-profile-kv__id-wrap">
              <span
                class="run-profile-kv__val run-profile-kv__val--mono run-profile-kv__id-text"
                :title="row.instanceNo"
              >
                {{ row.instanceNo }}
              </span>
              <button
                type="button"
                class="run-profile-kv__copy"
                :title="t('common.copy')"
                :aria-label="t('common.copy')"
                @click="emit('copy', row.instanceNo)"
              >
                <Copy :size="12" aria-hidden="true" />
              </button>
            </div>
            <span v-else class="run-profile-kv__val">—</span>
          </div>

          <div class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailMetricBizDate') }}</span>
            <router-link
              v-if="row.bizDate && canOpenBatchDays"
              class="cell-link run-profile-kv__val run-profile-kv__val--mono"
              :to="{ path: `/scheduler/batch-days/${row.bizDate}`, query: { fromPath } }"
            >
              {{ row.bizDate }}
            </router-link>
            <span v-else class="run-profile-kv__val run-profile-kv__val--mono">
              {{ row.bizDate || '—' }}
            </span>
          </div>

          <div v-if="row.batchNo" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.profileBatchNo') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">{{ row.batchNo }}</span>
          </div>

          <div class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.profileTriggerSource') }}</span>
            <span class="run-profile-kv__val">{{ triggerLabel }}</span>
          </div>

          <div v-if="row.operatorId" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.profileOperator') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">{{ row.operatorId }}</span>
          </div>

          <div class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailMetricQueue') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">
              {{ row.queueCode || '—' }}
            </span>
          </div>

          <div v-if="row.workerGroup" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.profileWorkerGroup') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono run-profile-kv__icon-val">
              <component
                :is="resolveWorkerTypeIcon(row.workerGroup)"
                :size="12"
                class="run-profile-kv__icon"
                aria-hidden="true"
              />
              <span>{{ row.workerGroup }}</span>
            </span>
          </div>

          <div v-if="row.priority != null" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.profilePriority') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">{{ row.priority }}</span>
          </div>
        </div>
      </section>

      <!-- 时间与关联链路（默认展开，可按组折叠） -->
      <section class="run-profile-rail__section">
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
              {{ fmtDatetime(row.startedAt) }}
            </span>
          </div>
          <div class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailFinished') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">
              {{ fmtDatetime(row.finishedAt) }}
            </span>
          </div>
          <div v-if="row.deadlineAt" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailDeadline') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">
              {{ fmtDatetime(row.deadlineAt) }}
            </span>
          </div>
          <div v-if="row.slaAlertedAt" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailSlaAlerted') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">
              {{ fmtDatetime(row.slaAlertedAt) }}
            </span>
          </div>
          <div v-if="parentWorkflowRunId && !hideParentWorkflow" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.profileWorkflowRun') }}</span>
            <router-link
              class="cell-link run-profile-kv__val run-profile-kv__val--mono"
              :to="parentWorkflowLink"
            >
              #{{ parentWorkflowRunId }} →
            </router-link>
          </div>
          <div v-if="parentNodeCode" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.profileWorkflowNode') }}</span>
            <span class="run-profile-kv__val run-profile-kv__val--mono">{{ parentNodeCode }}</span>
          </div>
          <div v-if="row.parentInstanceId" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailParentInstance') }}</span>
            <router-link
              class="cell-link run-profile-kv__val run-profile-kv__val--mono"
              :to="`/monitor/job-instances/${row.parentInstanceId}`"
            >
              #{{ row.parentInstanceId }} →
            </router-link>
          </div>
          <div v-if="row.relatedFileId" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailRelatedFile') }}</span>
            <router-link
              class="cell-link run-profile-kv__val run-profile-kv__val--mono"
              :to="`/files/list?fileId=${row.relatedFileId}`"
            >
              #{{ row.relatedFileId }} →
            </router-link>
          </div>
          <div v-if="lineageLink" class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailLineage') }}</span>
            <router-link class="cell-link run-profile-kv__val" :to="lineageLink">
              {{ t('common.detail') }} →
            </router-link>
          </div>
          <div class="run-profile-kv">
            <span class="run-profile-kv__label">{{ t('monitor.detailMetricTrace') }}</span>
            <div v-if="row.traceId" class="run-profile-kv__id-wrap">
              <router-link
                class="cell-link run-profile-kv__val run-profile-kv__val--mono run-profile-kv__id-text"
                :to="`/observability/trace?traceId=${row.traceId}`"
                :title="row.traceId"
              >
                {{ row.traceId }}
              </router-link>
              <button
                type="button"
                class="run-profile-kv__copy"
                :title="t('common.copy')"
                :aria-label="t('common.copy')"
                @click="emit('copy', row.traceId)"
              >
                <Copy :size="12" aria-hidden="true" />
              </button>
            </div>
            <span v-else class="run-profile-kv__val">—</span>
          </div>
        </div>
      </section>
    </div>
  </aside>
</template>

<script setup lang="ts">
  import { computed, reactive } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ChevronRight, Copy } from '@lucide/vue'
  import { resolveWorkerTypeIcon } from '@/constants/semanticIcons'
  import { fmtDatetime, fmtDuration } from '@/utils/datetime'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import type { ConsoleJobInstanceResponse } from '@/types/console-api'
  import { buildParentWorkflowRunLocation } from '../jobInstanceProvenance'

  const props = defineProps<{
    row: ConsoleJobInstanceResponse
    durationLabel: string
    parentWorkflowRunId: number | null
    parentNodeCode?: string | null
    hideParentWorkflow?: boolean
    lineageLink?: string | null
    canOpenBatchDays: boolean
    fromPath: string
    fallbackTriggerType?: string | null
  }>()

  const parentWorkflowLink = computed(() =>
    props.parentWorkflowRunId
      ? buildParentWorkflowRunLocation(props.parentWorkflowRunId, props.parentNodeCode)
      : '/monitor/workflow-runs',
  )

  const emit = defineEmits<{
    copy: [text: string]
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel()

  const openGroups = reactive({
    basic: true,
    timeLinks: true,
  })

  const expectedDurationLabel = computed(() => {
    const sec = props.row.expectedDurationSeconds
    return sec && sec > 0 ? fmtDuration(sec * 1000) : ''
  })

  const totalPartitions = computed(() => props.row.totalPartitions ?? null)
  const completedPartitions = computed(() => props.row.completedPartitions ?? null)

  const partitionRatioLabel = computed(() => {
    if (totalPartitions.value != null && totalPartitions.value > 0) {
      return `${completedPartitions.value ?? 0} / ${totalPartitions.value}`
    }
    return '—'
  })

  const hasFailedPartitions = computed(() =>
    ['FAILED', 'PARTIAL_FAILED', 'ERROR'].includes((props.row.instanceStatus ?? '').toUpperCase()),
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
    if (props.row.failureClass) return props.row.failureClass
    if (props.row.dryRun) return 'dry-run'
    if (allPartitionsSucceeded.value) return t('monitor.profileAllPartitionsDone')
    if (partitionProgressPct.value != null) {
      return t('monitor.profileCompletionRate', { pct: partitionProgressPct.value })
    }
    return ''
  })

  const triggerLabel = computed(() => {
    const raw = props.row.rootTriggerType || props.row.triggerType || props.fallbackTriggerType
    if (!raw) return '—'
    return resolveEnumLabel('triggerType', raw)
  })
</script>
