<template>
  <MPullRefresh :on-refresh="refresh">
    <div class="m-page">
      <div v-if="!validRunId" class="m-empty">{{ t('mobile.workflowViewer.invalidId') }}</div>
      <MSkeleton v-else-if="loading && !progress" :count="4" />
      <div v-else-if="error && !progress" class="m-empty" role="alert">
        <div>{{ t('workflowProgress.loadFailed') }}</div>
        <button type="button" class="m-btn" @click="refresh">{{ t('common.retry') }}</button>
      </div>
      <div v-else-if="!progress" class="m-empty">{{ t('workflowProgress.empty') }}</div>

      <template v-else>
        <div class="m-wf-live">
          <LiveStatusBadge :status="status" />
          <button type="button" class="m-btn" :disabled="loading" @click="refresh">
            {{ t('common.refresh') }}
          </button>
          <div class="m-wf-live__timestamp">
            <span>{{ t('common.updatedAt') }}</span>
            <time :datetime="progress.generatedAt">{{ fmtDatetime(progress.generatedAt) }}</time>
          </div>
        </div>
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
          <!-- 顶部运行摘要与进度卡 -->
          <section :class="['m-card', chipToCardTone(statusChipClass(progress.runStatus))]">
            <div class="m-card__row">
              <div class="m-card__title">{{ t('mobile.workflowRuns.title') }} #{{ runId }}</div>
              <span :class="['m-chip', statusChipClass(progress.runStatus)]">
                {{ statusText(progress.runStatus) }}
              </span>
            </div>
            <div class="m-card__sub m-wf-run-sub">
              <span>{{
                t('workflowProgress.version', { version: progress.workflowVersion ?? '—' })
              }}</span>
              <span class="m-wf-run-pct">{{ totals.percentage }}%</span>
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

            <div class="m-wf-stats">
              <div class="m-wf-stat">
                <span class="m-wf-stat__label">{{ t('mobile.workflowRuns.statDone') }}</span>
                <strong class="m-wf-stat__val">{{ totals.terminal }}/{{ totals.total }}</strong>
              </div>
              <div class="m-wf-stat">
                <span class="m-wf-stat__label">{{ t('mobile.workflowRuns.statSucceeded') }}</span>
                <strong class="m-wf-stat__val m-wf-stat__val--ok">{{ totals.succeeded }}</strong>
              </div>
              <div class="m-wf-stat">
                <span class="m-wf-stat__label">{{ t('mobile.workflowRuns.tabRunning') }}</span>
                <strong class="m-wf-stat__val m-wf-stat__val--info">{{ totals.active }}</strong>
              </div>
              <div class="m-wf-stat">
                <span class="m-wf-stat__label">{{ t('mobile.workflowRuns.statPending') }}</span>
                <strong class="m-wf-stat__val">{{ totals.notExecuted }}</strong>
              </div>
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
                class="m-btn m-btn--plain-danger"
                :disabled="acting"
                @click="onTerminate"
              >
                <OctagonX :size="15" aria-hidden="true" />
                {{ t('mobile.workflowRuns.terminate') }}
              </button>
              <button
                v-if="progress.runStatus === 'RUNNING'"
                type="button"
                class="m-btn"
                :disabled="acting"
                @click="onPause"
              >
                <Pause :size="15" aria-hidden="true" />
                {{ t('mobile.workflowRuns.pause') }}
              </button>
              <button
                v-if="progress.runStatus === 'PAUSED'"
                type="button"
                class="m-btn m-btn--primary"
                :disabled="acting"
                @click="onResume"
              >
                <Play :size="15" aria-hidden="true" />
                {{ t('mobile.workflowRuns.resume') }}
              </button>
            </div>
          </section>

          <!-- 节点状态筛选分段 -->
          <div class="m-tabs" role="tablist" :aria-label="t('mobile.workflowRuns.nodeFilter')">
            <button
              v-for="tab in nodeFilterTabs"
              :key="tab.value"
              type="button"
              role="tab"
              class="m-tab"
              :class="{ 'm-tab--active': nodeFilter === tab.value }"
              :aria-selected="nodeFilter === tab.value"
              @click="nodeFilter = tab.value"
            >
              <span class="m-tab__label">{{ t(tab.labelKey) }}</span>
              <span v-if="tab.count > 0" class="m-tab__badge" :class="nodeBadgeTone(tab.value)">
                {{ tab.count > 99 ? '99+' : tab.count }}
              </span>
            </button>
          </div>

          <!-- 原生竖向节点时间线 -->
          <div v-if="filteredNodes.length === 0" class="m-empty">
            {{ t('mobile.common.emptyForSearch') }}
          </div>
          <div v-else class="m-wf-timeline">
            <div v-for="(node, idx) in filteredNodes" :key="node.nodeCode || idx" class="m-wf-node">
              <div class="m-wf-node__rail" aria-hidden="true">
                <span :class="['m-wf-node__dot', dotToneClass(executionNodeDisplayStatus(node))]" />
                <span v-if="idx < filteredNodes.length - 1" class="m-wf-node__line" />
              </div>

              <div
                :class="[
                  'm-card',
                  'm-wf-node__card',
                  chipToCardTone(statusChipClass(executionNodeDisplayStatus(node))),
                ]"
              >
                <div class="m-card__row">
                  <div class="m-card__title">{{ node.nodeName || node.nodeCode }}</div>
                  <span :class="['m-chip', statusChipClass(executionNodeDisplayStatus(node))]">
                    {{ statusText(executionNodeDisplayStatus(node)) }}
                  </span>
                </div>
                <div
                  v-if="node.nodeCode && node.nodeName && node.nodeName !== node.nodeCode"
                  class="m-card__sub m-mono"
                >
                  {{ node.nodeCode }}
                </div>

                <div class="m-card__meta">
                  <div v-if="node.activeSteps?.length" class="m-card__meta-wide">
                    <span class="m-card__meta-key">{{ t('workflowProgress.steps') }}</span>
                    {{ node.activeSteps.join(', ') }}
                  </div>
                  <div v-if="partitionSummary(node)">
                    <span class="m-card__meta-key">{{ t('workflowProgress.partitions') }}</span>
                    {{ partitionSummary(node) }}
                  </div>
                  <div v-if="node.jobInstanceId">
                    <span class="m-card__meta-key">{{ t('workflowProgress.createdTasks') }}</span>
                    {{ `${node.finishedTasks ?? 0} / ${node.createdTasks ?? 0}` }}
                  </div>
                </div>

                <div v-if="node.errorCode || node.skipReasonCode" class="m-wf-node__err">
                  {{ node.errorCode || node.skipReasonCode }}
                </div>

                <div v-if="node.jobInstanceId" class="m-wf-node__foot">
                  <router-link :to="`/m/jobs/${node.jobInstanceId}`" class="m-inline-pill">
                    <span>{{ t('workflowProgress.job') }} #{{ node.jobInstanceId }}</span>
                    <ChevronRight :size="13" aria-hidden="true" />
                  </router-link>
                </div>
              </div>
            </div>
          </div>
        </template>
      </template>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ChevronRight, OctagonX, Pause, Play } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import LiveStatusBadge from '@/components/common/LiveStatusBadge.vue'
  import { fmtDatetime } from '@/utils/datetime'
  import { confirmActionSheet } from '@/layout-mobile/MActionSheet'
  import { chipToCardTone } from './mobileCardTone'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermission } from '@/composables/usePermission'
  import { useWorkflowExecutionProgress } from '@/composables/useWorkflowExecutionProgress'
  import { pauseWorkflowRun, resumeWorkflowRun, terminateWorkflowRun } from '@/api/workflowRuns'
  import { executionNodeDisplayStatus, executionTotals } from '@/utils/workflowExecutionGraph'
  import type { components } from '@/types/api.generated'

  type ExecutionNode = components['schemas']['WorkflowExecutionNodeProgress']
  type NodeFilter = 'all' | 'attention' | 'running' | 'done'

  const { t, te } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const tenant = useTenantStore()
  const { canWriteSystem } = usePermission()

  const runId = computed(() => Number(route.params.id))
  const validRunId = computed(() => Number.isSafeInteger(runId.value) && runId.value > 0)
  const effectiveRunId = computed(() => (validRunId.value ? runId.value : 0))

  const { progress, loading, error, status, refresh } = useWorkflowExecutionProgress(
    () => tenant.tenantId,
    effectiveRunId,
  )

  const acting = ref(false)
  const nodeFilter = ref<NodeFilter>('all')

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
      { value: 'all' as NodeFilter, labelKey: 'mobile.workflowRuns.tabAll', count: all.length },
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
    const key = `workflowProgress.status.${status}`
    return te(key) ? t(key) : status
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
    if (status === 'PAUSED' || status === 'WAITING' || status === 'PENDING')
      return 'm-chip--warning'
    if (status === 'RUNNING' || status === 'DISPATCHED') return 'm-chip--info'
    return ''
  }

  function dotToneClass(status?: string) {
    if (status === 'SUCCESS' || status === 'COMPLETED') return 'm-wf-node__dot--ok'
    if (
      status === 'FAILED' ||
      status === 'PARTIAL_FAILED' ||
      status === 'TERMINATED' ||
      status === 'CANCELLED'
    ) {
      return 'm-wf-node__dot--danger'
    }
    if (status === 'RUNNING' || status === 'DISPATCHED') return 'm-wf-node__dot--info'
    if (status === 'PAUSED' || status === 'WAITING') return 'm-wf-node__dot--warn'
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
  .m-wf-live {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-xs) var(--space-sm);
    margin-bottom: var(--space-sm);
  }

  .m-wf-live__timestamp {
    flex-basis: 100%;
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-xs);
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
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
    font-size: 15px;
    font-weight: 700;
    color: var(--ios-label);
    font-variant-numeric: tabular-nums;
  }

  .m-wf-bar {
    height: 7px;
    margin-top: 10px;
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
    gap: 6px;
    margin-top: 12px;
    padding-top: 10px;
    border-top: 0.5px solid var(--ios-separator);
  }

  .m-wf-stat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
  }

  .m-wf-stat__label {
    font-size: 11px;
    color: var(--ios-label-secondary);
  }

  .m-wf-stat__val {
    font-size: 14px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--ios-label);
  }

  .m-wf-stat__val--ok {
    color: var(--ios-green);
  }

  .m-wf-stat__val--info {
    color: var(--ios-blue);
  }

  .m-wf-timeline {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .m-wf-node {
    display: flex;
    gap: 10px;
    align-items: stretch;
  }

  .m-wf-node__rail {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 14px;
    flex-shrink: 0;
    padding-top: 18px;
  }

  .m-wf-node__dot {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    background: var(--ios-label-quaternary);
    flex-shrink: 0;
  }

  .m-wf-node__dot--ok {
    background: var(--ios-green);
  }

  .m-wf-node__dot--info {
    background: var(--ios-blue);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ios-blue) 22%, transparent);
  }

  .m-wf-node__dot--warn {
    background: var(--ios-orange);
  }

  .m-wf-node__dot--danger {
    background: var(--ios-red);
  }

  .m-wf-node__line {
    width: 2px;
    flex: 1;
    margin-top: 6px;
    border-radius: 999px;
    background: var(--ios-separator);
  }

  .m-wf-node__card {
    flex: 1;
    min-width: 0;
  }

  .m-wf-node__err {
    margin-top: 8px;
    padding: 6px 10px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--ios-red) 10%, transparent);
    color: var(--ios-red);
    font-size: 12px;
    line-height: 1.4;
    word-break: break-word;
  }

  .m-wf-node__foot {
    margin-top: 10px;
    display: flex;
    justify-content: flex-end;
  }
</style>
