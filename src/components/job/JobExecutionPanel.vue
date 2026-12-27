<template>
  <component
    :is="compact ? 'section' : SectionCard"
    v-if="showPanel"
    :class="
      compact ? ['run-flow-card', { 'is-expanded': expanded && !effectiveCollapsed }] : undefined
    "
  >
    <div v-if="compact" class="run-flow-card__head">
      <div class="job-progress__header-left">
        <span class="run-flow-card__title">{{ t('monitor.jobFlowTitle') }}</span>
      </div>
      <div class="job-progress__header-right">
        <LiveStatusBadge
          v-if="!isTerminalProgress"
          :status="status"
          :last-refreshed-at="lastRefreshedAt"
        />
        <el-tooltip
          v-if="hasFlowGraph"
          :content="expanded ? t('monitor.restoreSplitView') : t('monitor.maximizeCanvas')"
          placement="left"
          :trigger-keys="[]"
        >
          <button
            type="button"
            class="run-flow-toggle"
            :aria-pressed="expanded"
            :aria-label="expanded ? t('monitor.restoreSplitView') : t('monitor.maximizeCanvas')"
            @click="onToggleExpand"
          >
            <Minimize2 v-if="expanded" :size="14" aria-hidden="true" />
            <Maximize2 v-else :size="14" aria-hidden="true" />
          </button>
        </el-tooltip>
      </div>
    </div>
    <template v-if="!compact" #header>
      <div class="job-progress__header-left">
        <span>{{ t('jobProgress.title') }}</span>
        <router-link
          v-if="progress?.pipelineInstanceId"
          class="cell-link job-progress__pipeline-link"
          :to="`/files/pipeline-obs?pipelineInstanceId=${progress.pipelineInstanceId}`"
        >
          {{ t('jobProgress.pipelineLink', { id: progress.pipelineInstanceId }) }}
        </router-link>
      </div>
      <LiveStatusBadge
        v-if="!isTerminalProgress"
        :status="status"
        :last-refreshed-at="lastRefreshedAt"
      />
    </template>
    <el-alert
      v-if="error"
      :title="t('workflowProgress.unavailable')"
      type="warning"
      :closable="false"
    />
    <DataState
      :loading="loading && !useFallbackStepGraph"
      :has-data="Boolean(progress) || useFallbackStepGraph"
      :empty-text="t('workflowProgress.empty')"
    >
      <template v-if="progress || useFallbackStepGraph">
        <!-- 仅运行中/未终态时展示实时进度条；终态已由 Hero 明确状态，不再画多余的 100% 进度条 -->
        <div v-if="progress && !isTerminalProgress" class="job-progress__grid">
          <div v-for="item in counts" :key="item.scope" class="job-progress__counts">
            <div class="job-progress__counts-head">
              <span class="job-progress__counts-label">{{ t(`jobProgress.${item.scope}`) }}</span>
              <span class="job-progress__counts-meta">
                {{
                  t('jobProgress.counts', {
                    closed: item.closed,
                    total: item.total ?? t('dailyProgress.unknown'),
                    success: item.succeeded,
                    created: item.created,
                  })
                }}
              </span>
            </div>
            <el-progress
              v-if="item.percentage != null"
              :percentage="item.percentage"
              :status="progressBarStatus"
              :stroke-width="6"
              :aria-label="t(`jobProgress.${item.scope}`)"
            />
            <div v-if="item.states.length" class="job-progress__states">
              <span v-for="state in item.states" :key="state.status" class="job-progress__state">{{
                t('jobProgress.stateCount', { status: stateText(state.status), count: state.count })
              }}</span>
            </div>
            <span v-else class="job-progress__hint">{{ t('jobProgress.notCreated') }}</span>
          </div>
        </div>
        <template v-if="hasFlowGraph && (!compact || !effectiveCollapsed)">
          <ExecutionAttentionLinks
            v-if="!compact"
            :items="attentionStages"
            :selected="activeSelectedStage"
            @select="onSelectStage"
          />
          <WorkflowExecutionFlowDag
            :nodes="activeFlowNodes"
            :edges="activeFlowEdges"
            :selected-node="activeSelectedStage"
            :status-text="compact ? compactStateText : stateText"
            :min-height="compact ? 138 : 150"
            :max-height="compact ? 148 : 185"
            :allow-direction-toggle="false"
            :allow-critical-path="false"
            :compact="compact"
            @select-node="onSelectStage"
          />
          <!-- 紧凑模式：点击节点就地查看耗时、起止窗口、输出摘要与错误，默认零占位 -->
          <div v-if="compact && selectedNodeDetail" class="job-node-inspector" role="region">
            <div class="job-node-inspector__main">
              <div class="job-node-inspector__head">
                <span class="job-node-inspector__title-wrap">
                  <component
                    :is="
                      resolveExecutionStepIcon(
                        selectedNodeDetail.type || 'STAGE',
                        selectedNodeDetail.code,
                      )
                    "
                    :size="13"
                    class="job-node-inspector__icon"
                    aria-hidden="true"
                  />
                  <span class="job-node-inspector__title">{{ selectedNodeDetail.title }}</span>
                </span>
                <span
                  v-if="selectedNodeDetail.title !== selectedNodeDetail.code"
                  class="job-node-inspector__code"
                >
                  {{ selectedNodeDetail.code }}
                </span>
                <span v-if="selectedNodeDetail.type" class="job-node-inspector__type">
                  {{ selectedNodeDetail.type }}
                </span>
                <StatusTag :value="selectedNodeDetail.status" category="partition" />
                <span v-if="selectedNodeDetail.duration" class="job-node-inspector__metric">
                  {{ t('jobInstanceList.colDuration') }}
                  <strong>{{ selectedNodeDetail.duration }}</strong>
                </span>
                <span v-if="selectedNodeDetail.timeRange" class="job-node-inspector__metric">
                  {{ selectedNodeDetail.timeRange }}
                </span>
                <span v-if="selectedNodeDetail.attempt != null" class="job-node-inspector__metric">
                  {{ t('jobProgress.attempt') }} <strong>#{{ selectedNodeDetail.attempt }}</strong>
                </span>
                <span
                  v-if="selectedNodeDetail.rowsProcessed != null"
                  class="job-node-inspector__metric"
                >
                  {{ t('jobProgress.processed') }}
                  <strong>{{ fmtNumber(selectedNodeDetail.rowsProcessed) }}</strong>
                </span>
                <span
                  v-if="selectedNodeDetail.retryCount != null && selectedNodeDetail.retryCount > 0"
                  class="job-node-inspector__metric"
                >
                  {{ t('monitor.stepColRetry') }}
                  <strong>{{ selectedNodeDetail.retryCount }}</strong>
                </span>
                <div v-if="selectedNodeDetail.bar" class="job-node-inspector__axis">
                  <div class="step-axis-track">
                    <span
                      class="step-axis-bar"
                      :class="`tone-${selectedNodeDetail.bar.tone}`"
                      :style="{
                        left: `${selectedNodeDetail.bar.left}%`,
                        width: `${Math.max(selectedNodeDetail.bar.width, 4)}%`,
                      }"
                    />
                  </div>
                </div>
                <span
                  v-if="selectedNodeDetail.status === 'NOT_EXECUTED'"
                  class="job-node-inspector__inline-hint"
                >
                  {{ t('monitor.stageNotTriggeredHint') }}
                </span>
                <router-link
                  v-if="pipelineDeepLink"
                  class="cell-link job-node-inspector__link"
                  :to="pipelineDeepLink.to"
                >
                  {{ pipelineDeepLink.label }} →
                </router-link>
              </div>
              <div v-if="selectedNodeDetail.facts.length > 0" class="job-node-inspector__facts">
                <span
                  v-for="fact in selectedNodeDetail.facts"
                  :key="fact.key"
                  class="job-node-inspector__fact"
                >
                  <span class="job-node-inspector__fact-label">{{ fact.label }}</span>
                  <strong class="job-node-inspector__fact-val">{{ fact.value }}</strong>
                </span>
              </div>
              <div
                v-else-if="
                  selectedNodeDetail.status !== 'NOT_EXECUTED' &&
                  !selectedNodeDetail.errorText &&
                  !selectedNodeDetail.duration &&
                  !pipelineStepsLoading
                "
                class="job-node-inspector__hint"
              >
                {{ t('monitor.stageNoSummary') }}
              </div>
              <div v-if="selectedNodeDetail.errorText" class="job-node-inspector__error">
                {{ selectedNodeDetail.errorText }}
              </div>
            </div>
            <button
              type="button"
              class="job-node-inspector__close"
              :aria-label="t('common.close')"
              @click="onSelectStage(null)"
            >
              <X :size="14" aria-hidden="true" />
            </button>
          </div>
          <div v-if="!compact && activeSelectedStage" class="job-progress__selection">
            <span>{{ t('workflowProgress.selectedNode', { node: activeSelectedStage }) }}</span>
            <el-button text size="small" @click="onSelectStage(null)">{{
              t('workflowProgress.clearSelection')
            }}</el-button>
          </div>
        </template>
        <el-table
          v-if="!compact && showStageTable"
          :data="visibleStages"
          size="small"
          border
          stripe
          class="console-table detail-table"
        >
          <el-table-column prop="stageCode" :label="t('jobProgress.stage')" width="176">
            <template #default="{ row }"
              ><CopyableText v-if="row.stageCode" :text="row.stageCode" /><span v-else
                >—</span
              ></template
            >
          </el-table-column>
          <el-table-column :label="t('workflowProgress.statusLabel')" width="120"
            ><template #default="{ row }">{{
              stateText(row.stageStatus)
            }}</template></el-table-column
          >
          <el-table-column
            prop="runSeq"
            :label="t('jobProgress.attempt')"
            width="80"
            align="right"
          />
          <el-table-column :label="t('jobProgress.processed')" width="140" align="right"
            ><template #default="{ row }">
              {{ row.rowsProcessed != null ? fmtNumber(row.rowsProcessed) : '—' }}
              <StageProgressDetails
                :sample="row as JobExecutionProgress['stages'][number]"
                :running="row.stageStatus === 'RUNNING'"
                :now="progressNow"
              /> </template
          ></el-table-column>
          <el-table-column prop="errorCode" :label="t('workflowProgress.blocker')" min-width="160">
            <template #default="{ row }"
              ><span class="wrap-cell">{{ row.errorCode || '—' }}</span></template
            >
          </el-table-column>
        </el-table>
      </template>
    </DataState>
  </component>
</template>
<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Maximize2, Minimize2, X } from '@lucide/vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useJobExecutionProgress } from '@/composables/useJobExecutionProgress'
  import { jobExecutionCounts } from '@/utils/jobExecutionProgress'
  import { fmtDatetime, fmtDuration } from '@/utils/datetime'
  import { buildStepTimeline, type StepTimelineBar } from '@/utils/stepTimeline'
  import { extractHumanReadableFields } from '@/utils/humanReadablePayload'
  import { resolveExecutionStepIcon } from '@/constants/semanticIcons'
  import { queryFilePipelineStepPage } from '@/api/filePipelineQuery'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import SectionCard from '@/components/common/SectionCard.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DataState from '@/components/common/DataState.vue'
  import StageProgressDetails from '@/components/common/StageProgressDetails.vue'
  import { useProgressClock } from '@/composables/useProgressClock'
  import { fmtNumber } from '@/utils/number'
  import LiveStatusBadge from '@/components/common/LiveStatusBadge.vue'
  import WorkflowExecutionFlowDag from '@/components/workflow/WorkflowExecutionFlowDag.vue'
  import type {
    ExecutionProgressEdge,
    ExecutionProgressNode,
  } from '@/components/workflow/executionFlowLayout'
  import ExecutionAttentionLinks from '@/components/workflow/ExecutionAttentionLinks.vue'
  import type { JobExecutionProgress } from '@/api/jobProgress'
  import type {
    ConsoleFilePipelineStepResponse,
    ConsoleJobStepInstanceResponse,
  } from '@/types/console-api'
  import type { DeepReadonly } from 'vue'
  const props = withDefaults(
    defineProps<{
      jobId: number
      compact?: boolean
      selectedStage?: string | null
      /** 受控折叠态（与下方明细栏互斥展开时使用） */
      collapsed?: boolean
      /** 下方明细收起时自动撑满剩余高度 */
      expanded?: boolean
      /** 无文件流水线阶段图时，紧凑模式可用作业步骤实例生成统一的执行流图（如原子/失败作业） */
      fallbackSteps?: readonly ConsoleJobStepInstanceResponse[]
    }>(),
    {
      compact: false,
      selectedStage: undefined,
      collapsed: undefined,
      expanded: false,
      fallbackSteps: () => [],
    },
  )
  const emit = defineEmits<{
    snapshot: [data: DeepReadonly<JobExecutionProgress>]
    'update:selectedStage': [stage: string | null]
    'update:collapsed': [collapsed: boolean]
    'update:hasFlowGraph': [available: boolean]
    toggleExpand: []
  }>()
  const tenant = useTenantStore()
  const { t, te } = useI18n()
  const { resolveEnumLabel } = useEnumLabel()
  const localSelectedStage = ref<string | null>(null)
  const canvasCollapsed = ref(false)
  const effectiveCollapsed = computed(() =>
    props.collapsed !== undefined ? props.collapsed : canvasCollapsed.value,
  )
  function onToggleExpand() {
    if (props.collapsed !== undefined) {
      emit('toggleExpand')
      return
    }
    const next = !effectiveCollapsed.value
    canvasCollapsed.value = next
    emit('update:collapsed', next)
  }
  const pipelineStepRows = ref<ConsoleFilePipelineStepResponse[]>([])
  const pipelineStepsLoading = ref(false)
  let loadedPipelineKey = ''
  const activeSelectedStage = computed(() =>
    props.selectedStage !== undefined ? props.selectedStage : localSelectedStage.value,
  )
  function onSelectStage(stage: string | null) {
    const next = stage && activeSelectedStage.value === stage ? null : stage
    localSelectedStage.value = next
    emit('update:selectedStage', next)
    if (next && props.compact && progress.value?.pipelineInstanceId) {
      void ensurePipelineSteps(progress.value.pipelineInstanceId)
    }
  }

  async function ensurePipelineSteps(pipelineInstanceId: number) {
    const key = `${tenant.tenantId}:${pipelineInstanceId}`
    if (!tenant.tenantId || loadedPipelineKey === key || pipelineStepsLoading.value) return
    pipelineStepsLoading.value = true
    try {
      const page = await queryFilePipelineStepPage({
        tenantId: tenant.tenantId,
        pipelineInstanceId,
        pageNo: 1,
        pageSize: 50,
      })
      if (`${tenant.tenantId}:${progress.value?.pipelineInstanceId ?? ''}` !== key) return
      pipelineStepRows.value = page.items ?? []
      loadedPipelineKey = key
    } catch {
      /* 静默降级，仍保留基础阶段摘要 */
    } finally {
      pipelineStepsLoading.value = false
    }
  }
  const { progress, status, error, loading, lastRefreshedAt } = useJobExecutionProgress(
    () => tenant.tenantId,
    () => props.jobId,
  )
  const progressNow = useProgressClock(
    () => progress.value?.stages.some((stage) => stage.stageStatus === 'RUNNING') ?? false,
    () => progress.value?.generatedAt,
  )
  watch(progress, (data) => {
    if (data) emit('snapshot', data)
    if (
      activeSelectedStage.value &&
      !useFallbackStepGraph.value &&
      (!data?.stageGraphAvailable ||
        !data.stages.some((stage) => stage.stageCode === activeSelectedStage.value))
    )
      onSelectStage(null)
  })
  watch([() => tenant.tenantId, () => props.jobId], () => {
    localSelectedStage.value = null
    pipelineStepRows.value = []
    loadedPipelineKey = ''
  })

  const UNEXECUTED_STAGE_STATUSES = new Set(['NOT_EXECUTED', 'PENDING'])

  function stageDisplayName(stageCode: string): string {
    const key = `filePipelineObservability.stage${stageCode}`
    return te(key) ? t(key) : stageCode
  }

  /** 完整保留系统流水线定义的所有阶段（与后端 Pipeline 契约完全一致），未触发阶段以虚线边与“未触发”胶囊区分 */
  const stageFlowNodes = computed<ExecutionProgressNode[]>(() =>
    (progress.value?.stages ?? []).map((s) => ({
      nodeCode: s.stageCode,
      nodeName: props.compact ? stageDisplayName(s.stageCode) : s.stageCode,
      nodeType: 'STAGE',
      nodeStatus: s.stageStatus,
      jobInstanceStatus: null,
      activeSteps: [],
    })),
  )
  const stageFlowEdges = computed<ExecutionProgressEdge[]>(() => {
    const stages = progress.value?.stages ?? []
    return stages.slice(1).map((s, i) => {
      const prevStatus = (stages[i].stageStatus ?? '').toUpperCase()
      const currStatus = (s.stageStatus ?? '').toUpperCase()
      const edgeType =
        UNEXECUTED_STAGE_STATUSES.has(prevStatus) || UNEXECUTED_STAGE_STATUSES.has(currStatus)
          ? 'CONDITION'
          : ['FAILED', 'PARTIAL_FAILED', 'ERROR'].includes(prevStatus)
            ? 'FAILURE'
            : ['SUCCESS', 'SUCCEEDED', 'COMPLETED'].includes(prevStatus)
              ? 'SUCCESS'
              : 'ALWAYS'
      return {
        fromNodeCode: stages[i].stageCode,
        toNodeCode: s.stageCode,
        edgeType,
      }
    })
  })
  const attentionStages = computed(() =>
    (progress.value?.stages ?? []).map((stage) => ({
      code: stage.stageCode,
      name: stage.stageCode,
      state: stage.stageStatus,
      stateLabel: stateText(stage.stageStatus),
    })),
  )
  const visibleStages = computed(() =>
    (progress.value?.stages ?? []).filter(
      (stage) => !activeSelectedStage.value || stage.stageCode === activeSelectedStage.value,
    ),
  )
  /** 已有可视化阶段 DAG 且全部成功、未点选节点时不再重复渲染下方阶段明细表，避免一屏重复展示 */
  const showStageTable = computed(() => {
    const stages = progress.value?.stages ?? []
    if (!stages.length) return false
    if (!progress.value?.stageGraphAvailable) return true
    if (activeSelectedStage.value) return true
    return stages.some((s) => {
      const st = (s.stageStatus ?? '').toUpperCase()
      return st !== 'SUCCESS' && st !== 'COMPLETED' && st !== 'SUCCEEDED' && st !== 'SKIPPED'
    })
  })
  const TERMINAL_PROGRESS_STATUSES = new Set([
    'SUCCESS',
    'COMPLETED',
    'SUCCEEDED',
    'FAILED',
    'PARTIAL_FAILED',
    'ERROR',
    'CANCELLED',
    'CANCELED',
    'TERMINATED',
  ])
  const isTerminalProgress = computed(() =>
    TERMINAL_PROGRESS_STATUSES.has((progress.value?.instanceStatus ?? '').toUpperCase()),
  )
  const hasStageGraph = computed(() =>
    Boolean(progress.value?.stageGraphAvailable && (progress.value?.stages?.length ?? 0) > 0),
  )

  /** 仅当流水线存在独有的文件域台账（分发投递记录 / 导入行级错行记录）时直达对应 Tab，避免跳回重复的运行列表 */
  const pipelineDeepLink = computed<{ to: string; label: string } | null>(() => {
    const pid = progress.value?.pipelineInstanceId
    if (!pid) return null
    const code = (progress.value?.systemPipelineCode ?? '').toUpperCase()
    if (code === 'DISPATCH') {
      return {
        to: `/files/pipeline-obs?tab=dispatches&pipelineInstanceId=${pid}`,
        label: t('monitor.stageOpenDispatches'),
      }
    }
    if (code === 'IMPORT') {
      return {
        to: `/files/pipeline-obs?tab=errors&pipelineInstanceId=${pid}`,
        label: t('monitor.stageOpenErrors'),
      }
    }
    return null
  })

  const useFallbackStepGraph = computed(
    () => props.compact && !hasStageGraph.value && props.fallbackSteps.length > 1,
  )

  const hasFlowGraph = computed(() => hasStageGraph.value || useFallbackStepGraph.value)

  watch(
    hasFlowGraph,
    (available) => {
      emit('update:hasFlowGraph', available)
    },
    { immediate: true },
  )

  const fallbackFlowNodes = computed<ExecutionProgressNode[]>(() => {
    if (!useFallbackStepGraph.value) return []
    const steps = [...props.fallbackSteps].sort((a, b) => a.id - b.id)
    return steps.map((s) => ({
      nodeCode: s.stepCode,
      nodeName: s.stepCode,
      nodeType: s.stepType || 'STEP',
      nodeStatus: s.stepStatus,
      jobInstanceStatus: s.stepStatus,
      activeSteps: [],
    }))
  })

  const fallbackFlowEdges = computed<ExecutionProgressEdge[]>(() => {
    const nodes = fallbackFlowNodes.value
    if (nodes.length < 2) return []
    return nodes.slice(1).map((node, i) => {
      const prev = nodes[i]
      const prevUpper = (prev.nodeStatus ?? '').toUpperCase()
      const isFailEdge = ['FAILED', 'PARTIAL_FAILED', 'ERROR'].includes(prevUpper)
      const isOkEdge = ['SUCCESS', 'SUCCEEDED', 'COMPLETED'].includes(prevUpper)
      return {
        fromNodeCode: prev.nodeCode,
        toNodeCode: node.nodeCode,
        edgeType: isFailEdge ? 'FAILURE' : isOkEdge ? 'SUCCESS' : 'ALWAYS',
      }
    })
  })

  const activeFlowNodes = computed(() =>
    hasStageGraph.value ? stageFlowNodes.value : fallbackFlowNodes.value,
  )

  const activeFlowEdges = computed(() =>
    hasStageGraph.value ? stageFlowEdges.value : fallbackFlowEdges.value,
  )

  interface SelectedNodeDetail {
    title: string
    code: string
    type?: string
    status: string
    duration?: string
    timeRange?: string
    attempt?: number | null
    rowsProcessed?: number | null
    retryCount?: number | null
    bar?: StepTimelineBar
    facts: Array<{ key: string; label: string; value: string }>
    errorText?: string
  }

  function formatShortTimeWindow(start?: string | null, end?: string | null): string | undefined {
    if (!start && !end) return undefined
    const s = start ? fmtDatetime(start) : '—'
    const e = end ? fmtDatetime(end) : '—'
    if (s === e) return s
    const sParts = s.split(' ')
    const eParts = e.split(' ')
    if (sParts.length === 2 && eParts.length === 2 && sParts[0] === eParts[0]) {
      return `${s} ~ ${eParts[1]}`
    }
    return `${s} ~ ${e}`
  }

  function extractStageFacts(step: ConsoleFilePipelineStepResponse): SelectedNodeDetail['facts'] {
    const opts = {
      yesLabel: t('common.yes'),
      noLabel: t('common.no'),
      countLabel: (count: number) => t('monitor.payloadItemCount', { count }),
      resolveEnum: resolveEnumLabel,
    }
    const outFields = extractHumanReadableFields(step.outputSummary, opts)
    const source =
      outFields.length > 0 ? outFields : extractHumanReadableFields(step.inputSummary, opts)
    return source
      .filter((item) => !item.multiline && !item.copyValue)
      .slice(0, 6)
      .map((item) => ({
        key: item.key,
        label: item.labelKey && te(item.labelKey) ? t(item.labelKey) : item.rawKey,
        value: item.value,
      }))
  }

  const selectedNodeDetail = computed<SelectedNodeDetail | null>(() => {
    const code = activeSelectedStage.value
    if (!code) return null
    if (hasStageGraph.value) {
      const stage = (progress.value?.stages ?? []).find((s) => s.stageCode === code)
      if (!stage) return null
      const matchedSteps = pipelineStepRows.value
        .filter((r) => (r.stageCode ?? '').toUpperCase() === code.toUpperCase())
        .sort((a, b) => (b.runSeq ?? 0) - (a.runSeq ?? 0) || b.id - a.id)
      const stepRec = matchedSteps[0]
      const ts = stage.lastAdvanceAt || stage.checkpointUpdatedAt || stage.lastHeartbeatAt
      const duration =
        stepRec && typeof stepRec.durationMs === 'number' && stepRec.durationMs >= 0
          ? fmtDuration(stepRec.durationMs)
          : undefined
      const timeRange = stepRec
        ? formatShortTimeWindow(stepRec.startedAt, stepRec.finishedAt)
        : ts
          ? `${t('monitor.stageColLastAdvance')} ${fmtDatetime(ts)}`
          : undefined
      const errCode = stepRec?.errorCode || stage.errorCode
      const errMsg =
        errCode === 'EXTERNAL_OUTCOME_UNKNOWN'
          ? t('filePipelineObservability.externalOutcomeUnknown')
          : stepRec?.errorMessage || ''
      const errorText = [errCode ? `[${errCode}]` : '', errMsg].filter(Boolean).join(' ')
      return {
        title: stageDisplayName(stage.stageCode),
        code: stage.stageCode,
        status: stage.stageStatus,
        duration,
        timeRange,
        attempt: stepRec?.runSeq ?? stage.runSeq,
        rowsProcessed: stage.rowsProcessed,
        retryCount: stepRec?.retryCount,
        facts: stepRec ? extractStageFacts(stepRec) : [],
        errorText: errorText || undefined,
      }
    }
    const step = props.fallbackSteps.find((s) => s.stepCode === code)
    if (!step) return null
    const startMs = Date.parse(step.startedAt)
    const endMs = Date.parse(step.finishedAt)
    const duration =
      Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
        ? fmtDuration(endMs - startMs)
        : undefined
    const timeRange = formatShortTimeWindow(step.startedAt, step.finishedAt)
    const timeline = buildStepTimeline([...props.fallbackSteps], Date.now())
    const bar = timeline.bars.find((b) => b.id === step.id)
    const errorBody =
      step.errorCode === 'EXTERNAL_OUTCOME_UNKNOWN'
        ? t('filePipelineObservability.externalOutcomeUnknown')
        : step.errorMessage
    const errorText = [step.errorCode ? `[${step.errorCode}]` : '', errorBody]
      .filter(Boolean)
      .join(' ')
    return {
      title: step.stepCode,
      code: step.stepCode,
      type: step.stepType || undefined,
      status: step.stepStatus,
      duration,
      timeRange,
      retryCount: step.retryCount,
      bar,
      facts: [],
      errorText: errorText || undefined,
    }
  })

  /** 已终态且无文件流水线阶段图时，非紧凑模式隐藏进度卡；紧凑模式若有步骤数据仍展示执行流图 */
  const showPanel = computed(() => {
    if (useFallbackStepGraph.value) return true
    if (!progress.value) return loading.value || Boolean(error.value)
    if (!isTerminalProgress.value) return true
    return Boolean(progress.value.stageGraphAvailable || progress.value.stages.length > 0)
  })
  const counts = computed(() => (progress.value ? jobExecutionCounts(progress.value) : []))
  const progressBarStatus = computed<'' | 'success' | 'warning' | 'exception'>(() => {
    const s = (progress.value?.instanceStatus ?? '').toUpperCase()
    if (['FAILED', 'PARTIAL_FAILED', 'ERROR', 'CANCELLED', 'TERMINATED'].includes(s)) {
      return 'exception'
    }
    if (['SUCCESS', 'COMPLETED', 'SUCCEEDED'].includes(s)) return 'success'
    if (['WAITING', 'PAUSED'].includes(s)) return 'warning'
    return ''
  })
  function stateText(state: string) {
    return te(`workflowProgress.states.${state}`) ? t(`workflowProgress.states.${state}`) : state
  }
  function compactStateText(state: string) {
    if (state === 'NOT_EXECUTED' && te('monitor.stageNotTriggered')) {
      return t('monitor.stageNotTriggered')
    }
    return stateText(state)
  }
</script>
<style scoped>
  .job-progress__header-left {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .job-progress__header-right {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }
  .job-progress__pipeline-link {
    font-size: 12.5px;
    font-weight: 500;
  }
  .job-progress__pipeline-meta {
    display: inline-flex;
    align-items: center;
    padding: 1px 8px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
  .job-progress__grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 20px;
  }
  @media (max-width: 760px) {
    .job-progress__grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .job-progress__counts {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  .job-progress__counts-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .job-progress__counts-label {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }
  .job-progress__counts-meta {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }
  .job-progress__states {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    font-size: 12px;
    color: var(--color-text-secondary);
  }
  .job-progress__state {
    font-variant-numeric: tabular-nums;
  }
  .job-progress__hint {
    margin: 6px 0 0;
    color: var(--color-text-tertiary);
    font-size: 12px;
  }
  .job-progress__selection {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    font-size: 12.5px;
  }
  .job-node-inspector {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-top: 6px;
    padding: 8px 12px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }
  .job-node-inspector__main {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
    flex: 1 1 auto;
  }
  .job-node-inspector__head {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 12px;
    min-width: 0;
  }
  .job-node-inspector__title-wrap {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .job-node-inspector__icon {
    color: var(--color-primary-text);
    flex-shrink: 0;
  }
  .job-node-inspector__title {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-primary);
  }
  .job-node-inspector__code {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--color-text-tertiary);
  }
  .job-node-inspector__link {
    margin-left: auto;
    font-size: var(--font-size-xs);
    font-weight: 500;
    white-space: nowrap;
  }
  .job-node-inspector__facts {
    display: flex;
    flex-wrap: wrap;
    gap: 5px 14px;
    padding-top: 4px;
    border-top: 1px dashed var(--color-border-lighter);
    font-size: var(--font-size-xs);
  }
  .job-node-inspector__fact {
    display: inline-flex;
    align-items: baseline;
    gap: 5px;
    min-width: 0;
  }
  .job-node-inspector__fact-label {
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }
  .job-node-inspector__fact-val {
    font-family: var(--font-mono);
    font-weight: 500;
    color: var(--color-text-primary);
    overflow-wrap: anywhere;
  }
  .job-node-inspector__inline-hint {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }
  .job-node-inspector__hint {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }
  .job-node-inspector__type {
    padding: 0 5px;
    border-radius: var(--radius-xs);
    background: var(--surface-recessed);
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    line-height: 1.5;
  }
  .job-node-inspector__metric {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .job-node-inspector__metric strong {
    font-family: var(--font-mono);
    font-weight: 600;
    color: var(--color-text-primary);
  }
  .job-node-inspector__axis {
    width: 110px;
    flex-shrink: 0;
  }
  .job-node-inspector__error {
    font-size: var(--font-size-xs);
    color: var(--color-danger-text);
    overflow-wrap: anywhere;
  }
  .job-node-inspector__close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-xs);
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    flex-shrink: 0;
  }
  .job-node-inspector__close:hover {
    background: var(--surface-recessed);
    color: var(--color-text-primary);
  }
  .job-node-inspector__close:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--color-primary) 55%, transparent);
    outline-offset: 1px;
  }
</style>
