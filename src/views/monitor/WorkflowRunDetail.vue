<template>
  <PageContainer fit>
    <div class="run-detail-shell">
      <!-- 顶栏：单行标题动作 + 精简内联概览带（不再占右侧 300px 窄栏，把全部横向空间留给工作流 DAG 与节点表） -->
      <header class="run-topbar" aria-live="polite">
        <div class="run-topbar__main">
          <div class="run-topbar__left">
            <div class="monitor-hero__title-row">
              <h1 class="run-topbar__title">{{ t('monitor.runDetailTitle') }}</h1>
              <button
                type="button"
                class="run-topbar__id-chip run-topbar__id-chip--btn"
                :title="t('common.copy')"
                :aria-label="`${t('common.copy')} #${run?.id ?? runId}`"
                @click="copyIdentifier(String(run?.id ?? runId))"
              >
                #{{ run?.id ?? runId }}
              </button>
              <StatusTag v-if="run" :value="run.runStatus" category="workflow" />
              <WorkflowRunOwnershipBadges :run="run" :definition="runDefinition" />
            </div>
          </div>

          <div class="run-topbar__actions">
            <el-button
              v-if="lifecycleAction"
              type="warning"
              :disabled="writesFrozen"
              :loading="actionLoading"
              @click="changeLifecycle"
            >
              {{ t(`runControl.${lifecycleAction}`) }}
            </el-button>
            <el-button
              v-if="canWriteSystem && canReplayWholeWorkflowRun(run?.runStatus)"
              type="primary"
              :icon="RotateCcw"
              :disabled="writesFrozen"
              :loading="wholeReplayLoading"
              @click="confirmReplayWholeWorkflow"
            >
              {{ t('monitor.replayWholeWorkflowButton') }}
            </el-button>
            <el-button
              v-if="canCancelWorkflowExecution(run?.runStatus, canWriteSystem)"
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
              type="danger"
              :icon="Ban"
              :disabled="writesFrozen"
              :loading="actionLoading"
              @click="confirmTerminate"
            >
              {{ t('monitor.runDetailTerminate') }}
            </el-button>
            <AiTroubleshootButton
              v-if="run && showWorkflowDiagnosisTab"
              object-type="WORKFLOW_RUN"
              :object-id="run.id"
              page-type="workflow-run"
              :label="t('aiDiag.evWorkflowRun', { id: run.id })"
              :prompt="t('aiChat.starterWfWhyPromptWithId', { id: run.id })"
            />
            <span
              v-if="
                lifecycleAction ||
                (canWriteSystem && canReplayWholeWorkflowRun(run?.runStatus)) ||
                canCancelWorkflowExecution(run?.runStatus, canWriteSystem) ||
                canTerminateWorkflowExecution(run?.runStatus, canWriteSystem) ||
                (run && showWorkflowDiagnosisTab)
              "
              class="run-topbar__action-sep"
              aria-hidden="true"
            />
            <el-tooltip
              v-if="run"
              :content="t('monitor.copyTroubleshootSummary')"
              placement="bottom"
              :trigger-keys="[]"
            >
              <el-button
                class="run-topbar__icon-btn"
                :icon="Copy"
                :aria-label="t('monitor.copyTroubleshootSummary')"
                @click="copyRunSummary"
              />
            </el-tooltip>
            <el-tooltip
              :content="t('monitor.runDetailRefresh')"
              placement="bottom-end"
              :trigger-keys="[]"
            >
              <el-button
                class="run-topbar__icon-btn"
                :icon="Refresh"
                :loading="loading || refresh.loading.value"
                :aria-label="t('monitor.runDetailRefresh')"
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
                :aria-pressed="!railCollapsed"
                :aria-label="
                  railCollapsed ? t('monitor.expandProfileRail') : t('monitor.collapseProfileRail')
                "
                @click="railCollapsed = !railCollapsed"
              />
            </el-tooltip>
          </div>
        </div>

        <!-- 运行脉搏带（对齐 /ops/summary?tab=daily 环形完成率 + 细竖线指标分格） -->
        <div v-if="run" class="run-pulse-strip">
          <div class="run-pulse-strip__metrics">
            <div v-if="nodeStatusSummary.total > 0" class="run-pulse-cell">
              <div class="run-pulse-ring" aria-hidden="true">
                <svg viewBox="0 0 36 36" class="run-pulse-ring__svg">
                  <circle class="run-pulse-ring__track" cx="18" cy="18" r="14" />
                  <circle
                    class="run-pulse-ring__arc"
                    :class="workflowRingToneClass"
                    cx="18"
                    cy="18"
                    r="14"
                    :stroke-dasharray="workflowRingDash"
                  />
                </svg>
                <span class="run-pulse-ring__val">{{ workflowCompletionPct }}%</span>
              </div>
              <div class="run-pulse-cell__copy">
                <span class="run-pulse-cell__label">{{ t('monitor.profileSuccessNodes') }}</span>
                <span class="run-pulse-cell__val run-pulse-cell__val--mono">
                  {{ nodeStatusSummary.success }} / {{ nodeStatusSummary.total }}
                </span>
              </div>
            </div>

            <div class="run-pulse-cell">
              <div class="run-pulse-cell__copy">
                <span class="run-pulse-cell__label">{{ t('monitor.runDetailDefId') }}</span>
                <button
                  v-if="run.workflowDefinitionId"
                  type="button"
                  class="wf-job-link"
                  @click="openDag"
                >
                  #{{ run.workflowDefinitionId
                  }}<template v-if="latestProgress?.workflowVersion != null">
                    · v{{ latestProgress.workflowVersion }}</template
                  >
                </button>
                <span v-else class="run-pulse-cell__val">—</span>
              </div>
            </div>

            <div class="run-pulse-cell">
              <div class="run-pulse-cell__copy">
                <span class="run-pulse-cell__label">{{ t('monitor.runDetailBizDate') }}</span>
                <span class="run-pulse-cell__val run-pulse-cell__val--mono">{{
                  run.bizDate || '—'
                }}</span>
              </div>
            </div>

            <div class="run-pulse-cell">
              <div class="run-pulse-cell__copy">
                <span class="run-pulse-cell__label">{{ t('monitor.profileTotalDuration') }}</span>
                <span class="run-pulse-cell__val run-pulse-cell__val--mono">{{
                  runDurationLabel
                }}</span>
              </div>
            </div>

            <div v-if="currentExecutionNodes.length > 0" class="run-pulse-cell">
              <div class="run-pulse-cell__copy">
                <span class="run-pulse-cell__label">{{ t('monitor.runDetailCurrentNode') }}</span>
                <span
                  data-testid="workflow-progress-focus"
                  class="run-pulse-cell__val run-pulse-cell__val--mono"
                  >{{ currentExecutionNodes.join(', ') }}</span
                >
              </div>
            </div>

            <div class="run-pulse-cell run-pulse-cell--last-metric">
              <div class="run-pulse-cell__copy">
                <span class="run-pulse-cell__label">{{ t('monitor.runDetailFinished') }}</span>
                <span class="run-pulse-cell__val run-pulse-cell__val--mono">
                  <DatetimeText data-testid="workflow-finished-at" :value="run.finishedAt" />
                </span>
              </div>
            </div>

            <div v-if="run.traceId" class="run-pulse-cell run-pulse-cell--trace">
              <div class="run-pulse-cell__copy">
                <span class="run-pulse-cell__label">{{ t('monitor.runDetailTrace') }}</span>
                <div class="run-pulse-cell__trace-wrap">
                  <router-link
                    class="cell-link run-pulse-cell__val run-pulse-cell__val--mono run-pulse-cell__trace-text"
                    :to="`/observability/trace?traceId=${run.traceId}`"
                    :title="run.traceId"
                    >{{ run.traceId }}</router-link
                  >
                  <button
                    type="button"
                    class="run-profile-kv__copy"
                    :title="t('common.copy')"
                    :aria-label="t('common.copy')"
                    @click="copyIdentifier(run.traceId)"
                  >
                    <Copy :size="12" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div
          v-if="isPreInstanceRun"
          class="run-alert-strip run-alert-strip--attached is-warning"
          role="status"
        >
          <div class="run-alert-strip__body">
            <span class="run-alert-strip__code">{{ t('monitor.runNoJobInstanceYet') }}</span>
            <span class="run-alert-strip__text">{{ t('monitor.preInstanceRunHint') }}</span>
          </div>
        </div>
      </header>

      <div class="run-full-body">
        <!-- 中部 100% 满宽：工作流执行情况 DAG（支持最大化/还原分屏） -->
        <div class="run-flow-slot" :class="{ 'is-expanded': ledgerCollapsed && !dagCollapsed }">
          <section class="run-flow-card">
            <div class="run-flow-card__head">
              <h2 class="run-flow-card__title">{{ t('monitor.runDependGraphTitle') }}</h2>
              <div class="run-flow-card__actions">
                <el-button
                  v-if="failedNodes.length > 0"
                  size="small"
                  type="danger"
                  plain
                  :icon="LocateFixed"
                  @click="focusNextFailedNode"
                >
                  {{
                    failedNodes.length > 1
                      ? t('monitor.nextFailedNode')
                      : t('monitor.focusFailedNode')
                  }}
                </el-button>
                <el-tooltip
                  :content="
                    ledgerCollapsed ? t('monitor.restoreSplitView') : t('monitor.maximizeCanvas')
                  "
                  placement="left"
                  :trigger-keys="[]"
                >
                  <button
                    type="button"
                    class="run-flow-toggle"
                    :aria-pressed="ledgerCollapsed"
                    :aria-label="
                      ledgerCollapsed ? t('monitor.restoreSplitView') : t('monitor.maximizeCanvas')
                    "
                    @click="toggleCanvasFocus"
                  >
                    <Minimize2 v-if="ledgerCollapsed" :size="14" aria-hidden="true" />
                    <Maximize2 v-else :size="14" aria-hidden="true" />
                  </button>
                </el-tooltip>
              </div>
            </div>
            <WorkflowExecutionPanel
              v-show="!dagCollapsed"
              embedded
              :run-id="runId"
              :show-node-table="false"
              :selected-node="selectedNodeCode"
              @update:selected-node="onCanvasSelectNode"
              @snapshot="onExecutionSnapshot"
            />
          </section>
        </div>

        <!-- 底部左右独立双白卡（对齐 JobInstanceDetail：左节点列表/耗时分布卡 + 10px 间隙 + 右侧独立节点运行概览卡） -->
        <div
          class="wf-bottom-workspace"
          :class="{
            'is-collapsed': ledgerCollapsed,
            'is-rail-hidden': ledgerCollapsed || railCollapsed || activeTab === 'diagnosis',
          }"
        >
          <section
            class="run-ledger-card"
            :class="{ 'is-collapsed': ledgerCollapsed }"
            :aria-label="t('monitor.nodeRunsHeader')"
          >
            <div class="run-ledger-header">
              <div class="run-ledger-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  class="run-ledger-tab"
                  :class="{ 'is-active': activeTab === 'nodes' }"
                  :aria-selected="activeTab === 'nodes'"
                  @click="selectWorkflowTab('nodes')"
                >
                  <span>{{ t('monitor.nodeRunsHeader') }}</span>
                  <span v-if="nodeTotal > 0" class="run-ledger-tab__count">{{ nodeTotal }}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  class="run-ledger-tab"
                  :class="{ 'is-active': activeTab === 'gantt' }"
                  :aria-selected="activeTab === 'gantt'"
                  @click="selectWorkflowTab('gantt')"
                >
                  <span>{{ t('monitor.detailTabTimeline') }}</span>
                </button>
                <button
                  v-if="showWorkflowDiagnosisTab"
                  type="button"
                  role="tab"
                  class="run-ledger-tab"
                  :class="{ 'is-active': activeTab === 'diagnosis' }"
                  :aria-selected="activeTab === 'diagnosis'"
                  @click="selectWorkflowTab('diagnosis')"
                >
                  <span class="run-ledger-tab__dot" aria-hidden="true" />
                  <span>{{ t('aiDiag.harness.title') }}</span>
                </button>
              </div>

              <div class="run-ledger-header__right">
                <!-- 节点搜索 + 状态筛选（与 Tab 同行，零额外高度占用，支持数十上百节点快速检索） -->
                <div
                  v-if="!ledgerCollapsed && activeTab === 'nodes'"
                  class="run-ledger-tools wf-node-tools"
                >
                  <el-input
                    v-model="nodeSearchDraft"
                    size="small"
                    clearable
                    :prefix-icon="Search"
                    :placeholder="t('monitor.nodeFilterCodePlaceholder')"
                    class="wf-node-search"
                    @keyup.enter="applyNodeSearch"
                    @clear="applyNodeSearch"
                  />
                  <div
                    class="run-seg-filter"
                    role="group"
                    :aria-label="t('monitor.nodeFilterStatusLabel')"
                  >
                    <button
                      type="button"
                      class="run-seg-filter__btn"
                      :class="{ 'is-active': nodeFilterApplied.nodeStatus === '' }"
                      @click="selectNodeStatusFilter('')"
                    >
                      <span>{{ t('monitor.filterAll') }}</span>
                    </button>
                    <button
                      type="button"
                      class="run-seg-filter__btn"
                      :class="{ 'is-active': nodeFilterApplied.nodeStatus === 'FAILED' }"
                      @click="selectNodeStatusFilter('FAILED')"
                    >
                      <span>{{ t('monitor.filterFailed') }}</span>
                      <span v-if="nodeStatusSummary.failed > 0" class="run-seg-filter__count">{{
                        nodeStatusSummary.failed
                      }}</span>
                    </button>
                    <button
                      type="button"
                      class="run-seg-filter__btn"
                      :class="{ 'is-active': nodeFilterApplied.nodeStatus === 'SUCCESS' }"
                      @click="selectNodeStatusFilter('SUCCESS')"
                    >
                      <span>{{ t('monitor.filterSuccess') }}</span>
                    </button>
                    <button
                      type="button"
                      class="run-seg-filter__btn"
                      :class="{ 'is-active': nodeFilterApplied.nodeStatus === 'SKIPPED' }"
                      @click="selectNodeStatusFilter('SKIPPED')"
                    >
                      <span>{{ t('monitor.filterSkipped') }}</span>
                    </button>
                  </div>
                </div>
                <el-tooltip
                  :content="
                    dagCollapsed ? t('monitor.restoreSplitView') : t('monitor.maximizeLedger')
                  "
                  placement="left"
                  :trigger-keys="[]"
                >
                  <button
                    type="button"
                    class="run-flow-toggle"
                    :aria-pressed="dagCollapsed"
                    :aria-label="
                      dagCollapsed ? t('monitor.restoreSplitView') : t('monitor.maximizeLedger')
                    "
                    @click="toggleLedgerFocus"
                  >
                    <Minimize2 v-if="dagCollapsed" :size="14" aria-hidden="true" />
                    <Maximize2 v-else :size="14" aria-hidden="true" />
                  </button>
                </el-tooltip>
              </div>
            </div>

            <Transition v-if="!ledgerCollapsed" name="run-tab-fade" mode="out-in">
              <!-- Tab 1: 节点运行记录（左独立白卡列表，点击任意行高亮并同步更新右侧独立节点概览卡与上方 DAG） -->
              <div
                v-if="activeTab === 'nodes'"
                key="nodes"
                class="run-ledger-body run-ledger-body--flush"
              >
                <div class="run-ledger-table-scroll">
                  <el-table
                    v-loading="nodeLoading"
                    :data="visibleNodeRuns"
                    :row-key="nodeRowKey"
                    :row-class-name="nodeRowClassName"
                    :height="isMobile ? undefined : '100%'"
                    size="small"
                    class="console-table wf-nodes-table wf-master-table"
                    :empty-text="t('common.noData')"
                    @row-click="onNodeRowClick"
                  >
                    <el-table-column :label="t('monitor.nodeColCode')" min-width="190">
                      <template #default="{ row: node }">
                        <div class="wf-node-cell" :title="nodeDisplayTitle(asNodeRow(node))">
                          <span class="wf-node-cell__name">{{
                            nodeDisplayTitle(asNodeRow(node))
                          }}</span>
                          <span
                            v-if="nodeDisplayTitle(asNodeRow(node)) !== node.nodeCode"
                            class="wf-node-cell__code"
                          >
                            {{ node.nodeCode }}
                          </span>
                        </div>
                      </template>
                    </el-table-column>
                    <el-table-column :label="t('monitor.nodeColJobInstance')" width="96">
                      <template #default="{ row: node }">
                        <span v-if="node.jobInstanceId" class="wf-dur-cell">
                          #{{ node.jobInstanceId }}
                        </span>
                        <span v-else class="wf-dur-cell">—</span>
                      </template>
                    </el-table-column>
                    <el-table-column :label="t('monitor.nodeColStatus')" width="116">
                      <template #default="{ row: node }">
                        <StatusTag :value="String(node.nodeStatus ?? '')" category="partition" />
                      </template>
                    </el-table-column>
                    <el-table-column
                      v-if="!isMobile"
                      :label="t('monitor.detailStarted')"
                      width="156"
                    >
                      <template #default="{ row: node }">
                        <DatetimeText :value="node.startedAt" />
                      </template>
                    </el-table-column>
                    <el-table-column
                      :label="t('jobInstanceList.colDuration')"
                      width="76"
                      align="right"
                    >
                      <template #default="{ row: node }">
                        <span class="wf-dur-cell">
                          {{ node.durationMs != null ? fmtDuration(node.durationMs) : '—' }}
                        </span>
                      </template>
                    </el-table-column>
                    <el-table-column :label="t('monitor.nodeColError')" min-width="150">
                      <template #default="{ row: node }">
                        <span
                          class="wf-reason-cell"
                          :class="{ 'is-danger': isNodeRowFailed(asNodeRow(node)) }"
                          :title="nodeReasonSummary(asNodeRow(node))"
                        >
                          {{ nodeReasonSummary(asNodeRow(node)) || '—' }}
                        </span>
                      </template>
                    </el-table-column>
                  </el-table>
                </div>

                <TablePagerBar
                  v-if="nodeTotal > 0"
                  :page="nodePage"
                  :page-size="nodePageSize"
                  :page-sizes="[...DEFAULT_PAGE_SIZES]"
                  :total="nodeTotal"
                  @update:page="onNodePageChange"
                  @update:page-size="onNodePageSizeChange"
                />
              </div>

              <!-- Tab 2: 耗时分布（与节点清单完全一致的满宽表头+底栏视觉节奏） -->
              <div
                v-else-if="activeTab === 'gantt'"
                key="gantt"
                class="run-ledger-body run-ledger-body--flush"
              >
                <WorkflowNodesGantt
                  :nodes="visibleNodeRuns"
                  :node-names="nodeDisplayNameMap"
                  :selected-node-code="selectedNodeCode"
                  @select-node="onCanvasSelectNode"
                />
              </div>

              <!-- Tab 3: 运行诊断（仅异常态展示，全宽舒展呈现） -->
              <div
                v-else-if="activeTab === 'diagnosis' && showWorkflowDiagnosisTab && run"
                key="diagnosis"
                class="run-ledger-body"
              >
                <JobInstanceDiagnosisPanel
                  flat
                  target-type="WORKFLOW_RUN"
                  :instance-id="run.id"
                  :tenant-id="run.tenantId"
                  :instance-status="run.runStatus"
                />
              </div>
            </Transition>
          </section>

          <!-- 右侧独立白卡：当前选中节点的运行概览（样式 100% 对齐 JobInstanceDetail 右侧栏） -->
          <WorkflowNodeProfileRail
            v-if="!ledgerCollapsed && !railCollapsed && activeTab !== 'diagnosis'"
            :node="activeNode"
            :node-title="activeNode ? nodeDisplayTitle(activeNode) : ''"
            :detail="
              activeNode?.jobInstanceId ? executionDetails[activeNode.jobInstanceId] : undefined
            "
            :can-replay="activeNode ? canReplayNodeRow(activeNode) : false"
            :can-skip="activeNode ? canSkipNodeRow(activeNode) : false"
            :action-disabled="actionPending || writesFrozen"
            :replay-loading="Boolean(activeNode && replayNodeLoadingId === activeNode.id)"
            @retry="loadNodeExecution"
            @open-job="openJobDetail"
            @replay="confirmReplayFailedNode"
            @skip="confirmSkipNode"
          />
        </div>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import '@/styles/monitor-run-detail.css'
  import type { DeepReadonly } from 'vue'
  import type { WorkflowExecutionProgress } from '@/api/workflowRuns'
  import { computed, reactive, ref, shallowRef, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { ElMessage } from 'element-plus'
  import {
    Ban,
    Copy,
    LocateFixed,
    Maximize2,
    Minimize2,
    PanelRightClose,
    PanelRightOpen,
    RefreshCw as Refresh,
    RotateCcw,
    Search,
  } from '@lucide/vue'
  import { useRefreshAction } from '@/composables/useRefreshAction'
  import { useI18n } from 'vue-i18n'
  import { useResponsive } from '@/composables/useResponsive'
  import { instanceApi } from '@/api/instance'
  import { workflowApi } from '@/api/workflow'
  import type { ConsoleJobPartitionResponse } from '@/api/queries/partitions'
  import WorkflowExecutionPanel from '@/components/workflow/WorkflowExecutionPanel.vue'
  import JobInstanceDiagnosisPanel from '@/components/diagnosis/JobInstanceDiagnosisPanel.vue'
  import {
    executionFocusNodeCodes,
    executionNodeDisplayStatus,
  } from '@/utils/workflowExecutionGraph'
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
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { useLocalBooleanPreference } from '@/composables/useLocalPreference'
  import PageContainer from '@/components/common/PageContainer.vue'
  import AiTroubleshootButton from '@/components/ai/AiTroubleshootButton.vue'
  import { shouldShowAiTroubleshootForStatus } from '@/utils/aiTroubleshootEligibility'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZES } from '@/constants/pagination'
  import StatusTag from '@/components/common/StatusTag.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import { fmtDuration } from '@/utils/datetime'
  import { copyText } from '@/utils/clipboard'
  import type {
    ConsoleWorkflowNodeRunResponse,
    ConsoleWorkflowRunResponse,
    ConsoleJobInstanceResponse,
    ConsoleJobStepInstanceResponse,
    WorkflowDefinitionDetailResponse,
  } from '@/types/console-api'
  import { useWorkflowRunActions } from './composables/useWorkflowRunActions'
  import WorkflowNodeProfileRail from './components/WorkflowNodeProfileRail.vue'
  import WorkflowNodesGantt from './components/WorkflowNodesGantt.vue'
  import WorkflowRunOwnershipBadges from './components/WorkflowRunOwnershipBadges.vue'
  import { workflowNodeSkipReasonText } from './workflowNodeSkipReason'
  import { canSkipWorkflowNode } from './canSkipWorkflowNode'
  import { canReplayFailedWorkflowJobNode } from './canReplayFailedWorkflowJobNode'
  import { canReplayWholeWorkflowRun } from './canReplayWholeWorkflowRun'
  import { readQueryText } from '@/utils/queryValue'

  const { t, te } = useI18n({ useScope: 'global' })
  const refresh = useRefreshAction()
  const route = useRoute()
  const router = useRouter()
  const tenant = useTenantStore()
  const { isMobile } = useResponsive()
  const auth = useAuthStore()
  const dagCollapsed = useLocalBooleanPreference(STORAGE_KEYS.workflowRunDagCollapsed, false)

  const mainScope = useTenantRequestScope()
  const nodeScope = useTenantRequestScope()
  const { canWriteSystem } = usePermission()
  const { writesFrozen } = useWriteAvailability()

  const mainLoading = ref(false)
  const nodeLoading = ref(false)
  const loading = computed(() => mainLoading.value || nodeLoading.value)
  const run = ref<ConsoleWorkflowRunResponse | null>(null)
  const runDefinition = ref<WorkflowDefinitionDetailResponse | null>(null)
  const runId = computed(() => Number(route.params.id))
  const isPreInstanceRun = computed(() => {
    if (!run.value || nodeLoading.value || mainLoading.value) return false
    if (run.value.relatedJobInstanceId || nodeTotal.value > 0) return false
    const status = (run.value.runStatus ?? '').toUpperCase()
    return (
      runDefinition.value?.singleJobDefinitionId != null ||
      ['FAILED', 'CANCELLED', 'TERMINATED', 'WAITING', 'CREATED', 'PENDING'].includes(status)
    )
  })

  const lifecycleAction = computed(() =>
    runLifecycleAction(run.value?.runStatus, canWriteSystem.value),
  )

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

  type WfDetailTab = 'nodes' | 'gantt' | 'diagnosis'
  const activeTab = ref<WfDetailTab>('nodes')
  const ledgerCollapsed = ref(false)
  const railCollapsed = ref(false)
  const selectedNodeCode = ref<string | null>(readQueryText(route.query.nodeCode) || null)

  function toggleCanvasFocus() {
    if (ledgerCollapsed.value) {
      ledgerCollapsed.value = false
      dagCollapsed.value = false
      return
    }
    dagCollapsed.value = false
    ledgerCollapsed.value = true
  }

  async function copyIdentifier(value: string) {
    if (!value) return
    const ok = await copyText(value)
    if (ok) ElMessage.success(t('common.copied'))
  }

  function toggleLedgerFocus() {
    if (dagCollapsed.value) {
      dagCollapsed.value = false
      ledgerCollapsed.value = false
      return
    }
    ledgerCollapsed.value = false
    dagCollapsed.value = true
  }

  function selectWorkflowTab(tab: WfDetailTab) {
    activeTab.value = tab
    ledgerCollapsed.value = false
  }

  function asNodeRow(value: unknown): ConsoleWorkflowNodeRunResponse {
    return value as ConsoleWorkflowNodeRunResponse
  }

  function nodeRowKey(node: ConsoleWorkflowNodeRunResponse): string {
    return String(node.id)
  }
  const nodeSearchDraft = ref('')
  const nodePage = ref(1)
  const nodePageSize = ref(DEFAULT_PAGE_SIZE)
  const nodeTotal = ref(0)
  const nodeFilterApplied = reactive({ nodeCode: '', nodeStatus: '' })

  let progressRevision = 0
  let loadSequence = 0
  const latestProgress = shallowRef<DeepReadonly<WorkflowExecutionProgress> | null>(null)

  const currentExecutionNodes = computed(() => {
    const snapshot = latestProgress.value
    if (snapshot?.tenantId === tenant.tenantId && snapshot.workflowRunId === runId.value) {
      return executionFocusNodeCodes(snapshot.nodes)
    }
    return nodeRuns.value
      .filter((n) => {
        const st = (n.nodeStatus ?? '').toUpperCase()
        return (
          !VIRTUAL_WORKFLOW_NODE_TYPES.has((n.nodeType ?? '').toUpperCase()) &&
          (RUNNING_NODE_STATUSES.has(st) || FAILED_NODE_STATUSES.has(st))
        )
      })
      .map((n) => n.nodeCode)
  })

  function onExecutionSnapshot(snapshot: DeepReadonly<WorkflowExecutionProgress>) {
    if (snapshot.tenantId !== tenant.tenantId || snapshot.workflowRunId !== runId.value) return
    latestProgress.value = snapshot
    progressRevision++
    if (run.value?.id === snapshot.workflowRunId) {
      run.value = {
        ...run.value,
        runStatus: snapshot.runStatus,
        startedAt: snapshot.startedAt ?? '',
        finishedAt: snapshot.finishedAt ?? '',
      }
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

  const showWorkflowDiagnosisTab = computed(
    () => Boolean(run.value) && shouldShowAiTroubleshootForStatus(run.value?.runStatus),
  )

  const VIRTUAL_WORKFLOW_NODE_TYPES = new Set(['START', 'END'])
  const FAILED_NODE_STATUSES = new Set(['FAILED', 'PARTIAL_FAILED', 'ERROR'])
  const SUCCESS_NODE_STATUSES = new Set(['SUCCESS', 'COMPLETED', 'SUCCEEDED'])
  const RUNNING_NODE_STATUSES = new Set(['RUNNING', 'EXECUTING', 'WAITING', 'READY', 'PAUSED'])

  const nodeDisplayNameMap = computed<Record<string, string>>(() => {
    const map: Record<string, string> = {}
    for (const gn of latestProgress.value?.nodes ?? []) {
      if (gn.nodeCode && gn.nodeName) map[gn.nodeCode] = gn.nodeName
    }
    return map
  })

  function nodeDisplayTitle(node: ConsoleWorkflowNodeRunResponse): string {
    return nodeDisplayNameMap.value[node.nodeCode] || node.nodeCode
  }

  function isNodeRowFailed(node: ConsoleWorkflowNodeRunResponse): boolean {
    return FAILED_NODE_STATUSES.has((node.nodeStatus ?? '').toUpperCase())
  }

  function nodeReasonSummary(node: ConsoleWorkflowNodeRunResponse): string {
    return [
      node.errorCode ? `[${node.errorCode}]` : '',
      node.errorMessage,
      workflowNodeSkipReasonText(node, t),
    ]
      .filter(Boolean)
      .join(' ')
  }

  function canReplayNodeRow(node: ConsoleWorkflowNodeRunResponse): boolean {
    if (!canWriteSystem.value) return false
    return canReplayFailedWorkflowJobNode(
      run.value?.runStatus,
      node.nodeType,
      node.nodeStatus,
      node.jobInstanceId,
    )
  }

  function canSkipNodeRow(node: ConsoleWorkflowNodeRunResponse): boolean {
    if (!canWriteSystem.value) return false
    return (
      ['RUNNING', 'FAILED'].includes(run.value?.runStatus ?? '') &&
      canSkipWorkflowNode(node.nodeStatus)
    )
  }

  const visibleNodeRuns = computed(() =>
    nodeRuns.value.filter(
      (n) => !VIRTUAL_WORKFLOW_NODE_TYPES.has((n.nodeType ?? '').toUpperCase()),
    ),
  )

  const nodeStatusSummary = computed(() => {
    const graphNodes = (latestProgress.value?.nodes ?? []).filter(
      (n) => !VIRTUAL_WORKFLOW_NODE_TYPES.has((n.nodeType ?? '').toUpperCase()),
    )
    let success = 0
    let failed = 0
    let skipped = 0
    let running = 0
    if (graphNodes.length > 0) {
      for (const gn of graphNodes) {
        const st = executionNodeDisplayStatus(gn).toUpperCase()
        if (FAILED_NODE_STATUSES.has(st)) failed++
        else if (SUCCESS_NODE_STATUSES.has(st)) success++
        else if (RUNNING_NODE_STATUSES.has(st)) running++
        else skipped++
      }
      return { total: graphNodes.length, success, failed, skipped, running }
    }
    for (const r of visibleNodeRuns.value) {
      const st = (r.nodeStatus ?? '').toUpperCase()
      if (FAILED_NODE_STATUSES.has(st)) failed++
      else if (SUCCESS_NODE_STATUSES.has(st)) success++
      else if (RUNNING_NODE_STATUSES.has(st)) running++
      else skipped++
    }
    return {
      total: Math.max(visibleNodeRuns.value.length, nodeTotal.value),
      success,
      failed,
      skipped,
      running,
    }
  })

  const failedNodes = computed(() => visibleNodeRuns.value.filter((n) => isNodeRowFailed(n)))

  const PULSE_RING_CIRCUMFERENCE = 2 * Math.PI * 14
  const workflowCompletionPct = computed(() => {
    const { total, success } = nodeStatusSummary.value
    if (!total) return 0
    return Math.round((success / total) * 100)
  })
  const workflowRingDash = computed(() => {
    const filled = (workflowCompletionPct.value / 100) * PULSE_RING_CIRCUMFERENCE
    return `${filled.toFixed(1)} ${PULSE_RING_CIRCUMFERENCE.toFixed(1)}`
  })
  const workflowRingToneClass = computed(() => {
    if (nodeStatusSummary.value.failed > 0) return 'is-danger'
    if (workflowCompletionPct.value === 100 && nodeStatusSummary.value.total > 0)
      return 'is-success'
    return ''
  })

  const activeNode = computed<ConsoleWorkflowNodeRunResponse | null>(() => {
    const list = visibleNodeRuns.value
    if (list.length === 0) return null
    if (selectedNodeCode.value) {
      const matched = list.find((n) => n.nodeCode === selectedNodeCode.value)
      if (matched) return matched
    }
    return list.find((n) => isNodeRowFailed(n)) ?? list[0]
  })

  watch(
    () => activeNode.value?.jobInstanceId ?? null,
    (jobInstanceId) => {
      if (jobInstanceId) {
        void loadNodeExecution(jobInstanceId)
      }
    },
    { immediate: true },
  )

  function nodeRowClassName({ row }: { row: ConsoleWorkflowNodeRunResponse }): string {
    return activeNode.value && row.id === activeNode.value.id ? 'wf-node-row--active' : ''
  }

  function onCanvasSelectNode(code: string | null) {
    if (!code) {
      selectedNodeCode.value = null
      return
    }
    selectedNodeCode.value = code
    activeTab.value = 'nodes'
    ledgerCollapsed.value = false
    if (readQueryText(route.query.nodeCode) !== code) {
      void router.replace({ query: { ...route.query, nodeCode: code } })
    }
    const onCurrentPage = visibleNodeRuns.value.find((n) => n.nodeCode === code)
    if (onCurrentPage) {
      if (onCurrentPage.jobInstanceId) {
        void loadNodeExecution(onCurrentPage.jobInstanceId)
      }
      return
    }
    // 当前页未包含该节点时才按节点编码向服务端精确筛选定位
    nodeSearchDraft.value = code
    nodeFilterApplied.nodeCode = code
    nodePage.value = 1
    void loadNodeRuns()
  }

  function applyNodeSearch() {
    const nextCode = nodeSearchDraft.value.trim()
    selectedNodeCode.value = nextCode || null
    nodeFilterApplied.nodeCode = nextCode
    nodePage.value = 1
    void loadNodeRuns()
  }

  function selectNodeStatusFilter(status: string) {
    if (nodeFilterApplied.nodeStatus === status) return
    nodeFilterApplied.nodeStatus = status
    nodePage.value = 1
    void loadNodeRuns()
  }

  function focusNextFailedNode() {
    if (!failedNodes.value.length) return
    const currentIdx = failedNodes.value.findIndex((n) => n.nodeCode === selectedNodeCode.value)
    const next = failedNodes.value[(currentIdx + 1) % failedNodes.value.length]
    onCanvasSelectNode(next.nodeCode)
  }

  function onNodeRowClick(node: ConsoleWorkflowNodeRunResponse) {
    selectedNodeCode.value = node.nodeCode ?? null
    if (node.jobInstanceId) {
      void loadNodeExecution(node.jobInstanceId)
    }
  }

  function openJobDetail(jobInstanceId: number, nodeCode?: string | null) {
    void router.push({
      path: `/monitor/job-instances/${jobInstanceId}`,
      query: {
        fromWorkflowRunId: String(runId.value),
        ...(nodeCode ? { fromNodeCode: nodeCode } : {}),
      },
    })
  }

  async function loadNodeExecution(jobInstanceId: number) {
    // 必须先写入 reactive 容器再重新读取 Proxy 引用；不能直接用 `const state = (obj[k] ??= {...})`
    // 否则 `??=` 表达式返回的是未代理的原始对象，后续修改 loading/instance 无法触发 Vue 响应式更新
    if (!executionDetails[jobInstanceId]) {
      executionDetails[jobInstanceId] = {
        loading: false,
        error: false,
        instance: null,
        partitions: [],
        partitionTotal: 0,
        steps: [],
        stepTotal: 0,
      }
    }
    const state = executionDetails[jobInstanceId]
    if (state.loading || state.instance) return
    state.loading = true
    state.error = false
    try {
      const tenantId = tenant.tenantId
      const inst = await instanceApi.detail(jobInstanceId, tenantId)
      if (tenant.tenantId !== tenantId) return
      state.instance = inst
    } catch {
      state.error = true
    } finally {
      state.loading = false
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

  const {
    actionLoading,
    wholeReplayLoading,
    replayNodeLoadingId,
    actionPending,
    resetActionState,
    copyRunSummary,
    changeLifecycle,
    confirmCancel,
    confirmTerminate,
    confirmSkipNode,
    confirmReplayFailedNode,
    confirmReplayWholeWorkflow,
  } = useWorkflowRunActions({
    t,
    te,
    tenantId: () => tenant.tenantId,
    routeName: () => route.name,
    operatorKey: () => auth.userInfo?.username ?? auth.userInfo?.userId,
    runId,
    run,
    nodeRuns,
    canWriteSystem,
    lifecycleAction,
    reloadRun: load,
  })

  watch(
    [runId, () => route.name, () => tenant.tenantId],
    () => {
      mainScope.begin()
      nodeScope.begin()
      resetActionState()
      ++loadSequence
      run.value = null
      runDefinition.value = null
      latestProgress.value = null
      nodeRuns.value = []
      nodeTotal.value = 0
      nodePage.value = 1
      ledgerCollapsed.value = false
      const initialCode = readQueryText(route.query.nodeCode) || ''
      selectedNodeCode.value = initialCode || null
      nodeSearchDraft.value = initialCode
      nodeFilterApplied.nodeCode = initialCode
      nodeFilterApplied.nodeStatus = ''
      for (const key of Object.keys(executionDetails)) delete executionDetails[Number(key)]
      mainLoading.value = false
      nodeLoading.value = false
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
      if (latestProgress.value && observedProgress !== progressRevision) {
        onExecutionSnapshot(latestProgress.value)
      }
      if (detail.workflowDefinitionId) {
        void workflowApi
          .detailById(detail.workflowDefinitionId, requestedTenant)
          .then((def) => {
            if (isCurrent()) runDefinition.value = def
          })
          .catch(() => {
            if (isCurrent()) runDefinition.value = null
          })
      }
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

  function onNodePageChange(p: number) {
    nodePage.value = p
    void loadNodeRuns()
  }

  function onNodePageSizeChange(size: number) {
    nodePageSize.value = size
    nodePage.value = 1
    void loadNodeRuns()
  }

  useTenantReload(load)

  watch(runId, () => {
    if (route.name !== 'workflow-run-detail') return
    void load()
  })
</script>

<style scoped src="./WorkflowRunDetail.css"></style>
