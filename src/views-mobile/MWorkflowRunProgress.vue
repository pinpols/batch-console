<template>
  <MPullRefresh :on-refresh="refresh">
    <div class="m-page">
      <MEmptyState v-if="!validRunId" :title="t('mobile.workflowViewer.invalidId')" />
      <MSkeleton v-else-if="loading && !progress" :count="4" />
      <MEmptyState
        v-else-if="error && !progress"
        tone="error"
        :title="t('workflowProgress.loadFailed')"
        :primary-action-label="t('common.retry')"
        @primary="refresh"
      />
      <MEmptyState v-else-if="!progress" :title="t('workflowProgress.empty')" />

      <template v-else>
        <div v-if="error" class="m-card m-card--tone-warning m-wf-warn" role="status">
          {{ t('workflowProgress.unavailable') }}
        </div>

        <div
          v-if="!progress.snapshotAvailable"
          class="m-card m-card--tone-warning m-wf-warn"
          role="status"
        >
          {{ t('workflowProgress.noSnapshot') }}
        </div>

        <template v-else>
          <!-- 顶部一体化运行摘要卡：融合实时状态、分享/刷新、进度条与 4 项 KPI，零多层堆叠 -->
          <section class="m-card m-wf-summary">
            <div class="m-wf-summary__head">
              <div class="m-wf-live__left">
                <LiveStatusBadge :status="status" />
                <span class="m-wf-live__sep" aria-hidden="true">·</span>
                <span class="m-wf-live__time">
                  <MRelativeTime :value="progress.generatedAt" />
                </span>
              </div>
              <div class="m-wf-live__actions">
                <button
                  v-if="progress.workflowDefinitionId > 0"
                  type="button"
                  class="m-wf-live__refresh"
                  :aria-label="t('mobile.jobDetail.viewDefinition')"
                  :title="t('mobile.jobDetail.viewDefinition')"
                  @click="router.push(`/m/workflow/${progress.workflowDefinitionId}`)"
                >
                  <GitBranch :size="13" aria-hidden="true" />
                </button>
                <AiTroubleshootButton
                  v-if="shouldShowAiTroubleshootForStatus(status)"
                  variant="mobile-pill"
                  object-type="WORKFLOW_RUN"
                  :object-id="runId"
                  page-type="workflow-run"
                  :label="t('aiDiag.evWorkflowRun', { id: runId })"
                  :prompt="t('aiChat.starterWfWhyPromptWithId', { id: runId })"
                />
                <button
                  type="button"
                  class="m-wf-live__refresh"
                  :aria-label="t('mobile.common.shareSummary')"
                  :title="t('mobile.common.shareSummary')"
                  @click="shareRunSummary"
                >
                  <Share2 :size="13" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="m-wf-live__refresh"
                  :disabled="loading"
                  :aria-label="t('common.refresh')"
                  :title="t('common.refresh')"
                  @click="refresh"
                >
                  <RefreshCw :size="13" :class="{ 'm-spin': loading }" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div class="m-card__row m-wf-summary__title-row">
              <div class="m-card__title">{{ t('mobile.workflowRuns.title') }} #{{ runId }}</div>
              <span :class="['m-chip', statusChipClass(progress.runStatus)]">
                {{ statusText(progress.runStatus) }}
              </span>
            </div>

            <div
              class="m-wf-bar"
              role="progressbar"
              :aria-valuenow="totals.percentage"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-label="t('workflowProgress.completionLabel')"
            >
              <div
                class="m-wf-bar__fill"
                :class="progressBarTone"
                :style="{ width: `${totals.percentage}%` }"
              />
            </div>

            <div class="m-wf-summary__foot">
              <span>
                {{ t('mobile.workflowRuns.statDone') }}
                <strong>{{ totals.terminal }}/{{ totals.total }}</strong>
                <span class="m-wf-live__sep" aria-hidden="true"> · </span>
                {{ t('workflowProgress.version', { version: progress.workflowVersion ?? '—' }) }}
              </span>
              <span class="m-wf-run-pct">{{ totals.percentage }}%</span>
            </div>

            <div
              v-if="
                canWriteSystem &&
                (progress.runStatus === 'RUNNING' || progress.runStatus === 'PAUSED')
              "
              class="m-card__actions"
            >
              <button
                type="button"
                class="m-btn"
                :disabled="acting || writesFrozen"
                @click="openProgressMoreActions"
              >
                <MoreHorizontal :size="15" aria-hidden="true" />
                {{ t('mobile.jobs.moreActions') }}
              </button>
              <button
                v-if="progress.runStatus === 'RUNNING'"
                type="button"
                class="m-btn"
                :disabled="acting || writesFrozen"
                @click="onPause"
              >
                <Pause :size="15" aria-hidden="true" />
                {{ t('mobile.workflowRuns.pause') }}
              </button>
              <button
                v-if="progress.runStatus === 'PAUSED'"
                type="button"
                class="m-btn m-btn--primary"
                :disabled="acting || writesFrozen"
                @click="onResume"
              >
                <Play :size="15" aria-hidden="true" />
                {{ t('mobile.workflowRuns.resume') }}
              </button>
            </div>
          </section>

          <!-- 仅节点较多（>6）或存在异常/运行中节点时才展示筛选胶囊，简单全成功流程一屏直出不堆多余条 -->
          <div
            v-if="showNodeFilter"
            class="m-tabs"
            role="group"
            :aria-label="t('mobile.workflowRuns.nodeFilter')"
          >
            <button
              v-for="tab in nodeFilterTabs"
              :key="tab.value"
              type="button"
              class="m-tab"
              :class="{ 'm-tab--active': nodeFilter === tab.value }"
              :aria-pressed="nodeFilter === tab.value"
              @click="nodeFilter = tab.value"
            >
              <span class="m-tab__label">{{ t(tab.labelKey) }}</span>
              <span v-if="tab.count > 0" class="m-tab__badge" :class="nodeBadgeTone(tab.value)">
                {{ tab.count > 99 ? '99+' : tab.count }}
              </span>
            </button>
          </div>

          <!-- iOS 26 统一内嵌分组步骤卡：左侧彩色状态圆点表达成功，成功态不再右侧连排重复绿胶囊 -->
          <MEmptyState
            v-if="filteredNodes.length === 0"
            tone="search"
            :title="t('mobile.common.emptyForSearch')"
            :primary-action-label="nodeFilter !== 'all' ? t('mobile.files.clearFilter') : undefined"
            @primary="nodeFilter = 'all'"
          />
          <section v-else class="m-card m-wf-stepper">
            <template v-for="(item, idx) in displayedItems" :key="item.key">
              <div v-if="item.kind === 'fold'" class="m-wf-step m-wf-step--fold">
                <div class="m-wf-step__rail m-wf-step__rail--fold" aria-hidden="true">
                  <span class="m-wf-fold-dots">
                    <i v-for="n in Math.min(item.count, 8)" :key="n" />
                  </span>
                </div>
                <button
                  type="button"
                  class="m-wf-step__body m-wf-step__body--fold"
                  :aria-label="t('mobile.workflowRuns.expand')"
                  @click="expandAllDoneNodes = true"
                >
                  <span class="m-wf-fold-label">{{
                    t('mobile.workflowRuns.expandDoneNodes', { count: item.count })
                  }}</span>
                  <span class="m-wf-fold-icon" aria-hidden="true">
                    <ChevronDown :size="14" />
                  </span>
                </button>
              </div>

              <div v-else-if="item.kind === 'collapse'" class="m-wf-step m-wf-step--fold">
                <div class="m-wf-step__rail m-wf-step__rail--fold" aria-hidden="true">
                  <span class="m-wf-step__line m-wf-step__line--pass" />
                </div>
                <button
                  type="button"
                  class="m-wf-step__body m-wf-step__body--fold"
                  :aria-label="t('mobile.workflowRuns.collapse')"
                  @click="expandAllDoneNodes = false"
                >
                  <span class="m-wf-fold-label">{{
                    t('mobile.workflowRuns.expandDoneNodes', { count: foldableDoneCount })
                  }}</span>
                  <span class="m-wf-fold-icon" aria-hidden="true">
                    <ChevronUp :size="14" />
                  </span>
                </button>
              </div>

              <div
                v-else
                class="m-wf-step"
                :class="{
                  'm-wf-step--boundary': isBoundaryNode(item.node),
                  'm-wf-step--milestone':
                    !item.node.jobInstanceId &&
                    !hasNodeMeta(item.node) &&
                    !item.node.errorCode &&
                    !item.node.skipReasonCode,
                  'm-wf-step--last': idx === displayedItems.length - 1,
                }"
              >
                <div class="m-wf-step__rail" aria-hidden="true">
                  <span
                    :class="[
                      'm-wf-step__dot',
                      isBoundaryNode(item.node)
                        ? boundaryDotClass(executionNodeDisplayStatus(item.node))
                        : dotToneClass(executionNodeDisplayStatus(item.node)),
                    ]"
                  />
                  <span v-if="idx < displayedItems.length - 1" class="m-wf-step__line" />
                </div>

                <div class="m-wf-step__body">
                  <div class="m-wf-step__top">
                    <div class="m-wf-step__titles">
                      <span class="m-wf-step__name">{{
                        item.node.nodeName || item.node.nodeCode
                      }}</span>
                      <span
                        v-if="
                          item.node.nodeCode &&
                          item.node.nodeName &&
                          item.node.nodeName !== item.node.nodeCode
                        "
                        class="m-wf-step__code m-mono"
                      >
                        {{ item.node.nodeCode }}
                      </span>
                    </div>
                    <div class="m-wf-step__right">
                      <span
                        v-if="shouldShowNodeChip(item.node)"
                        :class="['m-chip', statusChipClass(executionNodeDisplayStatus(item.node))]"
                      >
                        {{ statusText(executionNodeDisplayStatus(item.node)) }}
                      </span>
                      <router-link
                        v-if="item.node.jobInstanceId"
                        :to="`/m/jobs/${item.node.jobInstanceId}?workflowRunId=${runId}`"
                        class="m-wf-step__link"
                      >
                        <span>#{{ item.node.jobInstanceId }}</span>
                        <ChevronRight :size="14" aria-hidden="true" />
                      </router-link>
                    </div>
                  </div>

                  <div v-if="hasNodeMeta(item.node)" class="m-wf-step__metrics">
                    <span v-if="partitionSummary(item.node)" class="m-wf-step__metric">
                      {{ t('mobile.workflowRuns.shortPartitions') }}
                      <strong>{{ partitionSummary(item.node) }}</strong>
                    </span>
                    <span v-if="item.node.jobInstanceId" class="m-wf-step__metric">
                      {{ t('mobile.workflowRuns.shortTasks') }}
                      <strong>{{
                        `${item.node.finishedTasks ?? 0}/${item.node.createdTasks ?? 0}`
                      }}</strong>
                    </span>
                    <span v-if="item.node.activeSteps?.length" class="m-wf-step__metric">
                      {{ t('workflowProgress.steps') }}
                      <strong>{{ item.node.activeSteps.join(', ') }}</strong>
                    </span>
                  </div>

                  <div
                    v-if="item.node.errorCode || item.node.skipReasonCode"
                    class="m-wf-node__err"
                  >
                    {{ item.node.errorCode || item.node.skipReasonCode }}
                  </div>
                </div>
              </div>
            </template>
          </section>

          <!-- 诊断卡下沉至步骤时间线下方并默认收起，确保手机端先看节点进度 -->
          <JobInstanceDiagnosisPanel
            v-if="validRunId"
            target-type="WORKFLOW_RUN"
            :instance-id="runId"
            :instance-status="progress.runStatus"
            mobile
            default-collapsed
          />
        </template>
      </template>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import {
    ChevronDown,
    ChevronRight,
    ChevronUp,
    GitBranch,
    MoreHorizontal,
    Pause,
    Play,
    RefreshCw,
    Share2,
  } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MEmptyState from '@/layout-mobile/MEmptyState.vue'
  import MRelativeTime from '@/layout-mobile/MRelativeTime.vue'
  import LiveStatusBadge from '@/components/common/LiveStatusBadge.vue'
  import AiTroubleshootButton from '@/components/ai/AiTroubleshootButton.vue'
  import { shouldShowAiTroubleshootForStatus } from '@/utils/aiTroubleshootEligibility'
  import JobInstanceDiagnosisPanel from '@/components/diagnosis/JobInstanceDiagnosisPanel.vue'
  import { confirmActionSheet, presentActionMenu } from '@/layout-mobile/MActionSheet'
  import { useMobileShare } from '@/layout-mobile/useMobileShare'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useWorkflowExecutionProgress } from '@/composables/useWorkflowExecutionProgress'
  import { pauseWorkflowRun, resumeWorkflowRun, terminateWorkflowRun } from '@/api/workflowRuns'
  import { executionNodeDisplayStatus, executionTotals } from '@/utils/workflowExecutionGraph'
  import type { components } from '@/types/api.generated'

  type ExecutionNode = components['schemas']['WorkflowExecutionNodeProgress']
  type NodeFilter = 'all' | 'attention' | 'running' | 'done'

  const { t, te } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const tenant = useTenantStore()
  const { canWriteSystem } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  const { shareDiagnosticSummary } = useMobileShare()

  function shareRunSummary() {
    if (!progress.value) return
    const p = progress.value
    void shareDiagnosticSummary({
      title: `${t('mobile.workflowRuns.title')} #${runId.value} (${statusText(p.runStatus)})`,
      lines: [
        `${t('mobile.appBar.tenant')}: ${tenant.tenantId}`,
        `${t('workflowProgress.version', { version: p.workflowVersion ?? '—' })} · ${totals.value.percentage}% (${totals.value.terminal}/${totals.value.total})`,
      ],
    })
  }

  const runId = computed(() => {
    if (route.path && !route.path.startsWith('/m/workflow/run/')) return 0
    return Number(route.params.id)
  })
  const validRunId = computed(() => Number.isSafeInteger(runId.value) && runId.value > 0)
  const effectiveRunId = computed(() => (validRunId.value ? runId.value : 0))

  const { progress, loading, error, status, refresh } = useWorkflowExecutionProgress(
    () => tenant.tenantId,
    effectiveRunId,
  )

  const acting = ref(false)
  const nodeFilter = ref<NodeFilter>('all')
  const expandAllDoneNodes = ref(false)

  const nodes = computed(() => (progress.value?.nodes ?? []) as ExecutionNode[])
  const totals = computed(() => executionTotals(nodes.value))

  function nodeBadgeTone(filterValue: NodeFilter) {
    if (filterValue === 'attention') return 'm-tab__badge--danger'
    if (filterValue === 'running') return 'm-tab__badge--info'
    if (filterValue === 'done') return 'm-tab__badge--success'
    return ''
  }

  function isAttentionStatus(status?: string) {
    return (
      status === 'FAILED' ||
      status === 'PARTIAL_FAILED' ||
      status === 'TERMINATED' ||
      status === 'CANCELLED' ||
      status === 'PAUSED'
    )
  }

  function isRunningStatus(status?: string) {
    return status === 'RUNNING' || status === 'DISPATCHED' || status === 'RETRYING'
  }

  function isDoneStatus(status?: string) {
    return status === 'SUCCESS' || status === 'COMPLETED' || status === 'SKIPPED'
  }

  const nodeFilterTabs = computed(() => {
    const all = nodes.value
    return [
      {
        value: 'attention' as NodeFilter,
        labelKey: 'mobile.workflowRuns.nodeAttention',
        count: all.filter((n) => isAttentionStatus(executionNodeDisplayStatus(n))).length,
      },
      {
        value: 'running' as NodeFilter,
        labelKey: 'mobile.workflowRuns.tabRunning',
        count: all.filter((n) => isRunningStatus(executionNodeDisplayStatus(n))).length,
      },
      {
        value: 'done' as NodeFilter,
        labelKey: 'mobile.workflowRuns.statDone',
        count: all.filter((n) => isDoneStatus(executionNodeDisplayStatus(n))).length,
      },
      { value: 'all' as NodeFilter, labelKey: 'mobile.workflowRuns.tabAll', count: all.length },
    ]
  })

  const filteredNodes = computed(() => {
    const list = nodes.value
    if (nodeFilter.value === 'attention') {
      return list.filter((n) => isAttentionStatus(executionNodeDisplayStatus(n)))
    }
    if (nodeFilter.value === 'running') {
      return list.filter((n) => isRunningStatus(executionNodeDisplayStatus(n)))
    }
    if (nodeFilter.value === 'done') {
      return list.filter((n) => isDoneStatus(executionNodeDisplayStatus(n)))
    }
    return list
  })

  const progressBarTone = computed(() => {
    const st = progress.value?.runStatus
    if (st === 'FAILED' || st === 'TERMINATED') return 'm-wf-bar__fill--danger'
    if (st === 'SUCCESS' || st === 'COMPLETED') return 'm-wf-bar__fill--ok'
    if (st === 'PAUSED') return 'm-wf-bar__fill--warn'
    return ''
  })

  function statusText(status?: string) {
    if (!status) return '—'
    const stateKey = `workflowProgress.states.${status}`
    if (te(stateKey)) return t(stateKey)
    const runKey = `enum.workflowRunStatus.${status}`
    if (te(runKey)) return t(runKey)
    return status
  }

  function hasNodeMeta(node: ExecutionNode) {
    return Boolean(node.activeSteps?.length || partitionSummary(node) || node.jobInstanceId)
  }

  function statusChipClass(status?: string) {
    if (status === 'SUCCESS' || status === 'COMPLETED') return 'm-chip--success'
    if (
      status === 'FAILED' ||
      status === 'PARTIAL_FAILED' ||
      status === 'TERMINATED' ||
      status === 'CANCELLED'
    ) {
      return 'm-chip--danger'
    }
    if (status === 'PAUSED' || status === 'WAITING') return 'm-chip--warning'
    if (status === 'RUNNING' || status === 'DISPATCHED') return 'm-chip--info'
    return ''
  }

  const showNodeFilter = computed(
    () =>
      nodes.value.length > 6 ||
      nodes.value.some((n) => {
        const st = executionNodeDisplayStatus(n)
        return isAttentionStatus(st) || isRunningStatus(st)
      }),
  )

  function isSucceededNode(status?: string) {
    return status === 'SUCCESS' || status === 'COMPLETED'
  }

  /** START / END 属于流程起止虚拟里程碑节点，与业务任务节点在颜色和状态胶囊上作区分 */
  function isBoundaryNode(node: ExecutionNode) {
    const type = node.nodeType?.toUpperCase()
    const code = node.nodeCode?.toUpperCase()
    return type === 'START' || type === 'END' || code === 'START' || code === 'END'
  }

  function boundaryDotClass(status?: string) {
    return isSucceededNode(status) ? 'm-wf-step__dot--boundary-done' : 'm-wf-step__dot--boundary'
  }

  function shouldShowNodeChip(node: ExecutionNode) {
    const st = executionNodeDisplayStatus(node)
    if (isSucceededNode(st)) return false
    // 虚拟起止节点在未到达/未执行时不贴橙黄胶囊，避免与业务作业状态混淆
    if (isBoundaryNode(node) && (st === 'PENDING' || st === 'NOT_EXECUTED' || st === 'SKIPPED')) {
      return false
    }
    return true
  }

  /** 长流程（>8 节点）在「全部」视图下自动折叠中间已成功节点，让异常/运行中节点立刻浮现到首屏 */
  const foldableDoneCount = computed(() => {
    if (nodeFilter.value !== 'all' || filteredNodes.value.length <= 8) return 0
    return filteredNodes.value.filter(
      (n, idx) =>
        idx > 0 &&
        idx < filteredNodes.value.length - 1 &&
        isSucceededNode(executionNodeDisplayStatus(n)),
    ).length
  })

  const canFoldDoneNodes = computed(() => foldableDoneCount.value >= 3)

  type StepperItem =
    | { kind: 'node'; key: string; node: ExecutionNode }
    | { kind: 'fold'; key: string; count: number }
    | { kind: 'collapse'; key: string }

  const displayedItems = computed<StepperItem[]>(() => {
    const list = filteredNodes.value
    if (!canFoldDoneNodes.value) {
      return list.map((node, idx) => ({
        kind: 'node',
        key: node.nodeCode || `node-${idx}`,
        node,
      }))
    }

    if (expandAllDoneNodes.value) {
      const items: StepperItem[] = []
      let collapseInserted = false
      for (let i = 0; i < list.length; i++) {
        const node = list[i]
        const isMidDone =
          i > 0 && i < list.length - 1 && isSucceededNode(executionNodeDisplayStatus(node))
        if (isMidDone && !collapseInserted) {
          items.push({ kind: 'collapse', key: 'collapse-done' })
          collapseInserted = true
        }
        items.push({ kind: 'node', key: node.nodeCode || `node-${i}`, node })
      }
      return items
    }

    // 折叠态：把连续的中间已完成节点原位压缩为一条紧凑的时间轴省略节点
    const items: StepperItem[] = []
    let skipped = 0
    for (let i = 0; i < list.length; i++) {
      const node = list[i]
      const isMidDone =
        i > 0 && i < list.length - 1 && isSucceededNode(executionNodeDisplayStatus(node))
      if (isMidDone) {
        skipped++
        continue
      }
      if (skipped > 0) {
        items.push({ kind: 'fold', key: `fold-before-${i}`, count: skipped })
        skipped = 0
      }
      items.push({ kind: 'node', key: node.nodeCode || `node-${i}`, node })
    }
    if (skipped > 0) {
      items.push({ kind: 'fold', key: 'fold-tail', count: skipped })
    }
    return items
  })

  function dotToneClass(status?: string) {
    if (status === 'SUCCESS' || status === 'COMPLETED') return 'm-wf-step__dot--ok'
    if (
      status === 'FAILED' ||
      status === 'PARTIAL_FAILED' ||
      status === 'TERMINATED' ||
      status === 'CANCELLED'
    ) {
      return 'm-wf-step__dot--danger'
    }
    if (status === 'RUNNING' || status === 'DISPATCHED') return 'm-wf-step__dot--info'
    if (status === 'PAUSED' || status === 'WAITING') return 'm-wf-step__dot--warn'
    return ''
  }

  function partitionSummary(node: ExecutionNode) {
    if (node.expectedPartitions == null || node.expectedPartitions <= 0) return ''
    return `${node.completedPartitions ?? 0} / ${node.expectedPartitions}`
  }

  async function runCommand(
    confirmMsg: string,
    title: string,
    type: 'warning' | 'error',
    fn: (id: number, tenantId: string) => Promise<unknown>,
    successKey: string,
  ) {
    if (!validRunId.value || acting.value) return
    try {
      await confirmActionSheet(confirmMsg, title, { type })
    } catch {
      return
    }
    acting.value = true
    try {
      await fn(runId.value, tenant.tenantId)
      ElMessage.success(t(successKey))
      await refresh()
    } catch {
      /* 统一拦截器已提示错误 */
    } finally {
      acting.value = false
    }
  }

  function onPause() {
    return runCommand(
      t('mobile.workflowRuns.confirmPause', { code: `#${runId.value}` }),
      t('mobile.workflowRuns.pause'),
      'warning',
      pauseWorkflowRun,
      'mobile.workflowRuns.paused',
    )
  }

  function onResume() {
    return runCommand(
      t('mobile.workflowRuns.confirmResume', { code: `#${runId.value}` }),
      t('mobile.workflowRuns.resume'),
      'warning',
      resumeWorkflowRun,
      'mobile.workflowRuns.resumed',
    )
  }

  async function openProgressMoreActions() {
    if (!canWriteSystem.value || writesFrozen.value || acting.value) return
    const picked = await presentActionMenu({
      title: `${t('mobile.workflowRuns.title')} #${runId.value}`,
      cancelText: t('common.cancel'),
      items: [{ id: 'terminate', label: t('mobile.workflowRuns.terminate'), style: 'destructive' }],
    })
    if (picked === 'terminate') await onTerminate()
  }

  function onTerminate() {
    return runCommand(
      t('mobile.workflowRuns.confirmTerminate', { code: `#${runId.value}` }),
      t('mobile.workflowRuns.terminate'),
      'error',
      terminateWorkflowRun,
      'mobile.workflowRuns.terminated',
    )
  }
</script>

<style scoped>
  .m-wf-summary__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 8px;
    margin-bottom: 8px;
    border-bottom: 1px solid var(--m-border-subtle);
  }

  .m-wf-summary__title-row {
    align-items: center;
  }

  .m-wf-live__left {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }

  .m-wf-live__sep {
    color: var(--ios-label-tertiary);
    font-size: 11.5px;
  }

  .m-wf-live__time {
    color: var(--ios-label-tertiary);
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .m-wf-live__actions {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
  }

  .m-wf-live__refresh {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    flex-shrink: 0;
    border-radius: 999px;
    border: 1px solid var(--m-border-subtle);
    background: var(--ios-fill-quaternary);
    color: var(--ios-label-secondary);
    cursor: pointer;
    transition:
      color 0.15s ease,
      background 0.15s ease,
      transform 0.12s var(--m-ease-spring);
  }

  .m-wf-live__refresh:active {
    transform: scale(0.92);
    color: var(--ios-blue);
  }

  .m-wf-live__refresh:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .m-wf-warn {
    font-size: 13px;
    color: var(--ios-orange);
    line-height: 1.45;
  }

  .m-wf-run-sub {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .m-wf-run-pct {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--ios-label-primary);
    font-variant-numeric: tabular-nums;
  }

  .m-wf-bar {
    height: 6px;
    margin-top: 7px;
    border-radius: 999px;
    background: var(--ios-fill);
    overflow: hidden;
  }

  .m-wf-bar__fill {
    height: 100%;
    border-radius: 999px;
    background: var(--ios-blue);
    transition: width 0.25s ease;
  }

  .m-wf-bar__fill--ok {
    background: var(--ios-green);
  }

  .m-wf-bar__fill--warn {
    background: var(--ios-orange);
  }

  .m-wf-bar__fill--danger {
    background: var(--ios-red);
  }

  .m-wf-stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
    margin-top: 10px;
    padding-top: 9px;
    border-top: 1px solid var(--m-border-subtle);
  }

  .m-wf-stat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
  }

  .m-wf-stat__label {
    font-size: 11px;
    color: var(--ios-label-tertiary);
  }

  .m-wf-stat__val {
    font-size: 15px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--ios-label-primary);
    line-height: 1.2;
  }

  .m-wf-stat__val--ok {
    color: var(--ios-green);
  }

  .m-wf-stat__val--info {
    color: var(--ios-blue);
  }

  .m-wf-stat__val--zero {
    color: var(--ios-label-tertiary);
    opacity: 0.58;
  }

  /* iOS 26 统一内嵌分组步骤卡 */
  .m-wf-stepper {
    padding: 4px 12px;
  }

  .m-wf-step {
    display: flex;
    gap: 10px;
    align-items: stretch;
  }

  /* 轨道全部使用偶数尺寸（16px 宽、8px 圆点、4px 省略点、2px 连线），确保中心线严格垂直对齐零亚像素偏移 */
  .m-wf-step__rail {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 16px;
    flex-shrink: 0;
    padding-top: 15px;
  }

  .m-wf-step--milestone .m-wf-step__rail {
    padding-top: 13px;
  }

  /* 折叠行轨道声明在通用 rail 之后，避免 padding-top 被覆盖导致三颗绿点下沉错位 */
  .m-wf-step--fold .m-wf-step__rail--fold {
    padding-top: 0;
    justify-content: center;
  }

  .m-wf-step--fold .m-wf-step__rail--fold::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: -15px;
    left: 50%;
    width: 2px;
    transform: translateX(-50%);
    background: color-mix(in srgb, var(--m-border) 82%, transparent);
  }

  .m-wf-fold-dots {
    position: relative;
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 3px 0;
    background: var(--ios-bg-elevated, var(--color-bg-card));
    z-index: 1;
  }

  .m-wf-fold-dots i {
    display: block;
    width: 3px;
    height: 3px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ios-green) 80%, transparent);
  }

  .m-wf-step__line--pass {
    display: none;
  }

  .m-wf-step__body--fold {
    padding: 7px 0;
    border: none;
    border-bottom: 1px solid var(--m-border-subtle);
    background: transparent;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    text-align: left;
    font-family: inherit;
    cursor: pointer;
    transition: opacity 0.14s ease;
  }

  .m-wf-step__body--fold:active {
    opacity: 0.65;
  }

  .m-wf-fold-label {
    font-size: 12px;
    font-weight: 500;
    color: var(--ios-label-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .m-wf-fold-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 999px;
    background: var(--ios-fill-quaternary);
    color: var(--ios-label-secondary);
    flex-shrink: 0;
  }

  .m-wf-step__dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ios-label-tertiary) 48%, transparent);
    flex-shrink: 0;
    z-index: 1;
  }

  .m-wf-step--milestone .m-wf-step__dot {
    width: 8px;
    height: 8px;
  }

  /* START / END 虚拟起止节点：空心环 + 靛青/中性色，清晰区分业务执行节点 */
  .m-wf-step__dot--boundary,
  .m-wf-step__dot--boundary-done {
    width: 8px;
    height: 8px;
    background: var(--ios-bg-elevated, var(--color-bg-card));
    border: 2px solid color-mix(in srgb, var(--ios-label-tertiary) 68%, transparent);
    box-sizing: border-box;
  }

  .m-wf-step__dot--boundary-done {
    border-color: var(--ios-indigo);
  }

  .m-wf-step__dot--ok {
    background: var(--ios-green);
  }

  .m-wf-step__dot--info {
    position: relative;
    background: var(--ios-blue);
  }

  .m-wf-step__dot--info::after {
    content: '';
    position: absolute;
    inset: -3px;
    border-radius: 999px;
    border: 1.5px solid color-mix(in srgb, var(--ios-blue) 18%, transparent);
    border-top-color: var(--ios-blue);
    border-right-color: color-mix(in srgb, var(--ios-blue) 55%, transparent);
    animation: m-wf-dot-spin 1.1s linear infinite;
  }

  @keyframes m-wf-dot-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .m-wf-step__dot--info {
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--ios-blue) 22%, transparent);
    }

    .m-wf-step__dot--info::after {
      display: none;
    }
  }

  .m-wf-step__dot--warn {
    background: var(--ios-orange);
  }

  .m-wf-step__dot--danger {
    background: var(--ios-red);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ios-red) 20%, transparent);
  }

  .m-wf-step__line {
    width: 2px;
    flex: 1;
    margin-top: 4px;
    margin-bottom: -15px;
    background: color-mix(in srgb, var(--m-border) 82%, transparent);
  }

  .m-wf-step__body {
    flex: 1;
    min-width: 0;
    padding: 10px 0;
    border-bottom: 1px solid var(--m-border-subtle);
  }

  .m-wf-step--milestone .m-wf-step__body {
    padding: 8px 0;
  }

  .m-wf-step--last .m-wf-step__body {
    border-bottom: none;
  }

  .m-wf-step__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .m-wf-step__titles {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 7px;
    min-width: 0;
  }

  .m-wf-step__name {
    font-size: 14.5px;
    font-weight: 600;
    color: var(--ios-label-primary);
    line-height: 1.3;
  }

  .m-wf-step--milestone .m-wf-step__name {
    font-size: 13.5px;
    font-weight: 500;
    color: var(--ios-label-secondary);
  }

  .m-wf-step__code {
    font-size: 11.5px;
    color: var(--ios-label-tertiary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-wf-summary__foot {
    margin-top: 8px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
    color: var(--ios-label-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .m-wf-summary__foot strong {
    margin-left: 3px;
    font-weight: 600;
    color: var(--ios-label-primary);
  }

  .m-wf-step__right {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .m-wf-step__metrics {
    margin-top: 4px;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    min-width: 0;
  }

  .m-wf-step__metric {
    font-size: 12px;
    color: var(--ios-label-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .m-wf-step__metric strong {
    margin-left: 3px;
    font-weight: 600;
    color: var(--ios-label-primary);
  }

  .m-wf-step__link {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 2px;
    height: 24px;
    padding: 0 8px 0 9px;
    border-radius: var(--m-radius-pill, 999px);
    background: color-mix(in srgb, var(--ios-blue) 10%, transparent);
    color: var(--ios-blue);
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-decoration: none;
    transition: transform 0.12s var(--m-ease-spring);
  }

  .m-wf-step__link:active {
    transform: scale(0.94);
  }

  .m-wf-node__err {
    margin-top: 6px;
    padding: 7px 10px;
    border-radius: 10px;
    background: var(--color-danger-soft);
    border: 1px solid color-mix(in srgb, var(--color-danger) 24%, transparent);
    border-left: 3px solid var(--color-danger);
    color: var(--color-danger-text);
    font-size: 12px;
    line-height: 1.45;
    overflow-wrap: break-word;
  }
</style>
