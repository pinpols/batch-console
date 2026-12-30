<template>
  <PageContainer fit>
    <div v-if="row" class="run-detail-shell">
      <!-- 单行极简命令栏：作业编码/状态 + 状态驱动主动作 + 工具组 -->
      <header class="run-topbar" aria-live="polite">
        <div class="run-topbar__main">
          <div class="run-topbar__left">
            <div class="monitor-hero__title-row">
              <h1 class="run-topbar__title">
                <a
                  v-if="row.jobCode && canOpenPath('/jobs/definitions')"
                  class="run-topbar__title-link"
                  @click.prevent="
                    router.push({
                      path: '/jobs/definitions',
                      query: { jobCode: row.jobCode, fromPath: route.fullPath },
                    })
                  "
                >
                  {{ row.jobCode }}
                </a>
                <template v-else>{{ row.jobCode || t('monitor.detailTitle') }}</template>
              </h1>
              <button
                type="button"
                class="run-topbar__id-chip run-topbar__id-chip--btn"
                :title="t('common.copy')"
                :aria-label="`${t('common.copy')} #${instanceId}`"
                @click="copyIdentifier(String(instanceId))"
              >
                #{{ instanceId }}
              </button>
              <StatusTag :value="row.instanceStatus" category="instance" />
              <el-tag v-if="row.dryRun" size="small" type="info" effect="plain">dry-run</el-tag>
            </div>
          </div>

          <div class="run-topbar__actions">
            <el-button
              v-if="canWriteSystem && isTerminal && canRetryFailedPartitions"
              type="primary"
              :disabled="writesFrozen"
              :loading="retryFailedPartitionsLoading"
              @click="confirmRetryFailedPartitions"
            >
              {{ t('monitor.detailRetryFailedPartitions') }}
            </el-button>
            <el-button
              v-if="lifecycleAction"
              type="warning"
              :disabled="writesFrozen"
              :loading="lifecycleLoading"
              @click="changeLifecycle"
            >
              {{ t(`runControl.${lifecycleAction}`) }}
            </el-button>
            <el-button
              v-if="canWriteSystem && canCancelInstance(row.instanceStatus)"
              type="danger"
              :disabled="writesFrozen"
              :loading="cancelLoading"
              @click="confirmCancel"
            >
              {{
                row.instanceStatus === 'RUNNING'
                  ? t('monitor.detailCancelRequestBtn')
                  : t('monitor.detailCancel')
              }}
            </el-button>
            <el-button
              v-if="canWriteSystem && isTerminal"
              type="warning"
              :disabled="writesFrozen"
              :loading="rerunLoading"
              @click="confirmRerun"
            >
              {{ t('monitor.detailRerunBtn') }}
            </el-button>
            <el-button
              v-if="canWriteSystem && canTerminateInstance(row.instanceStatus)"
              type="danger"
              plain
              :disabled="writesFrozen"
              :loading="terminateLoading"
              @click="confirmTerminate"
            >
              {{ t('monitor.detailTerminateBtn') }}
            </el-button>
            <AiTroubleshootButton
              v-if="showDiagnosisTab"
              object-type="JOB_INSTANCE"
              :object-id="row.id"
              page-type="job-instance"
              :label="t('aiPanel.entityJobInstance', { id: row.id })"
              :prompt="
                t('aiDiag.promptJobFailure', {
                  job: row.jobCode || `#${row.id}`,
                  errorCode: row.failureClass || '—',
                })
              "
            />
            <span v-if="hasPrimaryActions" class="run-topbar__action-sep" aria-hidden="true" />
            <el-button v-if="effectiveWorkflowRunId" :icon="Workflow" @click="openParentWorkflow">
              {{ t('monitor.openParentWorkflow', { id: effectiveWorkflowRunId })
              }}<template v-if="effectiveNodeCode"> · {{ effectiveNodeCode }}</template>
            </el-button>
            <el-button :icon="FileText" @click="openExecLogs">
              {{ t('monitor.viewExecLogs') }}
            </el-button>
            <el-tooltip
              :content="t('monitor.copyTroubleshootSummary')"
              placement="bottom"
              :trigger-keys="[]"
            >
              <el-button
                class="run-topbar__icon-btn"
                :icon="Copy"
                :aria-label="t('monitor.copyTroubleshootSummary')"
                @click="copyInstanceSummary"
              />
            </el-tooltip>
            <el-tooltip :content="t('monitor.detailRefresh')" placement="bottom" :trigger-keys="[]">
              <el-button
                class="run-topbar__icon-btn"
                :icon="Refresh"
                :loading="loading || refresh.loading.value"
                :aria-label="t('monitor.detailRefresh')"
                @click="refresh.run(load)"
              />
            </el-tooltip>
            <el-tooltip
              :content="
                railCollapsed ? t('monitor.expandProfileRail') : t('monitor.collapseProfileRail')
              "
              placement="bottom-end"
              :trigger-keys="[]"
            >
              <el-button
                class="run-topbar__icon-btn"
                :icon="railCollapsed ? PanelRightOpen : PanelRightClose"
                :aria-label="
                  railCollapsed ? t('monitor.expandProfileRail') : t('monitor.collapseProfileRail')
                "
                :aria-expanded="!railCollapsed"
                @click="railCollapsed = !railCollapsed"
              />
            </el-tooltip>
          </div>
        </div>
        <!-- 状态驱动异常条：紧贴顶栏底部，零额外卡片间距；健康成功态零占位 -->
        <div
          v-if="overviewSummary.failure"
          class="run-alert-strip run-alert-strip--attached"
          :class="
            overviewSummary.failure.errorCode === 'EXTERNAL_OUTCOME_UNKNOWN' ? 'is-warning' : ''
          "
          role="alert"
        >
          <div class="run-alert-strip__body">
            <span v-if="overviewSummary.failure.errorCode" class="run-alert-strip__code">
              {{ overviewSummary.failure.errorCode }}
            </span>
            <span class="run-alert-strip__text">
              {{
                overviewSummary.failure.errorCode === 'EXTERNAL_OUTCOME_UNKNOWN'
                  ? t('filePipelineObservability.externalOutcomeUnknown')
                  : overviewSummary.failure.errorMessage || overviewSummary.failure.failureClass
              }}
            </span>
          </div>
          <div v-if="row.traceId" class="run-alert-strip__actions">
            <el-button size="small" plain @click="openExecLogs">
              {{ t('monitor.viewExecLogs') }} →
            </el-button>
          </div>
        </div>
      </header>

      <!-- 方案 A 一屏两栏工作区（左右等高齐底，右栏可折叠） -->
      <div class="run-workspace-grid" :class="{ 'is-rail-collapsed': railCollapsed }">
        <div class="run-workspace-main">
          <!-- ADR-026 dry-run 实例横幅（仅演练实例显示） -->
          <el-alert
            v-if="row.dryRun"
            :title="t('jobInstanceDetail.dryRunBannerTitle')"
            type="info"
            show-icon
            :closable="false"
            class="dry-run-banner"
          >
            <template #default>
              <span>{{ t('jobInstanceDetail.dryRunBannerHint') }}</span>
              <span v-if="row.failureClass" class="failure-class">
                · {{ t('jobInstanceDetail.failureClass') }}: <code>{{ row.failureClass }}</code>
              </span>
            </template>
          </el-alert>

          <!-- 紧凑执行阶段流模块：仅多阶段流水线或多步骤作业展示，单步原子作业自动零占位零额外间距 -->
          <JobExecutionPanel
            compact
            class="run-flow-slot"
            :job-id="instanceId"
            :fallback-steps="stepsRows"
            :collapsed="flowCollapsed"
            :expanded="ledgerCollapsed"
            @toggle-expand="toggleCanvasFocus"
            @update:has-flow-graph="onHasJobFlowGraph"
            @snapshot="acceptExecutionProgress"
          />

          <!-- 底部明细台账卡（flex: 1 撑满至与右栏底边齐平，支持与上方画布互斥收起） -->
          <section class="run-ledger-card" :class="{ 'is-collapsed': ledgerCollapsed }">
            <div class="run-ledger-header">
              <div class="run-ledger-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  class="run-ledger-tab"
                  :class="{ 'is-active': activeTab === 'partitions' }"
                  :aria-selected="activeTab === 'partitions'"
                  @click="selectDetailTab('partitions')"
                >
                  <span>{{ t('monitor.partitionTitle') }}</span>
                  <span v-if="row.totalPartitions" class="run-ledger-tab__count">{{
                    row.totalPartitions
                  }}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  class="run-ledger-tab"
                  :class="{ 'is-active': activeTab === 'heartbeat' }"
                  :aria-selected="activeTab === 'heartbeat'"
                  @click="selectDetailTab('heartbeat')"
                >
                  <span>{{ t('jobInstanceDetail.heartbeatTab') }}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  class="run-ledger-tab"
                  :class="{ 'is-active': activeTab === 'payload' }"
                  :aria-selected="activeTab === 'payload'"
                  @click="selectDetailTab('payload')"
                >
                  <span>{{ t('monitor.detailTabPayload') }}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  class="run-ledger-tab"
                  :class="{ 'is-active': activeTab === 'recent' }"
                  :aria-selected="activeTab === 'recent'"
                  @click="selectDetailTab('recent')"
                >
                  <span>{{ t('monitor.detailTabRecent') }}</span>
                  <span v-if="recentRows.length" class="run-ledger-tab__count">{{
                    recentRows.length
                  }}</span>
                </button>
                <button
                  v-if="showDiagnosisTab"
                  type="button"
                  role="tab"
                  class="run-ledger-tab"
                  :class="{ 'is-active': activeTab === 'diagnosis' }"
                  :aria-selected="activeTab === 'diagnosis'"
                  @click="selectDetailTab('diagnosis')"
                >
                  <span class="run-ledger-tab__dot" aria-hidden="true" />
                  <span>{{ t('aiDiag.harness.title') }}</span>
                </button>
              </div>
              <div
                v-if="
                  (!ledgerCollapsed &&
                    activeTab === 'partitions' &&
                    (row.totalPartitions ?? 0) > 1) ||
                  hasJobFlowGraph
                "
                class="run-ledger-header__right"
              >
                <!-- 多分片时与 Tab 同行提供一键状态筛选（与工作流详情保持一致），单分片零冗余占位 -->
                <div
                  v-if="
                    !ledgerCollapsed && activeTab === 'partitions' && (row.totalPartitions ?? 0) > 1
                  "
                  class="run-ledger-tools"
                >
                  <div
                    class="run-seg-filter"
                    role="group"
                    :aria-label="t('monitor.partitionStatusLabel')"
                  >
                    <button
                      type="button"
                      class="run-seg-filter__btn"
                      :class="{ 'is-active': partitionStatusFilter === '' }"
                      @click="partitionStatusFilter = ''"
                    >
                      <span>{{ t('monitor.filterAll') }}</span>
                    </button>
                    <button
                      type="button"
                      class="run-seg-filter__btn"
                      :class="{ 'is-active': partitionStatusFilter === 'FAILED' }"
                      @click="partitionStatusFilter = 'FAILED'"
                    >
                      <span>{{ t('monitor.filterFailed') }}</span>
                    </button>
                    <button
                      type="button"
                      class="run-seg-filter__btn"
                      :class="{ 'is-active': partitionStatusFilter === 'RUNNING' }"
                      @click="partitionStatusFilter = 'RUNNING'"
                    >
                      <span>{{ t('monitor.filterRunning') }}</span>
                    </button>
                    <button
                      type="button"
                      class="run-seg-filter__btn"
                      :class="{ 'is-active': partitionStatusFilter === 'SUCCESS' }"
                      @click="partitionStatusFilter = 'SUCCESS'"
                    >
                      <span>{{ t('monitor.filterSuccess') }}</span>
                    </button>
                  </div>
                </div>
                <el-tooltip
                  v-if="hasJobFlowGraph"
                  :content="
                    paneFocus === 'ledger'
                      ? t('monitor.restoreSplitView')
                      : t('monitor.maximizeLedger')
                  "
                  placement="left"
                  :trigger-keys="[]"
                >
                  <button
                    type="button"
                    class="run-flow-toggle"
                    :aria-pressed="paneFocus === 'ledger'"
                    :aria-label="
                      paneFocus === 'ledger'
                        ? t('monitor.restoreSplitView')
                        : t('monitor.maximizeLedger')
                    "
                    @click="toggleLedgerFocus"
                  >
                    <Minimize2 v-if="paneFocus === 'ledger'" :size="14" aria-hidden="true" />
                    <Maximize2 v-else :size="14" aria-hidden="true" />
                  </button>
                </el-tooltip>
              </div>
            </div>

            <Transition v-if="!ledgerCollapsed" name="run-tab-fade" mode="out-in">
              <!-- Tab 1: 作业分片（满高无内卡嵌套） -->
              <div
                v-if="activeTab === 'partitions'"
                key="partitions"
                class="run-ledger-body run-ledger-body--flush"
              >
                <PartitionView
                  embedded
                  :job-instance-id="instanceId"
                  :status-filter="partitionStatusFilter"
                />
              </div>

              <!-- Tab 2: 心跳进度（满宽表头节奏，与分片/最近运行视觉统一） -->
              <div
                v-else-if="activeTab === 'heartbeat'"
                key="heartbeat"
                class="run-ledger-body run-ledger-body--flush"
              >
                <div v-if="taskOptions.length === 0" class="hb-empty">
                  <EmptyState
                    :description="t('jobInstanceDetail.heartbeatNoTasks')"
                    :image-size="60"
                  />
                </div>
                <div v-else class="hb-wrap">
                  <div v-if="taskOptions.length > 1" class="hb-picker">
                    <label class="hb-picker__label" for="heartbeat-task-picker">
                      {{ t('jobInstanceDetail.heartbeatPickStep') }}
                    </label>
                    <el-select
                      id="heartbeat-task-picker"
                      v-model="selectedTaskId"
                      size="small"
                      class="hb-picker__select"
                    >
                      <el-option
                        v-for="opt in taskOptions"
                        :key="opt.taskId"
                        :label="opt.label"
                        :value="opt.taskId"
                      />
                    </el-select>
                  </div>
                  <HeartbeatProgressPanel v-if="selectedTaskId" :task-id="selectedTaskId" />
                </div>
              </div>

              <!-- Tab 3: 参数与结果（满宽双栏切分，面向业务用户的中文结构化摘要） -->
              <div
                v-else-if="activeTab === 'payload'"
                key="payload"
                class="run-ledger-body run-ledger-body--flush"
              >
                <JobRunPayloadPanel :params="row.paramsSnapshot" :result="row.resultSummary" />
              </div>

              <!-- Tab 4: 最近运行对比 -->
              <div
                v-else-if="activeTab === 'recent'"
                key="recent"
                class="run-ledger-body run-ledger-body--flush"
              >
                <div class="run-ledger-table-scroll">
                  <el-table
                    v-loading="recentLoading"
                    :data="recentRows"
                    height="100%"
                    size="small"
                    empty-text="—"
                    stripe
                    class="console-table detail-table"
                  >
                    <el-table-column :label="t('monitor.detailMetricInstanceNo')" min-width="200">
                      <template #default="{ row: r }">
                        <router-link class="cell-link" :to="`/monitor/job-instances/${r.id}`">
                          {{ r.instanceNo }}
                        </router-link>
                        <el-tag
                          v-if="r.id === row?.id"
                          size="small"
                          effect="plain"
                          class="recent-self-tag"
                        >
                          {{ t('monitor.detailRecentSelf') }}
                        </el-tag>
                      </template>
                    </el-table-column>
                    <el-table-column
                      prop="bizDate"
                      :label="t('monitor.detailMetricBizDate')"
                      width="116"
                    />
                    <el-table-column :label="t('monitor.detailMetricStatus')" width="118">
                      <template #default="{ row: r }">
                        <StatusTag :value="String(r.instanceStatus ?? '')" category="instance" />
                      </template>
                    </el-table-column>
                    <el-table-column :label="t('monitor.detailStarted')" min-width="160">
                      <template #default="{ row: r }">{{ fmtDatetime(r.startedAt) }}</template>
                    </el-table-column>
                    <el-table-column
                      :label="t('jobInstanceList.colDuration')"
                      width="92"
                      align="right"
                    >
                      <template #default="{ row: r }">{{
                        recentDuration(asInstanceRow(r))
                      }}</template>
                    </el-table-column>
                  </el-table>
                </div>
              </div>

              <!-- Tab 5: 运行诊断分析（仅异常/失败/SLA 违约态展示，全宽舒展） -->
              <div
                v-else-if="activeTab === 'diagnosis' && showDiagnosisTab"
                key="diagnosis"
                class="run-ledger-body"
              >
                <JobInstanceDiagnosisPanel
                  flat
                  :instance-id="instanceId"
                  :tenant-id="tenant.tenantId"
                  :instance-status="row.instanceStatus"
                />
              </div>
            </Transition>
          </section>
        </div>

        <!-- 右侧常驻属性栏（与左列 100% 等高齐底，支持顶栏一键折叠） -->
        <JobRunProfileRail
          v-if="!railCollapsed"
          :row="row"
          :duration-label="instanceDurationLabel"
          :parent-workflow-run-id="effectiveWorkflowRunId"
          :parent-node-code="effectiveNodeCode"
          hide-parent-workflow
          :lineage-link="lineageLink"
          :can-open-batch-days="canOpenPath('/scheduler/batch-days')"
          :from-path="route.fullPath"
          :fallback-trigger-type="overviewSummary.triggerType"
          @copy="copyIdentifier"
        />
      </div>
    </div>

    <SectionCard v-else-if="loading">
      <el-skeleton :rows="8" animated />
    </SectionCard>

    <SectionCard v-else>
      <EmptyState :description="t('monitor.detailEmpty')" />
    </SectionCard>
  </PageContainer>
</template>

<script setup lang="ts">
  import '@/styles/monitor-run-detail.css'
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { useLocalBooleanPreference } from '@/composables/useLocalPreference'
  import JobRunProfileRail from './components/JobRunProfileRail.vue'
  import JobRunPayloadPanel from './components/JobRunPayloadPanel.vue'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { useJobInstanceActions } from './composables/useJobInstanceActions'
  import { buildJobOverviewSummary } from './jobOverviewSummary'
  import {
    buildParentWorkflowRunLocation,
    extractJobInstanceWorkflowProvenance,
  } from './jobInstanceProvenance'
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { fmtDatetime, fmtDuration } from '@/utils/datetime'
  import { useRoute, useRouter } from 'vue-router'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { ElMessage } from 'element-plus'
  import {
    Copy,
    FileText,
    Maximize2,
    Minimize2,
    PanelRightClose,
    PanelRightOpen,
    RefreshCw as Refresh,
    Workflow,
  } from '@lucide/vue'
  import { copyText } from '@/utils/clipboard'
  import { useRefreshAction } from '@/composables/useRefreshAction'
  import { usePermission } from '@/composables/usePermission'
  import { runLifecycleAction } from '@/utils/runControls'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { instanceApi } from '@/api/instance'
  import { canCancelInstance, canTerminateInstance } from '@/utils/instanceAction'
  import JobExecutionPanel from '@/components/job/JobExecutionPanel.vue'
  import JobInstanceDiagnosisPanel from '@/components/diagnosis/JobInstanceDiagnosisPanel.vue'
  import type { JobExecutionProgress } from '@/api/jobProgress'
  import type { DeepReadonly } from 'vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { completeTaskPhaseForCurrentPath, currentTaskPath } from '@/utils/taskPerformance'
  import { useAuthStore } from '@/stores/auth'
  import { TERMINAL_INSTANCE_STATUSES } from './jobInstanceBulk'
  import { jobLineageEvidenceLink } from '@/utils/lineageLinks'
  import PageContainer from '@/components/common/PageContainer.vue'
  import AiTroubleshootButton from '@/components/ai/AiTroubleshootButton.vue'
  import { shouldShowAiTroubleshootForStatus } from '@/utils/aiTroubleshootEligibility'
  import SectionCard from '@/components/common/SectionCard.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import HeartbeatProgressPanel from '@/components/heartbeat/HeartbeatProgressPanel.vue'
  import PartitionView from './PartitionView.vue'
  import type {
    ConsoleJobInstanceResponse,
    ConsoleJobStepInstanceResponse,
  } from '@/types/console-api'

  const { t } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel()
  const refresh = useRefreshAction()
  const route = useRoute()
  const router = useRouter()
  const { canOpenPath } = useRouteAccess()
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const railCollapsed = useLocalBooleanPreference(STORAGE_KEYS.monitorDetailRailCollapsed, false)

  const mainScope = useTenantRequestScope()
  const stepsScope = useTenantRequestScope()
  const recentScope = useTenantRequestScope()

  const { canWriteSystem } = usePermission()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()

  const loading = ref(false)
  const row = ref<ConsoleJobInstanceResponse | null>(null)

  const lineageLink = computed(() => jobLineageEvidenceLink(row.value?.jobCode, row.value?.bizDate))
  const lifecycleAction = computed(() =>
    runLifecycleAction(row.value?.instanceStatus, canWriteSystem.value),
  )

  const TERMINAL_STATUSES = TERMINAL_INSTANCE_STATUSES
  const isTerminal = computed(() => TERMINAL_STATUSES.includes(row.value?.instanceStatus ?? ''))
  const RETRY_FAILED_PARTITION_STATUSES = ['FAILED', 'PARTIAL_FAILED', 'ERROR']
  const canRetryFailedPartitions = computed(() =>
    RETRY_FAILED_PARTITION_STATUSES.includes(row.value?.instanceStatus ?? ''),
  )

  type DetailTab = 'partitions' | 'heartbeat' | 'payload' | 'recent' | 'diagnosis'
  const VALID_DETAIL_TABS: readonly DetailTab[] = [
    'partitions',
    'heartbeat',
    'payload',
    'recent',
    'diagnosis',
  ]

  const parentWorkflowRunId = ref<number | null>(null)
  const parentNodeCode = ref<string | null>(null)
  const queryWorkflowRunId = computed<number | null>(() => {
    const raw = route.query.fromWorkflowRunId ?? route.query.workflowRunId
    const first = Array.isArray(raw) ? raw[0] : raw
    const parsed = Number(first)
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
  })
  const queryNodeCode = computed<string | null>(() => {
    const raw = route.query.fromNodeCode ?? route.query.nodeCode
    const first = Array.isArray(raw) ? raw[0] : raw
    const trimmed = typeof first === 'string' ? first.trim() : ''
    return trimmed || null
  })
  const snapshotProvenance = computed(() => extractJobInstanceWorkflowProvenance(row.value))
  const effectiveWorkflowRunId = computed<number | null>(
    () =>
      parentWorkflowRunId.value ??
      queryWorkflowRunId.value ??
      snapshotProvenance.value.workflowRunId,
  )
  const effectiveNodeCode = computed<string | null>(
    () => parentNodeCode.value ?? queryNodeCode.value ?? snapshotProvenance.value.nodeCode,
  )

  function openParentWorkflow() {
    if (!effectiveWorkflowRunId.value) return
    void router.push(
      buildParentWorkflowRunLocation(effectiveWorkflowRunId.value, effectiveNodeCode.value),
    )
  }

  const hasPrimaryActions = computed(() => {
    const r = row.value
    if (!r) return false
    return Boolean(
      (canWriteSystem.value && isTerminal.value) ||
      lifecycleAction.value ||
      (canWriteSystem.value && canCancelInstance(r.instanceStatus)) ||
      (canWriteSystem.value && canTerminateInstance(r.instanceStatus)) ||
      showDiagnosisTab.value,
    )
  })

  const overviewSummary = computed(() =>
    buildJobOverviewSummary({
      resultSummary: row.value?.resultSummary,
      paramsSnapshot: row.value?.paramsSnapshot,
      failureClass: row.value?.failureClass,
    }),
  )

  const showDiagnosisTab = computed(
    () =>
      Boolean(row.value) &&
      shouldShowAiTroubleshootForStatus(row.value?.instanceStatus, {
        slaBreached: Boolean(row.value?.slaAlertedAt),
      }),
  )

  function resolveDetailTab(value: unknown): DetailTab {
    return VALID_DETAIL_TABS.includes(value as DetailTab) ? (value as DetailTab) : 'partitions'
  }

  const activeTab = ref<DetailTab>(resolveDetailTab(route.query.tab))
  const partitionStatusFilter = ref('')
  const hasJobFlowGraph = ref(false)
  const paneFocus = ref<'split' | 'canvas' | 'ledger'>('split')
  const flowCollapsed = computed(() => paneFocus.value === 'ledger')
  const ledgerCollapsed = computed(() => paneFocus.value === 'canvas')

  function onHasJobFlowGraph(available: boolean) {
    hasJobFlowGraph.value = available
    if (!available) paneFocus.value = 'split'
  }

  function toggleCanvasFocus() {
    paneFocus.value = paneFocus.value === 'canvas' ? 'split' : 'canvas'
  }

  function toggleLedgerFocus() {
    paneFocus.value = paneFocus.value === 'ledger' ? 'split' : 'ledger'
  }

  function selectDetailTab(tab: DetailTab) {
    activeTab.value = tab
    if (paneFocus.value === 'canvas') paneFocus.value = 'split'
  }

  function asInstanceRow(value: unknown): ConsoleJobInstanceResponse {
    return value as ConsoleJobInstanceResponse
  }

  function recentDuration(item: ConsoleJobInstanceResponse): string {
    const start = item.startedAt ? Date.parse(item.startedAt) : NaN
    const end = item.finishedAt ? Date.parse(item.finishedAt) : NaN
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return '—'
    return fmtDuration(end - start)
  }

  function openExecLogs() {
    const traceId = row.value?.traceId
    void router.push({
      path: '/observability/queries',
      query: { tab: 'executionLogs', ...(traceId ? { traceId } : {}) },
    })
  }

  const stepsLoading = ref(false)
  const stepsRows = ref<ConsoleJobStepInstanceResponse[]>([])
  const stepsLoaded = ref(false)
  const recentLoading = ref(false)
  const recentRows = ref<ConsoleJobInstanceResponse[]>([])
  const recentLoaded = ref(false)

  const taskOptions = computed(() =>
    stepsRows.value
      .filter((s) => typeof s.jobTaskId === 'number' && s.jobTaskId > 0)
      .map((s) => ({
        taskId: s.jobTaskId as number,
        label: `${s.stepCode} · #${s.jobTaskId} · ${resolveEnumLabel('instanceStatus', s.stepStatus)}`,
        status: s.stepStatus,
      })),
  )

  const selectedTaskId = ref<number | undefined>(undefined)

  watch(
    taskOptions,
    (opts) => {
      if (selectedTaskId.value && opts.some((o) => o.taskId === selectedTaskId.value)) return
      if (opts.length === 0) {
        selectedTaskId.value = undefined
        return
      }
      const running = opts.find((o) => o.status === 'RUNNING')
      selectedTaskId.value = running?.taskId ?? opts[opts.length - 1].taskId
    },
    { immediate: true },
  )

  watch(activeTab, async (tab) => {
    if (tab === 'heartbeat' && !stepsLoaded.value && !stepsLoading.value) {
      await loadSteps()
    }
  })

  async function loadSteps() {
    if (!row.value || !Number.isFinite(instanceId.value)) return
    const scope = stepsScope.begin()
    const targetId = instanceId.value
    const isCurrent = () => stepsScope.isCurrent(scope) && instanceId.value === targetId
    stepsLoading.value = true
    try {
      const result = await instanceApi.partitions(targetId, scope.tenantId)
      if (!isCurrent()) return
      stepsRows.value = result
      stepsLoaded.value = true
    } catch {
      if (!isCurrent()) return
      stepsRows.value = []
    } finally {
      if (isCurrent()) stepsLoading.value = false
    }
  }

  async function loadRecent() {
    if (!row.value?.jobCode) return
    const scope = recentScope.begin()
    const targetId = instanceId.value
    const jobCode = row.value.jobCode
    const isCurrent = () => recentScope.isCurrent(scope) && instanceId.value === targetId
    recentLoading.value = true
    try {
      const page = await instanceApi.list({
        tenantId: scope.tenantId,
        exactJobCode: jobCode,
        page: 1,
        pageSize: 10,
      })
      if (!isCurrent()) return
      recentRows.value = page.records ?? []
      recentLoaded.value = true
    } catch {
      if (isCurrent()) recentRows.value = []
    } finally {
      if (isCurrent()) recentLoading.value = false
    }
  }

  watch(
    () => route.query.tab,
    (tab) => {
      const next = resolveDetailTab(tab)
      if (next !== activeTab.value) activeTab.value = next
    },
  )

  watch(activeTab, (tab) => {
    if (tab === 'recent' && !recentLoaded.value) void loadRecent()
    if (route.query.tab !== tab && !(tab === 'partitions' && !route.query.tab)) {
      void router.replace({
        query: { ...route.query, tab: tab === 'partitions' ? undefined : tab },
      })
    }
  })

  const instanceId = computed(() => {
    if (route.path && !route.path.startsWith('/monitor/job-instances/')) return 0
    return Number(route.params.id)
  })

  let loadSequence = 0
  let progressRevision = 0
  function acceptExecutionProgress(data: DeepReadonly<JobExecutionProgress>) {
    if (data.tenantId !== tenant.tenantId || data.jobInstanceId !== instanceId.value) return
    progressRevision++
    parentWorkflowRunId.value = data.workflowRunId ?? null
    parentNodeCode.value = data.nodeCode ?? null
    const current = row.value
    if (current && current.id === data.jobInstanceId) {
      row.value = {
        ...current,
        instanceStatus: data.instanceStatus,
        startedAt: data.startedAt ?? '',
        finishedAt: data.finishedAt ?? '',
      }
    }
  }

  let activeLoadKey: string | null = null
  let activeLoadPromise: Promise<void> | null = null

  async function load(): Promise<void> {
    if (!Number.isFinite(instanceId.value) || !tenant.tenantId) return
    const loadKey = `${tenant.tenantId}:${instanceId.value}`
    if (activeLoadKey === loadKey && activeLoadPromise) return activeLoadPromise

    const taskPath = currentTaskPath()
    const sequence = ++loadSequence
    const scope = mainScope.begin()
    const revision = progressRevision
    const current = () =>
      mainScope.isCurrent(scope) &&
      sequence === loadSequence &&
      loadKey === `${tenant.tenantId}:${instanceId.value}`

    const request = (async () => {
      loading.value = true
      try {
        const result = await instanceApi.detail(instanceId.value, tenant.tenantId)
        if (current()) {
          row.value =
            revision === progressRevision || !row.value
              ? result
              : {
                  ...result,
                  instanceStatus: row.value.instanceStatus,
                  startedAt: row.value.startedAt,
                  finishedAt: row.value.finishedAt,
                }
          completeTaskPhaseForCurrentPath('detail-actionable', 'success', taskPath)
          if (!stepsLoaded.value && !stepsLoading.value) void loadSteps()
        }
      } catch {
        if (current()) {
          completeTaskPhaseForCurrentPath('detail-actionable', 'failure', taskPath)
          row.value = null
        }
      } finally {
        if (current()) loading.value = false
        if (activeLoadKey === loadKey) {
          activeLoadKey = null
          activeLoadPromise = null
        }
      }
    })()
    activeLoadKey = loadKey
    activeLoadPromise = request
    return request
  }

  function goSteps() {
    activeTab.value = 'partitions'
  }

  const instanceDurationLabel = computed(() => {
    const start = row.value?.startedAt ? Date.parse(row.value.startedAt) : NaN
    if (!Number.isFinite(start)) return ''
    const end = row.value?.finishedAt ? Date.parse(row.value.finishedAt) : Date.now()
    if (!Number.isFinite(end) || end < start) return ''
    return fmtDuration(end - start)
  })

  async function copyIdentifier(value: string) {
    if (!value) return
    const ok = await copyText(value)
    if (ok) ElMessage.success(t('common.copied'))
  }

  const {
    rerunLoading,
    cancelLoading,
    lifecycleLoading,
    terminateLoading,
    retryFailedPartitionsLoading,
    resetActionState,
    copyInstanceSummary,
    confirmRerun,
    confirmRetryFailedPartitions,
    changeLifecycle,
    confirmCancel,
    confirmTerminate,
  } = useJobInstanceActions({
    t,
    router,
    tenantId: () => tenant.tenantId,
    operatorKey: () => auth.userInfo?.username ?? auth.userInfo?.userId,
    instanceId,
    row,
    isTerminal,
    canRetryFailedPartitions,
    canWriteSystem,
    lifecycleAction,
    ensureWriteAvailable,
    reloadAll: load,
    reloadSteps: loadSteps,
  })

  function reloadInstanceScope() {
    const targetTenantId = tenant.tenantId
    const targetInstanceId = instanceId.value
    row.value = null
    progressRevision = 0
    stepsLoaded.value = false
    recentLoaded.value = false
    stepsRows.value = []
    recentRows.value = []
    load()
      .then(() => {
        if (tenant.tenantId !== targetTenantId || instanceId.value !== targetInstanceId) return
        if (activeTab.value === 'recent') void loadRecent()
      })
      .catch(() => {
        /* 已在 load() 内 toast 提示 */
      })
  }

  watch(
    [instanceId, () => tenant.tenantId],
    () => {
      loadSequence += 1
      mainScope.begin()
      stepsScope.begin()
      recentScope.begin()
      resetActionState()
      activeLoadKey = null
      activeLoadPromise = null
      row.value = null
      parentWorkflowRunId.value = null
      parentNodeCode.value = null
      activeTab.value = resolveDetailTab(route.query.tab)
      partitionStatusFilter.value = ''
      hasJobFlowGraph.value = false
      paneFocus.value = 'split'
      stepsRows.value = []
      recentRows.value = []
      stepsLoaded.value = false
      recentLoaded.value = false
      loading.value = false
      stepsLoading.value = false
      recentLoading.value = false
    },
    { flush: 'sync' },
  )
  watch(instanceId, reloadInstanceScope)
  useTenantReload(reloadInstanceScope)

  function onKey(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const tgt = e.target as HTMLElement | null
    if (tgt) {
      const tag = tgt.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tgt.isContentEditable) return
    }
    if (e.key === 'r' || e.key === 'R') {
      if (row.value?.instanceStatus === 'FAILED') {
        e.preventDefault()
        void confirmRerun()
      }
    } else if (e.key === 'l' || e.key === 'L') {
      e.preventDefault()
      openExecLogs()
    } else if (e.key === 's' || e.key === 'S') {
      e.preventDefault()
      goSteps()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      router.back()
    }
  }
  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped src="./JobInstanceDetail.css"></style>
