<template>
  <PageContainer>
    <!-- 顶部统一监控英雄头：语义状态信标 + 精简动作区（低频项收进“更多”）+ 紧凑主单元数据条 -->
    <section class="monitor-hero" :class="`is-${workflowHeroTone}`" aria-live="polite">
      <div class="monitor-hero__top">
        <div class="monitor-hero__identity">
          <span class="monitor-hero__beacon" aria-hidden="true">
            <span class="monitor-hero__lamp" />
          </span>
          <div class="monitor-hero__copy">
            <div class="monitor-hero__title-row">
              <h1 class="monitor-hero__title">{{ t('monitor.runDetailTitle') }}</h1>
              <span class="monitor-hero__id-chip">#{{ run?.id ?? runId }}</span>
              <StatusTag v-if="run" :value="run.runStatus" category="workflow" />
            </div>
            <p class="monitor-hero__subtitle">{{ headerDesc }}</p>
          </div>
        </div>

        <div class="monitor-hero__actions">
          <el-button
            size="small"
            :icon="Refresh"
            :loading="loading || refresh.loading.value"
            @click="refresh.run(load)"
          >
            {{ t('monitor.runDetailRefresh') }}
          </el-button>
          <el-button
            v-if="lifecycleAction"
            size="small"
            :disabled="writesFrozen"
            :loading="actionLoading"
            @click="changeLifecycle"
          >
            {{ t(`runControl.${lifecycleAction}`) }}
          </el-button>
          <el-button
            v-if="canWriteSystem && canReplayWholeWorkflowRun(run?.runStatus)"
            size="small"
            type="danger"
            plain
            :icon="RotateCcw"
            :disabled="writesFrozen"
            :loading="wholeReplayLoading"
            @click="confirmReplayWholeWorkflow"
          >
            {{ t('monitor.replayWholeWorkflowButton') }}
          </el-button>
          <el-button
            v-if="canCancelWorkflowExecution(run?.runStatus, canWriteSystem)"
            size="small"
            type="warning"
            :icon="Ban"
            :disabled="writesFrozen"
            :loading="actionLoading"
            @click="confirmCancel"
          >
            {{ t('monitor.runDetailCancel') }}
          </el-button>
          <el-button
            v-if="canTerminateWorkflowExecution(run?.runStatus, canWriteSystem)"
            size="small"
            type="danger"
            :icon="Ban"
            :disabled="writesFrozen"
            :loading="actionLoading"
            @click="confirmTerminate"
          >
            {{ t('monitor.runDetailTerminate') }}
          </el-button>
          <AiTroubleshootButton
            v-if="run"
            size="small"
            object-type="WORKFLOW_RUN"
            :object-id="run.id"
            page-type="workflow-run"
            :label="t('aiDiag.evWorkflowRun', { id: run.id })"
            :prompt="t('aiChat.starterWfWhyPromptWithId', { id: run.id })"
          />
          <el-dropdown trigger="click" @command="onMoreCommand">
            <el-button size="small">
              {{ t('common.more') }}
              <el-icon class="el-icon--right"><ChevronDown /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-if="run?.workflowDefinitionId" command="openDag">
                  {{ t('monitor.runDetailOpenFullDag') }}
                </el-dropdown-item>
                <el-dropdown-item v-if="run" command="copySummary">
                  {{ t('monitor.copyTroubleshootSummary') }}
                </el-dropdown-item>
                <el-dropdown-item divided command="print">{{ t('print.label') }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </div>

      <div v-if="run" class="monitor-meta-strip">
        <div class="monitor-meta-item">
          <span class="monitor-meta-item__label">{{ t('monitor.runDetailDefId') }}</span>
          <button
            v-if="run.workflowDefinitionId"
            type="button"
            class="monitor-meta-item__btn"
            @click="openDag"
          >
            #{{ run.workflowDefinitionId }}
          </button>
          <span v-else class="monitor-meta-item__value">—</span>
        </div>
        <div class="monitor-meta-item">
          <span class="monitor-meta-item__label">{{ t('monitor.runDetailCurrentNode') }}</span>
          <span
            data-testid="workflow-progress-focus"
            class="monitor-meta-item__value monitor-meta-item__value--mono"
          >
            {{ currentExecutionNodes.join(', ') || '—' }}
          </span>
        </div>
        <div class="monitor-meta-item">
          <span class="monitor-meta-item__label">{{ t('monitor.runDetailBizDate') }}</span>
          <span class="monitor-meta-item__value monitor-meta-item__value--mono">{{
            run.bizDate || '—'
          }}</span>
        </div>
        <div class="monitor-meta-item">
          <span class="monitor-meta-item__label">{{ t('monitor.runDetailTrace') }}</span>
          <router-link
            v-if="run.traceId"
            class="cell-link monitor-meta-item__value--mono"
            :to="`/observability/trace?traceId=${run.traceId}`"
          >
            {{ run.traceId }}
          </router-link>
          <span v-else class="monitor-meta-item__value">—</span>
        </div>
        <div class="monitor-meta-item">
          <span class="monitor-meta-item__label">{{ t('monitor.runDetailStarted') }}</span>
          <span class="monitor-meta-item__value monitor-meta-item__value--mono">
            <DatetimeText :value="run.startedAt" />
          </span>
        </div>
        <div class="monitor-meta-item">
          <span class="monitor-meta-item__label">{{ t('monitor.runDetailFinished') }}</span>
          <span class="monitor-meta-item__value monitor-meta-item__value--mono">
            <DatetimeText data-testid="workflow-finished-at" :value="run.finishedAt" />
          </span>
        </div>
        <div v-if="runDurationLabel" class="monitor-meta-item">
          <span class="monitor-meta-item__label">{{ t('jobInstanceList.colDuration') }}</span>
          <span class="monitor-meta-item__value monitor-meta-item__value--mono">{{
            runDurationLabel
          }}</span>
        </div>
      </div>
    </section>

    <WorkflowExecutionPanel :run-id="runId" @snapshot="onExecutionSnapshot" />

    <JobInstanceDiagnosisPanel
      v-if="run"
      target-type="WORKFLOW_RUN"
      :instance-id="run.id"
      :tenant-id="run.tenantId"
      :instance-status="run.runStatus"
    />

    <SectionCard>
      <template #header>
        <div class="node-runs-header">
          <span>{{ t('monitor.nodeRunsHeader') }}</span>
          <el-button
            text
            :icon="List"
            :aria-expanded="nodeTableVisible"
            @click="nodeTableVisible = !nodeTableVisible"
          >
            {{ nodeTableVisible ? t('common.close') : t('common.detail') }}
          </el-button>
        </div>
      </template>
      <div v-show="nodeTableVisible">
        <ListPageQueryBar
          :filter-busy="filterBusy"
          :refresh-busy="loading"
          @search="applyNodeFilter"
          @reset="resetNodeFilter"
          @refresh="() => runRefresh(loadNodeRuns)"
        >
          <el-form-item :label="t('monitor.nodeFilterCodeLabel')">
            <el-input
              class="query-w-200"
              v-model="nodeFilterDraft.nodeCode"
              clearable
              :placeholder="t('monitor.nodeFilterCodePlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('monitor.nodeFilterStatusLabel')">
            <MetaSelect
              class="query-w-200"
              v-model="nodeFilterDraft.nodeStatus"
              clearable
              filterable
              :placeholder="t('monitor.nodeFilterStatusPlaceholder')"
              :options="nodeStatusOptions"
            />
          </el-form-item>
        </ListPageQueryBar>
        <el-table
          v-loading="loading"
          :data="nodeRuns"
          stripe
          border
          size="small"
          :empty-text="t('common.noData')"
          class="console-table"
          @expand-change="onNodeExpand"
        >
          <el-table-column type="expand" width="44">
            <template #default="{ row }">
              <WorkflowRunNodeDetailExpand
                :job-instance-id="row.jobInstanceId"
                :detail="row.jobInstanceId ? executionDetails[row.jobInstanceId] : undefined"
                :is-mobile="isMobile"
                :is-compact="isCompact"
                @retry="loadNodeExecution"
              />
            </template>
          </el-table-column>
          <el-table-column prop="nodeCode" :label="t('monitor.nodeColCode')" min-width="168">
            <template #default="{ row }">
              <div class="cell-stack">
                <CopyableText v-if="row.nodeCode" :text="String(row.nodeCode)" />
                <span v-else class="cell-empty">—</span>
                <span v-if="row.nodeType" class="cell-sub mono"
                  >{{ row.nodeType
                  }}<template v-if="row.runSeq"> · #{{ row.runSeq }}</template></span
                >
              </div>
            </template>
          </el-table-column>
          <el-table-column :label="t('monitor.nodeColJobInstance')" width="104">
            <template #default="{ row }">
              <router-link
                v-if="row.jobInstanceId"
                class="cell-link mono"
                :to="`/monitor/job-instances/${row.jobInstanceId}`"
              >
                {{ row.jobInstanceId }}
              </router-link>
              <span v-else class="muted">—</span>
            </template>
          </el-table-column>
          <el-table-column prop="nodeStatus" :label="t('monitor.nodeColStatus')" width="126">
            <template #default="{ row }">
              <div class="cell-stack">
                <StatusTag :value="String(row.nodeStatus ?? '')" category="partition" />
                <span v-if="row.retryCount" class="cell-sub"
                  >{{ t('monitor.nodeColRetry') }} {{ row.retryCount }}</span
                >
              </div>
            </template>
          </el-table-column>
          <el-table-column
            :label="`${t('monitor.nodeColStarted')} / ${t('monitor.nodeColDuration')}`"
            width="172"
          >
            <template #default="{ row }">
              <div class="cell-stack">
                <DatetimeText :value="row.startedAt" />
                <span v-if="row.durationMs != null" class="cell-sub mono">
                  {{ fmtDuration(row.durationMs) }}
                </span>
              </div>
            </template>
          </el-table-column>
          <el-table-column :label="t('monitor.nodeColError')" min-width="180">
            <template #default="{ row }">
              <CopyableText
                v-if="
                  row.errorCode ||
                  row.errorMessage ||
                  workflowNodeSkipReasonText(row as ConsoleWorkflowNodeRunResponse, t)
                "
                :text="
                  [
                    row.errorCode ? `[${row.errorCode}]` : '',
                    row.errorMessage,
                    workflowNodeSkipReasonText(row as ConsoleWorkflowNodeRunResponse, t),
                  ]
                    .filter(Boolean)
                    .join(' ')
                "
                :copyable="false"
              >
                <span v-if="row.errorCode" class="mono">[{{ row.errorCode }}]</span>
                <span v-if="row.errorMessage">{{ row.errorMessage }}</span>
                <span v-if="workflowNodeSkipReasonText(row as ConsoleWorkflowNodeRunResponse, t)">
                  {{ workflowNodeSkipReasonText(row as ConsoleWorkflowNodeRunResponse, t) }}
                </span>
              </CopyableText>
              <span v-else class="muted">—</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('monitor.nodeColActions')" width="184" fixed="right">
            <template #default="{ row }">
              <div class="table-actions">
                <el-button
                  v-if="
                    canWriteSystem &&
                    canReplayFailedWorkflowJobNode(
                      run?.runStatus,
                      row.nodeType,
                      row.nodeStatus,
                      row.jobInstanceId,
                    )
                  "
                  size="small"
                  plain
                  type="danger"
                  :icon="RotateCcw"
                  :loading="replayNodeLoadingId === row.id"
                  @click="confirmReplayFailedNode(row as ConsoleWorkflowNodeRunResponse)"
                >
                  {{ t('monitor.nodeActionReplayJob') }}
                </el-button>
                <el-button
                  v-if="
                    canWriteSystem &&
                    ['RUNNING', 'FAILED'].includes(run?.runStatus ?? '') &&
                    canSkipWorkflowNode(row.nodeStatus)
                  "
                  size="small"
                  plain
                  type="warning"
                  :icon="SkipForward"
                  @click="confirmSkipNode(row as ConsoleWorkflowNodeRunResponse)"
                >
                  {{ t('monitor.nodeActionSkip') }}
                </el-button>
                <span
                  v-else-if="
                    !canReplayFailedWorkflowJobNode(
                      run?.runStatus,
                      row.nodeType,
                      row.nodeStatus,
                      row.jobInstanceId,
                    )
                  "
                  class="muted"
                  >—</span
                >
              </div>
            </template>
          </el-table-column>
        </el-table>
        <TablePagerBar
          :page="nodePage"
          :page-size="nodePageSize"
          :page-sizes="[...DETAIL_PAGE_SIZES]"
          :total="nodeTotal"
          @update:page="onNodePageChange"
          @update:page-size="
            (s: number) => {
              nodePageSize = s
              nodePage = 1
              void loadNodeRuns()
            }
          "
        />
      </div>
    </SectionCard>
  </PageContainer>
</template>

<script setup lang="ts">
  import type { DeepReadonly } from 'vue'
  import type { WorkflowExecutionProgress } from '@/api/workflowRuns'
  import { computed, h, nextTick, ref, shallowRef, watch, reactive } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { Ban, ChevronDown, List, SkipForward, RefreshCw as Refresh, RotateCcw } from '@lucide/vue'
  import { copyText } from '@/utils/clipboard'
  import { formatWorkflowRunTroubleshootSummary } from '@/utils/troubleshootSummary'
  import { useRefreshAction } from '@/composables/useRefreshAction'

  const refresh = useRefreshAction()
  import { useI18n } from 'vue-i18n'
  import { useResponsive } from '@/composables/useResponsive'
  import { ElMessage, ElMessageBox } from 'element-plus'

  const { t, te } = useI18n({ useScope: 'global' })
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { instanceApi } from '@/api/instance'
  import { jobApi } from '@/api/job'
  import type { ConsoleJobPartitionResponse } from '@/api/queries/partitions'
  import {
    cancelWorkflowRun,
    pauseWorkflowRun,
    resumeWorkflowRun,
    terminateWorkflowRun,
    skipWorkflowRunNode,
    previewWholeWorkflowReplay,
    submitWholeWorkflowReplay,
    type WorkflowRunReplayRequest,
  } from '@/api/workflowRuns'
  import WorkflowExecutionPanel from '@/components/workflow/WorkflowExecutionPanel.vue'
  import { executionFocusNodeCodes } from '@/utils/workflowExecutionGraph'
  import { queryWorkflowNodeRunsPaged } from '@/api/workflowQueries'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import {
    runLifecycleAction,
    canCancelWorkflowExecution,
    canTerminateWorkflowExecution,
  } from '@/utils/runControls'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { completeTaskPhaseForCurrentPath, currentTaskPath } from '@/utils/taskPerformance'
  import { useAuthStore } from '@/stores/auth'
  import PageContainer from '@/components/common/PageContainer.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import AiTroubleshootButton from '@/components/ai/AiTroubleshootButton.vue'
  import JobInstanceDiagnosisPanel from '@/components/diagnosis/JobInstanceDiagnosisPanel.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { DETAIL_PAGE_SIZES, EMBEDDED_PAGE_SIZE } from '@/constants/pagination'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import { fmtDuration } from '@/utils/datetime'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import type {
    ConsoleWorkflowNodeRunResponse,
    ConsoleWorkflowRunResponse,
    ConsoleJobInstanceResponse,
    ConsoleJobStepInstanceResponse,
  } from '@/types/console-api'
  import { loadWorkflowNodeExecutionDetails } from './workflowNodeExecution'
  import WorkflowRunNodeDetailExpand from './components/WorkflowRunNodeDetailExpand.vue'
  import { workflowNodeSkipReasonText } from './workflowNodeSkipReason'
  import { canSkipWorkflowNode } from './canSkipWorkflowNode'
  import { canReplayFailedWorkflowJobNode } from './canReplayFailedWorkflowJobNode'
  import { canReplayWholeWorkflowRun } from './canReplayWholeWorkflowRun'
  import { describeWholeWorkflowReplay } from './workflowReplayPreviewText'

  const route = useRoute()
  const router = useRouter()

  const tenant = useTenantStore()
  const { isMobile, isCompact } = useResponsive()
  const auth = useAuthStore()
  const mainScope = useTenantRequestScope()
  const nodeScope = useTenantRequestScope()
  const actionScope = useTenantRequestScope()
  const { canWriteSystem } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  const lifecycleAction = computed(() =>
    runLifecycleAction(run.value?.runStatus, canWriteSystem.value),
  )
  const mainLoading = ref(false)
  const nodeLoading = ref(false)
  const loading = computed(() => mainLoading.value || nodeLoading.value)
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loading)
  const actionLoading = ref(false)
  const wholeReplayLoading = ref(false)
  const replayNodeLoadingId = ref<number | null>(null)
  const actionPending = computed(
    () => actionLoading.value || wholeReplayLoading.value || replayNodeLoadingId.value !== null,
  )
  const run = ref<ConsoleWorkflowRunResponse | null>(null)

  const workflowHeroTone = computed<'neutral' | 'info' | 'success' | 'warning' | 'danger'>(() => {
    const s = (run.value?.runStatus ?? '').toUpperCase()
    if (['SUCCESS', 'COMPLETED', 'SUCCEEDED'].includes(s)) return 'success'
    if (['FAILED', 'ERROR', 'CANCELLED', 'CANCELED', 'TERMINATED'].includes(s)) return 'danger'
    if (['RUNNING', 'EXECUTING', 'CLAIMED', 'DISPATCHED'].includes(s)) return 'info'
    if (['WAITING', 'PENDING', 'QUEUED', 'PAUSED', 'COMPENSATING'].includes(s)) return 'warning'
    return 'neutral'
  })

  const runDurationLabel = computed(() => {
    const startRaw = run.value?.startedAt
    if (!startRaw) return '—'
    const start = Date.parse(startRaw)
    if (!Number.isFinite(start)) return '—'
    const endRaw = run.value?.finishedAt
    const end = endRaw ? Date.parse(endRaw) : Date.now()
    if (!Number.isFinite(end) || end < start) return '—'
    return fmtDuration(end - start)
  })

  async function onMoreCommand(command: string) {
    if (command === 'openDag') {
      openDag()
      return
    }
    if (command === 'copySummary') {
      await copyRunSummary()
      return
    }
    if (command === 'print') {
      await nextTick()
      window.print()
    }
  }

  async function copyRunSummary() {
    if (!run.value) return
    const failedNodes = nodeRuns.value
      .filter((n) => n.nodeStatus === 'FAILED' || n.nodeStatus === 'PARTIAL_FAILED')
      .map((n) => ({
        nodeCode: n.nodeCode ?? '',
        status: n.nodeStatus,
        errorCode: (n as { errorCode?: string | null }).errorCode ?? null,
      }))
    const text = formatWorkflowRunTroubleshootSummary({
      tenantId: tenant.tenantId,
      runId: run.value.id,
      workflowCode: run.value.workflowDefinitionId
        ? `def#${run.value.workflowDefinitionId}`
        : undefined,
      status: run.value.runStatus,
      bizDate: run.value.bizDate,
      traceId: run.value.traceId,
      failedNodes,
      url: typeof window !== 'undefined' ? window.location.href : undefined,
    })
    if (await copyText(text)) {
      ElMessage.success(t('monitor.troubleshootSummaryCopied'))
    }
  }
  let progressRevision = 0
  let loadSequence = 0
  const latestProgress = shallowRef<DeepReadonly<WorkflowExecutionProgress> | null>(null)
  const currentExecutionNodes = computed(() => {
    const snapshot = latestProgress.value
    return snapshot?.tenantId === tenant.tenantId && snapshot.workflowRunId === runId.value
      ? executionFocusNodeCodes(snapshot.nodes)
      : []
  })
  function onExecutionSnapshot(snapshot: DeepReadonly<WorkflowExecutionProgress>) {
    if (snapshot.tenantId !== tenant.tenantId || snapshot.workflowRunId !== runId.value) return
    latestProgress.value = snapshot
    progressRevision++
    if (run.value?.id === snapshot.workflowRunId)
      run.value = {
        ...run.value,
        runStatus: snapshot.runStatus,
        startedAt: snapshot.startedAt ?? '',
        finishedAt: snapshot.finishedAt ?? '',
      }
  }
  const nodeRuns = ref<ConsoleWorkflowNodeRunResponse[]>([])
  const executionDetails = reactive<
    Record<
      number,
      {
        loading: boolean
        error: boolean
        instance: ConsoleJobInstanceResponse | null
        partitions: ConsoleJobPartitionResponse[]
        partitionTotal: number
        steps: ConsoleJobStepInstanceResponse[]
        stepTotal: number
      }
    >
  >({})
  const nodeTableVisible = ref(false)
  const nodePage = ref(1)
  const nodePageSize = ref(EMBEDDED_PAGE_SIZE)
  const nodeTotal = ref(0)

  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const nodeStatusOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'workflowNodeRunStatus'),
  )

  const nodeFilterDraft = reactive({ nodeCode: '', nodeStatus: '' })
  const nodeFilterApplied = reactive({ nodeCode: '', nodeStatus: '' })

  async function loadNodeExecution(jobInstanceId: number) {
    const state = (executionDetails[jobInstanceId] ??= {
      loading: false,
      error: false,
      instance: null,
      partitions: [],
      partitionTotal: 0,
      steps: [],
      stepTotal: 0,
    })
    if (state.loading) return
    state.loading = true
    state.error = false
    try {
      const tenantId = tenant.tenantId
      const details = await loadWorkflowNodeExecutionDetails(jobInstanceId, tenantId)
      if (tenant.tenantId !== tenantId) return
      state.instance = details.instance
      state.partitions = details.partitions
      state.partitionTotal = details.partitionTotal
      state.steps = details.steps
      state.stepTotal = details.stepTotal
    } catch {
      state.error = true
    } finally {
      state.loading = false
    }
  }

  function onNodeExpand(
    row: ConsoleWorkflowNodeRunResponse,
    expanded: ConsoleWorkflowNodeRunResponse[] | boolean,
  ) {
    const isExpanded = Array.isArray(expanded)
      ? expanded.some((item) => item.id === row.id)
      : expanded
    if (row.jobInstanceId && isExpanded) {
      void loadNodeExecution(row.jobInstanceId)
    }
  }

  async function loadNodeRuns() {
    const scope = nodeScope.begin()
    const requestedRun = runId.value
    if (!scope.tenantId || !Number.isSafeInteger(requestedRun) || requestedRun <= 0) return
    const isCurrent = () => nodeScope.isCurrent(scope) && requestedRun === runId.value
    nodeLoading.value = true
    try {
      const pr = await queryWorkflowNodeRunsPaged({
        tenantId: scope.tenantId,
        page: nodePage.value,
        pageSize: nodePageSize.value,
        workflowRunId: requestedRun,
        nodeCode: nodeFilterApplied.nodeCode,
        nodeStatus: nodeFilterApplied.nodeStatus,
      })
      if (!isCurrent()) return
      nodeRuns.value = pr.records
      nodeTotal.value = pr.total
      for (const key of Object.keys(executionDetails)) delete executionDetails[Number(key)]
    } catch {
      if (!isCurrent()) return
      nodeRuns.value = []
      nodeTotal.value = 0
    } finally {
      if (isCurrent()) nodeLoading.value = false
    }
  }

  const runId = computed(() => Number(route.params.id))

  /** 每个确认绑定运行上下文；租户或路由往返不能恢复旧确认的有效性。 */
  function captureRunAction() {
    const scope = actionScope.begin()
    const requestedRun = runId.value
    const requestedRoute = route.name
    const operator = auth.userInfo?.username ?? auth.userInfo?.userId
    const isCurrentTarget = () =>
      actionScope.isCurrent(scope) && requestedRun === runId.value && requestedRoute === route.name
    const isCurrent = () =>
      isCurrentTarget() &&
      canWriteSystem.value &&
      operator === (auth.userInfo?.username ?? auth.userInfo?.userId)
    return { isCurrentTarget, isCurrent }
  }

  watch(
    [runId, () => route.name, () => tenant.tenantId],
    () => {
      mainScope.begin()
      nodeScope.begin()
      actionScope.begin()
      ++loadSequence
      run.value = null
      latestProgress.value = null
      nodeRuns.value = []
      nodeTotal.value = 0
      nodePage.value = 1
      for (const key of Object.keys(executionDetails)) delete executionDetails[Number(key)]
      mainLoading.value = false
      nodeLoading.value = false
      actionLoading.value = false
      wholeReplayLoading.value = false
      replayNodeLoadingId.value = null
    },
    { flush: 'sync' },
  )

  function openDag() {
    if (!run.value?.workflowDefinitionId || !Number.isFinite(runId.value)) return
    void router.push({
      path: `/workflow/viewer/${run.value.workflowDefinitionId}`,
      query: { runId: String(runId.value) },
    })
  }

  const headerDesc = computed(() =>
    Number.isFinite(runId.value) ? `Run #${runId.value}` : t('monitor.runDetailInvalidParam'),
  )

  async function load() {
    const scope = mainScope.begin()
    if (!scope.tenantId || !Number.isSafeInteger(runId.value) || runId.value <= 0) return
    const taskPath = currentTaskPath()
    const sequence = ++loadSequence
    const observedProgress = progressRevision
    const requestedTenant = tenant.tenantId
    const requestedRun = runId.value
    const isCurrent = () =>
      mainScope.isCurrent(scope) &&
      sequence === loadSequence &&
      requestedTenant === tenant.tenantId &&
      requestedRun === runId.value
    mainLoading.value = true
    try {
      const detail = await instanceApi.workflowRunDetail(requestedRun, requestedTenant)
      if (!isCurrent()) return
      run.value = detail
      completeTaskPhaseForCurrentPath('detail-actionable', 'success', taskPath)
      if (latestProgress.value && observedProgress !== progressRevision)
        onExecutionSnapshot(latestProgress.value)
      nodePage.value = 1
      await loadNodeRuns()
    } catch {
      if (!isCurrent()) return
      completeTaskPhaseForCurrentPath('detail-actionable', 'failure', taskPath)
      run.value = null
      nodeRuns.value = []
      nodeTotal.value = 0
      nodePage.value = 1
    } finally {
      if (isCurrent()) mainLoading.value = false
    }
  }

  function applyNodeFilter() {
    return runSearch(async () => {
      nodeFilterApplied.nodeCode = nodeFilterDraft.nodeCode
      nodeFilterApplied.nodeStatus = nodeFilterDraft.nodeStatus
      nodePage.value = 1
      await loadNodeRuns()
    })
  }

  function resetNodeFilter() {
    return runReset(async () => {
      nodeFilterDraft.nodeCode = ''
      nodeFilterDraft.nodeStatus = ''
      nodeFilterApplied.nodeCode = ''
      nodeFilterApplied.nodeStatus = ''
      nodePage.value = 1
      await loadNodeRuns()
    })
  }

  function onNodePageChange(p: number) {
    nodePage.value = p
    void loadNodeRuns()
  }

  async function changeLifecycle() {
    const action = lifecycleAction.value
    if (!action) return
    const tenantId = tenant.tenantId
    const targetId = runId.value
    if (actionPending.value) return
    const context = captureRunAction()
    if (!context.isCurrent()) return
    try {
      await confirmDanger({
        verb: t(`runControl.${action}`),
        target: t('monitor.runCancelTarget', { id: targetId }),
        consequence: t(`runControl.${action}Hint`),
      })
      if (!context.isCurrent()) return
      if (
        tenantId !== tenant.tenantId ||
        targetId !== runId.value ||
        action !== lifecycleAction.value
      )
        return
      actionLoading.value = true
      const request = action === 'pause' ? pauseWorkflowRun : resumeWorkflowRun
      await request(targetId, tenantId)
      if (!context.isCurrent()) return
      if (tenantId === tenant.tenantId && targetId === runId.value) await load()
    } catch {
      /* 取消或接口错误由确认框/统一拦截器处理。 */
    } finally {
      if (context.isCurrentTarget()) actionLoading.value = false
    }
  }

  async function confirmCancel() {
    if (!canCancelWorkflowExecution(run.value?.runStatus, canWriteSystem.value)) return
    const requestedTenantId = tenant.tenantId
    const requestedRunId = runId.value
    if (actionPending.value) return
    const context = captureRunAction()
    if (!context.isCurrent()) return
    try {
      await confirmDanger({
        verb: t('monitor.runCancelVerb'),
        target: t('monitor.runCancelTarget', { id: requestedRunId }),
        consequence: t('monitor.runCancelConsequence'),
        confirmButtonText: t('monitor.runCancelButton'),
      })
      if (!context.isCurrent()) return
      if (
        requestedTenantId !== tenant.tenantId ||
        requestedRunId !== runId.value ||
        !canCancelWorkflowExecution(run.value?.runStatus, canWriteSystem.value)
      )
        return
      actionLoading.value = true
      await cancelWorkflowRun(requestedRunId, requestedTenantId)
      if (!context.isCurrent()) return
      if (requestedTenantId !== tenant.tenantId || requestedRunId !== runId.value) return
      ElMessage.success(t('monitor.runCanceled'))
      await load()
    } catch {
      /* cancel */
    } finally {
      if (context.isCurrentTarget()) actionLoading.value = false
    }
  }

  async function confirmTerminate() {
    if (!canTerminateWorkflowExecution(run.value?.runStatus, canWriteSystem.value)) return
    const requestedTenantId = tenant.tenantId
    const requestedRunId = runId.value
    if (actionPending.value) return
    const context = captureRunAction()
    if (!context.isCurrent()) return
    try {
      await confirmDanger({
        verb: t('monitor.runTerminateVerb'),
        target: t('monitor.runTerminateTarget', { id: requestedRunId }),
        consequence: t('monitor.runTerminateConsequence'),
        irreversible: true,
      })
      if (!context.isCurrent()) return
      if (
        requestedTenantId !== tenant.tenantId ||
        requestedRunId !== runId.value ||
        !canTerminateWorkflowExecution(run.value?.runStatus, canWriteSystem.value)
      )
        return
      actionLoading.value = true
      await terminateWorkflowRun(requestedRunId, requestedTenantId)
      if (!context.isCurrent()) return
      if (requestedTenantId !== tenant.tenantId || requestedRunId !== runId.value) return
      ElMessage.success(t('monitor.runTerminated'))
      await load()
    } catch {
      /* cancel */
    } finally {
      if (context.isCurrentTarget()) actionLoading.value = false
    }
  }

  async function confirmSkipNode(row: ConsoleWorkflowNodeRunResponse) {
    if (!canWriteSystem.value || !['RUNNING', 'FAILED'].includes(run.value?.runStatus ?? '')) return
    const requestedTenantId = tenant.tenantId
    const requestedRunId = runId.value
    const requestedNodeId = row.id
    const requestedNodeCode = row.nodeCode
    const requestedNodeStatus = row.nodeStatus
    if (actionPending.value) return
    const context = captureRunAction()
    if (!context.isCurrent()) return
    try {
      const skipTarget = t('monitor.skipNodeTarget', { code: requestedNodeCode })
      const promptTitle = `${t('monitor.skipNodeVerb')} ${skipTarget}`
      const promptOptions = {
        inputType: 'textarea' as const,
        inputPlaceholder: t('monitor.skipNodeReasonPlaceholder'),
        inputValidator: (value: string) => {
          const normalizedReason = value.trim()
          if (!normalizedReason) return t('monitor.skipNodeReasonRequired')
          if (normalizedReason.length > 1024) return t('monitor.skipNodeReasonTooLong')
          return true
        },
        confirmButtonText: t('monitor.skipNodeButton'),
        cancelButtonText: t('common.cancel'),
      }
      const { value: enteredReason } = await ElMessageBox.prompt(
        t('monitor.skipNodeConsequence'),
        promptTitle,
        promptOptions,
      )
      if (!context.isCurrent()) return
      const reason = enteredReason.trim()
      const currentNode = nodeRuns.value.find((node) => node.id === requestedNodeId)
      if (
        requestedTenantId !== tenant.tenantId ||
        requestedRunId !== runId.value ||
        !canWriteSystem.value ||
        !['RUNNING', 'FAILED'].includes(run.value?.runStatus ?? '') ||
        currentNode?.nodeCode !== requestedNodeCode ||
        currentNode.nodeStatus !== requestedNodeStatus ||
        !canSkipWorkflowNode(currentNode.nodeStatus)
      )
        return
      await skipWorkflowRunNode(requestedRunId, requestedTenantId, requestedNodeCode, reason)
      if (!context.isCurrent()) return
      if (requestedTenantId !== tenant.tenantId || requestedRunId !== runId.value) return
      ElMessage.success(t('monitor.skipNodeSuccess'))
      await load()
    } catch {
      /* cancel */
    }
  }

  async function confirmReplayFailedNode(row: ConsoleWorkflowNodeRunResponse) {
    if (!canWriteSystem.value) return
    const sourceRun = run.value
    const requestedTenantId = tenant.tenantId
    if (!sourceRun || !row.jobInstanceId) return
    const sourceNodeIsEligibleForReplay = canReplayFailedWorkflowJobNode(
      sourceRun.runStatus,
      row.nodeType,
      row.nodeStatus,
      row.jobInstanceId,
    )
    if (!sourceNodeIsEligibleForReplay) return
    if (actionPending.value) return
    const context = captureRunAction()
    if (!context.isCurrent()) return
    try {
      replayNodeLoadingId.value = row.id
      const reason = t('monitor.replayNodeAuditReason', { runId: sourceRun.id, code: row.nodeCode })
      const preview = await jobApi.previewFailedWorkflowJobNode({
        tenantId: requestedTenantId,
        workflowRunId: sourceRun.id,
        workflowNodeRunId: row.id,
        reason,
      })
      if (!context.isCurrent()) return
      const previewDetails = t('monitor.replayNodePreviewDetails', {
        jobCode: preview.jobCode,
        bizDate: preview.bizDate,
        sourceRunId: preview.sourceWorkflowRunId,
        sourceNodeRunId: preview.sourceWorkflowNodeRunId,
        sourceJobInstanceId: preview.sourceJobInstanceId,
        sourceNodeRunSeq: preview.sourceNodeRunSeq ?? t('monitor.replayNodeUnknownValue'),
        configVersion: preview.sourceConfigVersion ?? t('monitor.replayNodeUnknownValue'),
        configVersionPolicy: preview.configVersionPolicy,
        resultPolicy: preview.resultPolicy,
        warnings: preview.warnings.join(' '),
      })
      await confirmDanger({
        verb: t('monitor.replayNodeVerb'),
        target: t('monitor.replayNodeTarget', { code: preview.sourceNodeCode }),
        consequence: `${t('monitor.replayNodeConsequence')} ${previewDetails}`,
        irreversible: true,
        confirmButtonText: t('monitor.nodeActionReplayJob'),
      })
      if (!context.isCurrent()) return
      const currentNode = nodeRuns.value.find((node) => node.id === row.id)
      if (
        tenant.tenantId !== requestedTenantId ||
        run.value?.id !== sourceRun.id ||
        !canWriteSystem.value ||
        !currentNode ||
        currentNode.jobInstanceId !== row.jobInstanceId ||
        !canReplayFailedWorkflowJobNode(
          run.value.runStatus,
          currentNode.nodeType,
          currentNode.nodeStatus,
          currentNode.jobInstanceId,
        )
      )
        return
      await jobApi.replayFailedWorkflowJobNode({
        tenantId: requestedTenantId,
        jobCode: preview.jobCode,
        bizDate: preview.bizDate,
        compensationType: 'WORKFLOW_NODE',
        targetId: row.id,
        sourceWorkflowRunId: sourceRun.id,
        sourceWorkflowNodeRunId: row.id,
        reason,
        operationKey: preview.operationKey,
        previewToken: preview.previewToken,
        resultPolicy: preview.resultPolicy,
        configVersionPolicy: preview.configVersionPolicy,
        ...(preview.configVersion == null ? {} : { configVersion: preview.configVersion }),
      })
      if (!context.isCurrent()) return
      ElMessage.success(t('monitor.replayNodeSuccess'))
      await load()
    } catch {
      /* replay */
    } finally {
      if (context.isCurrentTarget()) replayNodeLoadingId.value = null
    }
  }

  async function confirmReplayWholeWorkflow() {
    const sourceRun = run.value
    const requestedTenantId = tenant.tenantId
    if (!canWriteSystem.value || !sourceRun || !canReplayWholeWorkflowRun(sourceRun.runStatus))
      return
    if (actionPending.value) return
    const context = captureRunAction()
    if (!context.isCurrent()) return
    try {
      wholeReplayLoading.value = true
      const reason = t('monitor.replayWholeWorkflowAuditReason', { runId: sourceRun.id })
      const preview = await previewWholeWorkflowReplay({
        tenantId: requestedTenantId,
        workflowRunId: sourceRun.id,
        reason,
      })
      if (!context.isCurrent()) return
      const previewText = describeWholeWorkflowReplay(preview, t, te)
      if (previewText.blocked) {
        // 阻塞原因逐行列出；ElMessageBox 纯文本不保留换行，用列表节点渲染
        const blockedIntro = t('monitor.replayWholeWorkflowBlockedIntro')
        const blockedNodeItems = previewText.items.map((item) => h('li', item))
        const blockedMessage = h('div', { class: 'replay-preview' }, [
          h('p', previewText.header),
          h('p', blockedIntro),
          h('ul', blockedNodeItems),
        ])
        await ElMessageBox.alert(blockedMessage, t('monitor.replayWholeWorkflowBlockedTitle'), {
          type: 'warning',
          confirmButtonText: t('common.close'),
        })
        return
      }
      const previewDetails = [previewText.header, ...previewText.items].join('\n')
      await confirmDanger({
        verb: t('monitor.replayWholeWorkflowVerb'),
        target: t('monitor.replayWholeWorkflowTarget', { runId: sourceRun.id }),
        consequence: `${t('monitor.replayWholeWorkflowConsequence')}\n${previewDetails}`,
        irreversible: true,
        confirmButtonText: t('monitor.replayWholeWorkflowButton'),
      })
      if (!context.isCurrent()) return
      if (
        tenant.tenantId !== requestedTenantId ||
        run.value?.id !== sourceRun.id ||
        !canWriteSystem.value ||
        !canReplayWholeWorkflowRun(run.value.runStatus)
      )
        return
      const request: WorkflowRunReplayRequest = {
        tenantId: requestedTenantId,
        workflowRunId: sourceRun.id,
        reason,
        resultPolicy: preview.resultPolicy as WorkflowRunReplayRequest['resultPolicy'],
        configVersionPolicy:
          preview.configVersionPolicy as WorkflowRunReplayRequest['configVersionPolicy'],
        ...(preview.configVersion == null ? {} : { configVersion: preview.configVersion }),
        operationKey: preview.operationKey,
        previewToken: preview.previewToken,
      }
      const submission = await submitWholeWorkflowReplay(request, preview.operationKey)
      if (!context.isCurrent()) return
      ElMessage.success(
        t('monitor.replayWholeWorkflowSuccess', { approvalNo: submission.approvalNo }),
      )
      await load()
    } catch {
      /* user cancelled or request failed */
    } finally {
      if (context.isCurrentTarget()) wholeReplayLoading.value = false
    }
  }

  useTenantReload(load)

  // route.params.id 是全局共享的:点「看 DAG」跳 /workflow/viewer/:id 时,本组件在路由
  // 过渡期间仍挂载,params.id 会先变成 workflowDefinitionId(如 5),触发 watch 用 defId 当
  // runId 重新 load(),命中 /workflow-runs/5 → 404「workflow run not found」。仅当当前路由
  // 仍是本运行详情页时才重载,避免把 defId 误当 runId。
  watch(runId, () => {
    if (route.name !== 'workflow-run-detail') return
    void load()
  })
</script>

<style scoped src="./WorkflowRunDetail.css"></style>
