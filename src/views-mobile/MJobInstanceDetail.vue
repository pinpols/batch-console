<template>
  <MPullRefresh :on-refresh="load">
    <div class="m-page">
      <el-alert
        v-if="!notificationContextAllowed"
        type="warning"
        show-icon
        :closable="false"
        :title="t('mobile.jobDetail.notificationTenantMismatch')"
      />
      <MSkeleton v-else-if="loading && !row" :count="3" />
      <MEmptyState
        v-else-if="loadError"
        class="m-detail-load-error"
        tone="error"
        :title="t('mobile.common.loadFail')"
        :primary-action-label="t('common.retry')"
        @primary="load"
      />
      <MEmptyState
        v-else-if="!row || !hasCurrentRow"
        :title="t('mobile.jobDetail.empty')"
        :primary-action-label="t('mobile.jobDetail.backToList')"
        @primary="goBack"
      />

      <template v-else>
        <!-- 顶置吸顶多 Tab：概览 / 诊断 / 步骤 / 参数，单屏清爽聚焦 -->
        <div
          ref="tablistRef"
          class="m-tabs m-detail-tabs"
          role="tablist"
          :aria-label="t('mobile.jobDetail.tabsAria')"
        >
          <button
            id="m-job-tab-overview"
            type="button"
            role="tab"
            :aria-selected="activeTab === 'overview'"
            aria-controls="m-job-panel-overview"
            :tabindex="activeTab === 'overview' ? 0 : -1"
            :class="['m-tab', { 'm-tab--active': activeTab === 'overview' }]"
            @click="activeTab = 'overview'"
            @keydown="onDetailTabKeydown($event, 'overview')"
          >
            <span class="m-tab__label">{{ t('mobile.jobDetail.tabOverview') }}</span>
          </button>
          <button
            id="m-job-tab-diagnosis"
            type="button"
            role="tab"
            :aria-selected="activeTab === 'diagnosis'"
            aria-controls="m-job-panel-diagnosis"
            :tabindex="activeTab === 'diagnosis' ? 0 : -1"
            :class="['m-tab', { 'm-tab--active': activeTab === 'diagnosis' }]"
            @click="activeTab = 'diagnosis'"
            @keydown="onDetailTabKeydown($event, 'diagnosis')"
          >
            <span class="m-tab__label">{{ t('mobile.jobDetail.tabDiagnosis') }}</span>
          </button>
          <button
            id="m-job-tab-steps"
            type="button"
            role="tab"
            :aria-selected="activeTab === 'steps'"
            aria-controls="m-job-panel-steps"
            :tabindex="activeTab === 'steps' ? 0 : -1"
            :class="['m-tab', { 'm-tab--active': activeTab === 'steps' }]"
            @click="activeTab = 'steps'"
            @keydown="onDetailTabKeydown($event, 'steps')"
          >
            <span class="m-tab__label">{{ t('mobile.jobDetail.tabSteps') }}</span>
            <span
              v-if="steps.length > 0"
              :class="['m-tab__badge', { 'm-tab__badge--danger': hasFailedSteps }]"
            >
              {{ steps.length }}
            </span>
          </button>
          <button
            id="m-job-tab-payload"
            type="button"
            role="tab"
            :aria-selected="activeTab === 'payload'"
            aria-controls="m-job-panel-payload"
            :tabindex="activeTab === 'payload' ? 0 : -1"
            :class="['m-tab', { 'm-tab--active': activeTab === 'payload' }]"
            @click="activeTab = 'payload'"
            @keydown="onDetailTabKeydown($event, 'payload')"
          >
            <span class="m-tab__label">{{ t('mobile.jobDetail.tabPayload') }}</span>
          </button>
        </div>

        <div
          id="m-job-panel-overview"
          v-show="activeTab === 'overview'"
          role="tabpanel"
          aria-labelledby="m-job-tab-overview"
          class="m-detail-tabpanel"
        >
          <div :class="['m-card', chipToCardTone(statusChipClass(row.instanceStatus))]">
            <div class="m-card__row">
              <div class="m-card__title">{{ row.jobCode }}</div>
              <div class="m-job-detail-head-right">
                <AiTroubleshootButton
                  v-if="shouldShowAiTroubleshootForStatus(row.instanceStatus)"
                  variant="mobile-pill"
                  object-type="JOB_INSTANCE"
                  :object-id="row.id"
                  page-type="job-instance"
                  :label="`${row.jobCode} #${row.id}`"
                  :prompt="t('aiChat.starterJobFailPrompt')"
                />
                <span :class="['m-chip', statusChipClass(row.instanceStatus)]">
                  {{ resolveEnumLabel('instanceStatus', row.instanceStatus) }}
                </span>
              </div>
            </div>
            <div class="m-card__sub">
              <button
                type="button"
                class="m-copy-text m-mono"
                :aria-label="`${t('common.copy')} ${t('mobile.jobs.instanceNo')} ${row.instanceNo}`"
                @click.stop="copy(row.instanceNo, 'instanceNo')"
              >
                {{ row.instanceNo }}
              </button>
            </div>
            <div class="m-card__meta">
              <div><span class="m-card__meta-key">ID</span>{{ row.id }}</div>
              <div>
                <span class="m-card__meta-key">{{ t('mobile.jobs.bizDate') }}</span
                >{{ row.bizDate }}
              </div>
              <div>
                <span class="m-card__meta-key">{{ t('mobile.jobs.trigger') }}</span>
                {{ resolveEnumLabel('triggerType', jobInstanceTriggerSource(row)) }}
              </div>
              <div>
                <span class="m-card__meta-key">{{ t('mobile.jobs.priority') }}</span
                >{{ row.priority }}
              </div>
              <div>
                <span class="m-card__meta-key">{{ t('mobile.jobs.queue') }}</span>
                {{ row.queueCode || '—' }}
              </div>
              <div>
                <span class="m-card__meta-key">{{ t('mobile.jobs.worker') }}</span>
                {{ row.workerGroup || '—' }}
              </div>
              <div class="m-card__meta-wide m-card__meta-inline">
                <span class="m-card__meta-key">{{ t('mobile.jobs.startedAt') }}</span>
                <MRelativeTime :value="row.startedAt" />
              </div>
              <div class="m-card__meta-wide m-card__meta-inline">
                <span class="m-card__meta-key">{{ t('mobile.jobs.finishedAt') }}</span>
                <MRelativeTime :value="row.finishedAt" />
              </div>
              <div v-if="parentWorkflowRunId" class="m-card__meta-wide m-card__meta-inline">
                <span class="m-card__meta-key">{{ t('mobile.jobDetail.parentWorkflowRun') }}</span>
                <button
                  type="button"
                  class="m-copy-text m-mono"
                  @click.stop="router.push(`/m/workflow/run/${parentWorkflowRunId}`)"
                >
                  #{{ parentWorkflowRunId }} · {{ t('mobile.jobDetail.openWorkflowRun') }}
                </button>
              </div>
              <div v-if="row.traceId" class="m-card__meta-wide m-card__meta-inline">
                <span class="m-card__meta-key">{{ t('mobile.jobs.traceId') }}</span>
                <button
                  type="button"
                  class="m-copy-text m-mono m-detail-trace-val"
                  :aria-label="`${t('common.copy')} ${t('mobile.jobs.traceId')} ${row.traceId}`"
                  @click.stop="copy(row.traceId, 'traceId')"
                >
                  {{ row.traceId }}
                </button>
              </div>
            </div>

            <!-- 底部统一操作栏：左（日志/分享图标按钮）+ 右（执行控制操作），单行平衡收口 -->
            <div class="m-detail-toolbar">
              <div class="m-detail-toolbar__utils">
                <button
                  v-if="row.traceId"
                  type="button"
                  class="m-detail-icon-btn"
                  :aria-label="t('mobile.jobDetail.viewLogs')"
                  :title="t('mobile.jobDetail.viewLogs')"
                  @click="router.push({ path: '/m/logs', query: { traceId: row.traceId } })"
                >
                  <ScrollText :size="15" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="m-detail-icon-btn"
                  :aria-label="t('mobile.common.shareSummary')"
                  :title="t('mobile.common.shareSummary')"
                  @click="shareJobSummary"
                >
                  <Share2 :size="15" aria-hidden="true" />
                </button>
              </div>

              <div
                v-if="
                  canWriteSystem &&
                  (row.instanceStatus === 'RUNNING' ||
                    row.instanceStatus === 'PAUSED' ||
                    row.instanceStatus === 'FAILED' ||
                    row.instanceStatus === 'PARTIAL_FAILED')
                "
                class="m-detail-toolbar__ops"
              >
                <button
                  v-if="row.instanceStatus === 'RUNNING' || row.instanceStatus === 'PAUSED'"
                  type="button"
                  class="m-btn"
                  :disabled="writesFrozen"
                  :aria-label="t('mobile.jobs.moreActions')"
                  @click="openMoreActions"
                >
                  <MoreHorizontal :size="16" aria-hidden="true" />
                  {{ t('mobile.jobs.moreActions') }}
                </button>
                <button
                  v-if="
                    (row.instanceStatus === 'FAILED' || row.instanceStatus === 'PARTIAL_FAILED') &&
                    hasFailedSteps
                  "
                  class="m-btn"
                  :disabled="writesFrozen"
                  @click="retryFailedPartitions"
                >
                  <RotateCcw :size="16" aria-hidden="true" />
                  {{ t('mobile.jobDetail.retryFailedSteps') }}
                </button>
                <button
                  v-if="row.instanceStatus === 'RUNNING'"
                  class="m-btn"
                  :disabled="writesFrozen"
                  @click="pause"
                >
                  <Pause :size="15" aria-hidden="true" />
                  {{ t('mobile.jobDetail.pause') }}
                </button>
                <button
                  v-if="row.instanceStatus === 'PAUSED'"
                  class="m-btn m-btn--primary"
                  :disabled="writesFrozen"
                  @click="resume"
                >
                  <Play :size="15" aria-hidden="true" />
                  {{ t('mobile.jobDetail.resume') }}
                </button>
                <button
                  v-if="row.instanceStatus === 'FAILED' || row.instanceStatus === 'PARTIAL_FAILED'"
                  class="m-btn m-btn--primary"
                  :disabled="writesFrozen"
                  @click="retry"
                >
                  <RotateCcw :size="16" aria-hidden="true" />
                  {{ t('mobile.jobs.retry') }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div
          id="m-job-panel-diagnosis"
          v-show="activeTab === 'diagnosis'"
          role="tabpanel"
          aria-labelledby="m-job-tab-diagnosis"
          class="m-detail-tabpanel"
        >
          <JobInstanceDiagnosisPanel
            v-if="row?.id"
            :instance-id="row.id"
            :instance-status="row.instanceStatus"
            mobile
            hide-collapse
          />
        </div>

        <div
          id="m-job-panel-steps"
          v-show="activeTab === 'steps'"
          role="tabpanel"
          aria-labelledby="m-job-tab-steps"
          class="m-detail-tabpanel"
        >
          <MSkeleton v-if="stepsLoading" :count="2" />
          <MEmptyState
            v-else-if="stepsError"
            class="m-step-load-error"
            tone="error"
            compact
            :title="t('mobile.common.loadFail')"
            :primary-action-label="t('common.retry')"
            @primary="retrySteps"
          />
          <MEmptyState
            v-else-if="steps.length === 0"
            compact
            :title="t('mobile.jobDetail.stepEmpty')"
          />
          <div v-else class="m-step-cards">
            <div v-for="(s, idx) in steps" :key="s.id" class="m-card m-step-card">
              <div class="m-card__row">
                <div class="m-step__head">
                  <span class="m-step__idx">#{{ idx + 1 }}</span>
                  <div class="m-step__title">{{ s.stepCode }}</div>
                </div>
                <span :class="['m-chip', stepChipClass(s.stepStatus)]">
                  {{ resolveEnumLabel('partitionStatus', s.stepStatus) }}
                </span>
              </div>
              <div class="m-card__meta m-step__meta-grid">
                <div>
                  <span class="m-card__meta-key">{{ t('mobile.jobDetail.stepRetryCount') }}</span>
                  <span>{{ s.retryCount }}</span>
                </div>
                <div>
                  <span class="m-card__meta-key">{{ t('mobile.jobDetail.stepDuration') }}</span>
                  <span>{{ formatStepDuration(s.startedAt, s.finishedAt) }}</span>
                </div>
                <div v-if="s.startedAt" class="m-card__meta-wide m-card__meta-inline">
                  <span class="m-card__meta-key">{{ t('mobile.jobDetail.stepStartedAt') }}</span>
                  <MRelativeTime :value="s.startedAt" />
                </div>
                <div v-if="s.finishedAt" class="m-card__meta-wide m-card__meta-inline">
                  <span class="m-card__meta-key">{{ t('mobile.jobDetail.stepFinishedAt') }}</span>
                  <MRelativeTime :value="s.finishedAt" />
                </div>
              </div>
              <div v-if="s.errorCode || s.errorMessage" class="m-step__err">
                <div class="m-step__err-head">
                  <span v-if="s.errorCode" class="m-step__err-code">{{ s.errorCode }}</span>
                  <span
                    v-if="splitReadableErrorText(s.errorMessage).summary"
                    class="m-step__err-summary"
                  >
                    {{ splitReadableErrorText(s.errorMessage).summary }}
                  </span>
                </div>
                <div
                  v-if="splitReadableErrorText(s.errorMessage).detail"
                  class="m-step__err-detail"
                >
                  {{ splitReadableErrorText(s.errorMessage).detail }}
                </div>
              </div>
            </div>
          </div>

          <div v-if="heartbeatTaskId" class="m-card">
            <div class="m-card__row">
              <div class="m-card__title">{{ t('mJobDetail.heartbeatTitle') }}</div>
              <span v-if="heartbeatLoading" class="m-card__sub">{{
                t('mobile.common.loading')
              }}</span>
              <span v-else-if="heartbeatPercent !== null" class="m-progress__pct">
                {{ heartbeatPercent }}%
              </span>
            </div>
            <div v-if="heartbeatNotFound" class="m-card__sub">
              {{ t('heartbeatPanel.notFoundBody') }}
            </div>
            <template v-else-if="heartbeatLatest">
              <div v-if="heartbeatPercent !== null" class="m-progress">
                <div class="m-progress__bar" :style="{ width: heartbeatPercent + '%' }" />
              </div>
              <div class="m-card__meta">
                <div class="m-card__meta-wide m-card__meta-inline">
                  <span class="m-card__meta-key">{{ t('heartbeatPanel.heartbeatAt') }}</span>
                  <MRelativeTime :value="heartbeatLatest.heartbeatAt" />
                </div>
                <div
                  v-if="heartbeatLatest.cancelRequested"
                  class="m-card__meta-wide m-card__meta-inline"
                >
                  <span class="m-card__meta-key">{{ t('heartbeatPanel.cancelRequested') }}</span>
                  <span>✓</span>
                </div>
              </div>
              <details v-if="hasUsableHeartbeatDetails" class="m-heartbeat-details">
                <summary class="m-heartbeat-details__summary">
                  {{ t('mJobDetail.heartbeatRaw') }}
                </summary>
                <MJsonCard
                  flat
                  class="m-heartbeat-json"
                  :title="t('mJobDetail.heartbeatRaw')"
                  :data="heartbeatLatest.details"
                />
              </details>
            </template>
          </div>
        </div>

        <div
          id="m-job-panel-payload"
          v-show="activeTab === 'payload'"
          role="tabpanel"
          aria-labelledby="m-job-tab-payload"
          class="m-detail-tabpanel"
        >
          <MJsonCard
            :title="t('jobInstanceDetail.paramsSnapshot')"
            :subtitle="t('mobile.jobDetail.paramsSubtitle')"
            :data="row.paramsSnapshot"
            :empty-text="t('mobile.jobDetail.paramsEmpty')"
          />
          <MJsonCard
            :title="t('jobInstanceDetail.resultSummary')"
            :subtitle="t('mobile.jobDetail.resultSubtitle')"
            :data="row.resultSummary"
            :empty-text="t('mobile.jobDetail.resultEmpty')"
          />
        </div>
      </template>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { jobInstanceTriggerSource } from '@/utils/jobInstanceTrigger'
  import { shouldShowAiTroubleshootForStatus } from '@/utils/aiTroubleshootEligibility'
  import AiTroubleshootButton from '@/components/ai/AiTroubleshootButton.vue'
  import { splitReadableErrorText } from './mobileErrorText'
  import { computed, onActivated, onDeactivated, ref, watch } from 'vue'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { MoreHorizontal, Pause, Play, RotateCcw, ScrollText, Share2 } from '@lucide/vue'
  import JobInstanceDiagnosisPanel from '@/components/diagnosis/JobInstanceDiagnosisPanel.vue'
  import { ElMessage } from 'element-plus'
  import { confirmActionSheet, presentActionMenu } from '@/layout-mobile/MActionSheet'
  import { useMobileShare } from '@/layout-mobile/useMobileShare'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import { completeTaskPhaseForCurrentPath, currentTaskPath } from '@/utils/taskPerformance'
  import { useSmartBack } from '@/composables/useSmartBack'
  import { useCopy } from '@/composables/useCopy'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { instanceApi } from '@/api/instance'
  import {
    getTaskHeartbeatDetails,
    extractProgressPercent,
    type TaskHeartbeatDetails,
  } from '@/api/taskHeartbeat'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MEmptyState from '@/layout-mobile/MEmptyState.vue'
  import MRelativeTime from '@/layout-mobile/MRelativeTime.vue'
  import MJsonCard from './components/MJsonCard.vue'
  import { chipToCardTone } from './mobileCardTone'
  import { jobInstanceStatusChipClass, jobStepStatusChipClass } from './mobileJobStatus'
  import type {
    ConsoleJobInstanceResponse,
    ConsoleJobStepInstanceResponse,
  } from '@/types/console-api'
  import { fmtDuration } from '@/utils/datetime'
  import { safeParseJson } from '@/utils/safeJson'
  import { resolveRerunCommandReceipt } from '@/views/monitor/composables/rerunCommandReceipt'
  import { notificationTenantMatches } from './mobileJobTarget'

  const { t, te } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const tenant = useTenantStore()
  const { canWriteSystem } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  const { copy } = useCopy()
  const { shareDiagnosticSummary } = useMobileShare()

  function shareJobSummary() {
    if (!row.value) return
    const item = row.value
    const statusLabel = resolveEnumLabel('instanceStatus', item.instanceStatus)
    void shareDiagnosticSummary({
      title: `${item.jobCode} (${statusLabel})`,
      lines: [
        `${t('mobile.appBar.tenant')}: ${tenant.tenantId} · ${t('mobile.jobs.bizDate')}: ${item.bizDate}`,
        `${t('mobile.jobs.instanceNo')}: ${item.instanceNo}`,
        item.traceId ? `${t('mobile.jobs.traceId')}: ${item.traceId}` : null,
      ],
    })
  }
  const goBack = useSmartBack('/m/jobs')

  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  import { useEnumLabel } from '@/composables/useEnumLabel'
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })
  const loading = ref(false)
  const loadError = ref(false)
  const row = ref<ConsoleJobInstanceResponse | null>(null)
  const steps = ref<ConsoleJobStepInstanceResponse[]>([])
  const stepsLoading = ref(false)
  const stepsError = ref(false)
  const DETAIL_TABS = ['overview', 'diagnosis', 'steps', 'payload'] as const
  type DetailTab = (typeof DETAIL_TABS)[number]
  function resolveExplicitTabQuery(): DetailTab | null {
    const raw = Array.isArray(route.query?.tab) ? route.query.tab[0] : route.query?.tab
    if (typeof raw !== 'string') return null
    const trimmed = raw.trim() as DetailTab
    return DETAIL_TABS.includes(trimmed) ? trimmed : null
  }
  const activeTab = ref<DetailTab>(resolveExplicitTabQuery() ?? 'overview')
  let autoSelectedTabForId: number | null = null
  const tablistRef = ref<HTMLElement | null>(null)

  function onDetailTabKeydown(event: KeyboardEvent, current: DetailTab) {
    const idx = DETAIL_TABS.indexOf(current)
    let nextIdx = -1
    if (event.key === 'ArrowRight') {
      nextIdx = (idx + 1) % DETAIL_TABS.length
    } else if (event.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + DETAIL_TABS.length) % DETAIL_TABS.length
    } else if (event.key === 'Home') {
      nextIdx = 0
    } else if (event.key === 'End') {
      nextIdx = DETAIL_TABS.length - 1
    } else {
      return
    }
    event.preventDefault()
    const nextTab = DETAIL_TABS[nextIdx]
    activeTab.value = nextTab
    const targetBtn = tablistRef.value?.querySelector<HTMLButtonElement>(`#m-job-tab-${nextTab}`)
    targetBtn?.focus()
  }

  const instanceId = () => Number(route.params.id)
  /** 从路由参数或参数快照提取所属工作流运行 ID，支持从作业详情双向返回工作流运行页（IA-05）。 */
  const parentWorkflowRunId = computed<number | null>(() => {
    const qRaw = Array.isArray(route.query?.workflowRunId)
      ? route.query.workflowRunId[0]
      : route.query?.workflowRunId
    const qId = Number(qRaw)
    if (Number.isSafeInteger(qId) && qId > 0) return qId
    const snap = row.value?.paramsSnapshot
    if (snap) {
      const parsed = typeof snap === 'string' ? safeParseJson(snap) : snap
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const snapId = Number((parsed as Record<string, unknown>).workflowRunId)
        if (Number.isSafeInteger(snapId) && snapId > 0) return snapId
      }
    }
    return null
  })
  const notificationContextAllowed = computed(() =>
    notificationTenantMatches(route.query.tenantId, tenant.tenantId),
  )
  let loadGeneration = 0
  const loadedTenant = ref('')
  const hasCurrentRow = computed(() => currentTarget() !== null)

  function currentTarget() {
    const detail = row.value
    if (!detail) return null
    const currentDetailMatchesRoute =
      notificationContextAllowed.value &&
      loadedTenant.value === tenant.tenantId &&
      typeof detail.id === 'number' &&
      detail.id === instanceId()
    if (!currentDetailMatchesRoute) return null
    return {
      id: detail.id,
      tenantId: loadedTenant.value,
      instanceNo: detail.instanceNo,
      jobCode: detail.jobCode,
      bizDate: detail.bizDate,
    }
  }
  function isTargetCurrent(target: { id: number; tenantId: string }) {
    const current = currentTarget()
    return !!current && current.id === target.id && current.tenantId === target.tenantId
  }
  function isCurrentLoad(id: number, expectedTenant: string, generation: number) {
    return (
      generation === loadGeneration &&
      id === instanceId() &&
      expectedTenant === tenant.tenantId &&
      notificationContextAllowed.value
    )
  }

  const stepChipClass = jobStepStatusChipClass

  const statusChipClass = jobInstanceStatusChipClass

  function formatStepDuration(startedAt?: string | null, finishedAt?: string | null): string {
    if (!startedAt || !finishedAt) return '—'
    const diffMs = Date.parse(finishedAt) - Date.parse(startedAt)
    if (!Number.isFinite(diffMs) || diffMs < 0) return '—'
    return fmtDuration(diffMs)
  }

  async function loadSteps(id: number, expectedTenant: string, generation: number) {
    stepsLoading.value = true
    stepsError.value = false
    try {
      const list = (await instanceApi.partitions(
        id,
        expectedTenant,
      )) as ConsoleJobStepInstanceResponse[]
      if (isCurrentLoad(id, expectedTenant, generation))
        steps.value = Array.isArray(list) ? list : []
    } catch {
      if (isCurrentLoad(id, expectedTenant, generation)) {
        steps.value = []
        stepsError.value = true
      }
    } finally {
      if (isCurrentLoad(id, expectedTenant, generation)) stepsLoading.value = false
    }
  }

  function retrySteps() {
    const target = currentTarget()
    if (target && !stepsLoading.value) void loadSteps(target.id, target.tenantId, loadGeneration)
  }

  const isPageActive = ref(true)
  onActivated(() => {
    isPageActive.value = true
  })
  onDeactivated(() => {
    isPageActive.value = false
  })

  function isJobDetailRoute() {
    return !route.path || route.path.startsWith('/m/jobs/')
  }

  async function load() {
    if (!isPageActive.value || !isJobDetailRoute()) return
    const taskPath = currentTaskPath()
    const generation = ++loadGeneration
    const id = instanceId()
    const expectedTenant = tenant.tenantId
    row.value = null
    steps.value = []
    stepsLoading.value = false
    stepsError.value = false
    loadError.value = false
    loadedTenant.value = ''
    loading.value = false
    const instanceIdIsValid = Number.isSafeInteger(id) && id > 0
    if (!instanceIdIsValid || !notificationContextAllowed.value) return
    loading.value = true
    try {
      const detail = await instanceApi.detail(id, expectedTenant)
      if (!isCurrentLoad(id, expectedTenant, generation)) return
      const hasTenantMismatch = Boolean(
        detail && detail.tenantId && detail.tenantId !== expectedTenant,
      )
      if (!detail) return
      if (hasTenantMismatch) throw new Error('Job tenant mismatch')
      row.value = detail
      loadedTenant.value = expectedTenant
      // 同一实例首次加载时应用显式 tab 或失败态默认诊断页签，后续下拉刷新保留用户手动切换的页签
      if (autoSelectedTabForId !== detail.id) {
        autoSelectedTabForId = detail.id
        const explicitTab = resolveExplicitTabQuery()
        if (explicitTab) {
          activeTab.value = explicitTab
        } else if (
          detail.instanceStatus === 'FAILED' ||
          detail.instanceStatus === 'PARTIAL_FAILED'
        ) {
          activeTab.value = 'diagnosis'
        } else {
          activeTab.value = 'overview'
        }
      }
      completeTaskPhaseForCurrentPath('detail-actionable', 'success', taskPath)
      await loadSteps(id, expectedTenant, generation)
    } catch {
      if (isCurrentLoad(id, expectedTenant, generation)) {
        completeTaskPhaseForCurrentPath('detail-actionable', 'failure', taskPath)
        row.value = null
        loadedTenant.value = ''
        loadError.value = true
      }
    } finally {
      if (isCurrentLoad(id, expectedTenant, generation)) loading.value = false
    }
  }

  async function retry() {
    if (!canWriteSystem.value) return
    const target = currentTarget()
    if (!target) return
    try {
      await confirmActionSheet(
        `${t('mobile.jobs.retry')} ${target.instanceNo}?`,
        t('mobile.jobs.retry'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
      if (!isTargetCurrent(target) || !canWriteSystem.value) return
      const commandNo = await instanceApi.retry(
        target.instanceNo,
        target.tenantId,
        target.jobCode,
        target.bizDate,
      )
      if (!isTargetCurrent(target)) return
      if (
        typeof commandNo === 'string' &&
        commandNo.trim() &&
        typeof instanceApi.getCompensationCommandStatus === 'function'
      ) {
        const receipt = await resolveRerunCommandReceipt({
          commandNo,
          tenantId: target.tenantId,
          isCurrent: () => isTargetCurrent(target),
          fetchStatus: (cmdNo, tId) => instanceApi.getCompensationCommandStatus(cmdNo, tId, true),
        })
        if (!receipt || !isTargetCurrent(target)) return
        if (receipt.kind === 'materialized') {
          const instanceLabel = receipt.newInstanceNo || `#${receipt.newJobInstanceId}`
          ElMessage.success(
            t('monitor.rerunMaterializedMessage', {
              code: target.jobCode,
              newInstance: instanceLabel,
              commandNo: receipt.commandNo,
            }),
          )
          void router.push(`/m/jobs/${receipt.newJobInstanceId}`)
          return
        }
        if (receipt.kind === 'failed') {
          const reason =
            receipt.errorMessage?.trim() || receipt.errorCode?.trim() || receipt.commandStatus
          ElMessage.error(t('monitor.rerunCommandFailed', { commandNo: receipt.commandNo, reason }))
          return
        }
        if (receipt.kind === 'pending') {
          ElMessage.success(
            t('monitor.rerunPendingMessage', {
              no: target.instanceNo,
              code: target.jobCode,
              commandNo: receipt.commandNo,
            }),
          )
          void router.push({
            path: '/m/jobs',
            query: { exactJobCode: target.jobCode, bizDate: target.bizDate },
          })
          return
        }
      }
      ElMessage.success(t('mobile.jobDetail.retrySuccess'))
      goBack()
    } catch {
      /* cancelled */
    }
  }

  async function openMoreActions() {
    if (!canWriteSystem.value || writesFrozen.value) return
    const picked = await presentActionMenu({
      title: t('mobile.jobDetail.moreActionsTitle'),
      cancelText: t('common.cancel'),
      items: [{ id: 'terminate', label: t('mobile.jobs.terminate'), style: 'destructive' }],
    })
    if (picked === 'terminate') await terminate()
  }

  async function terminate() {
    if (!canWriteSystem.value) return
    const target = currentTarget()
    if (!target) return
    try {
      await confirmActionSheet(
        `${t('mobile.jobs.terminate')} ${target.instanceNo}?`,
        t('mobile.jobs.terminate'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
      if (!isTargetCurrent(target) || !canWriteSystem.value) return
      await instanceApi.terminate(target.id, target.tenantId)
      if (!isTargetCurrent(target)) return
      ElMessage.success(t('mobile.jobDetail.terminateSuccess'))
      await load()
    } catch {
      /* cancelled */
    }
  }

  const hasFailedSteps = computed(() => steps.value.some((s) => s.stepStatus === 'FAILED'))

  async function pause() {
    const target = currentTarget()
    if (!target || !canWriteSystem.value) return
    try {
      await confirmActionSheet(
        t('mobile.jobDetail.confirmPause', { code: target.jobCode }),
        t('mobile.jobDetail.pause'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
      if (!isTargetCurrent(target) || !canWriteSystem.value) return
      await instanceApi.pause(target.id, target.tenantId)
      if (!isTargetCurrent(target)) return
      ElMessage.success(t('mobile.jobDetail.pauseSuccess'))
      await load()
    } catch {
      /* cancelled */
    }
  }

  async function resume() {
    const target = currentTarget()
    if (!target || !canWriteSystem.value) return
    try {
      await confirmActionSheet(
        t('mobile.jobDetail.confirmResume', { code: target.jobCode }),
        t('mobile.jobDetail.resume'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
      if (!isTargetCurrent(target) || !canWriteSystem.value) return
      await instanceApi.resume(target.id, target.tenantId)
      if (!isTargetCurrent(target)) return
      ElMessage.success(t('mobile.jobDetail.resumeSuccess'))
      await load()
    } catch {
      /* cancelled */
    }
  }

  async function retryFailedPartitions() {
    const target = currentTarget()
    if (!target || !canWriteSystem.value) return
    try {
      await confirmActionSheet(
        t('mobile.jobDetail.confirmRetryFailedSteps', { code: target.jobCode }),
        t('mobile.jobDetail.retryFailedSteps'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
      if (!isTargetCurrent(target) || !canWriteSystem.value) return
      await instanceApi.retryFailedPartitions(target.id, target.tenantId)
      if (!isTargetCurrent(target)) return
      ElMessage.success(t('mobile.jobDetail.retryFailedStepsSuccess'))
      await load()
    } catch {
      /* cancelled */
    }
  }

  // useTenantReload: setup 时 + 切租户 时 load(取代手写 onMounted + watch tenantId)
  useTenantReload(load)
  // 详情页 URL 变化(/m/jobs/123 → /m/jobs/456)也要重拉并重置页签状态
  watch(
    () => [route.params.id, route.query.tenantId],
    () => {
      autoSelectedTabForId = null
      activeTab.value = resolveExplicitTabQuery() ?? 'overview'
      void load()
    },
  )
  watch(
    () => route.query.tab,
    () => {
      const explicitTab = resolveExplicitTabQuery()
      if (explicitTab) activeTab.value = explicitTab
    },
  )
  // 实例非终态时短轮询 5s,看后端状态翻转。终态(SUCCESS/FAILED/...)轮询自动停。
  // useAutoRefresh 自身会处理 tab 不可见时暂停。
  const TERMINAL = new Set([
    'SUCCESS',
    'FAILED',
    'CANCELLED',
    'TERMINATED',
    'SKIPPED',
    'PARTIAL_FAILED',
    'SUCCESS_DRY_RUN',
    'FAILED_DRY_RUN',
  ])
  const isRunning = computed(() => !!row.value && !TERMINAL.has(row.value.instanceStatus || ''))
  useAutoRefresh(() => {
    if (isRunning.value) void load()
  }, 5_000)

  // C 区(SDK Phase 4 / FE 2-C):优先取 RUNNING 步骤的 jobTaskId,否则取最后一个(序号最大)
  const heartbeatTaskId = computed<number | null>(() => {
    const opts = steps.value.filter(
      (s) => typeof s.jobTaskId === 'number' && (s.jobTaskId as number) > 0,
    )
    if (opts.length === 0) return null
    const running = opts.find((s) => s.stepStatus === 'RUNNING')
    return (running?.jobTaskId ?? opts[opts.length - 1].jobTaskId) as number
  })
  const heartbeatLatest = ref<TaskHeartbeatDetails | null>(null)
  const heartbeatLoading = ref(false)
  const heartbeatNotFound = ref(false)
  const heartbeatPercent = computed(() => extractProgressPercent(heartbeatLatest.value?.details))
  const hasUsableHeartbeatDetails = computed(() => {
    const raw = heartbeatLatest.value?.details
    if (!raw || typeof raw !== 'object') return false
    const rec = raw as Record<string, unknown>
    const keys = Object.keys(rec)
    if (keys.length === 0) return false
    if ('nodeType' in rec && 'containerNode' in rec && 'missingNode' in rec) return false
    return true
  })

  let heartbeatGeneration = 0
  async function loadHeartbeat() {
    const generation = ++heartbeatGeneration
    const target = currentTarget()
    const id = heartbeatTaskId.value
    if (!id || !target) {
      heartbeatLatest.value = null
      heartbeatNotFound.value = false
      heartbeatLoading.value = false
      return
    }
    const current = () =>
      generation === heartbeatGeneration && id === heartbeatTaskId.value && isTargetCurrent(target)
    heartbeatLoading.value = true
    try {
      const result = await getTaskHeartbeatDetails(id, target.tenantId)
      if (!current()) return
      heartbeatNotFound.value = result === null
      heartbeatLatest.value = result
    } catch {
      if (current()) heartbeatLatest.value = null
    } finally {
      if (current()) heartbeatLoading.value = false
    }
  }

  watch(heartbeatTaskId, () => void loadHeartbeat(), { immediate: true })
  // 心跳跟随实例自动刷新一起拉(实例终态时也会跟随停)
  useAutoRefresh(() => {
    if (isRunning.value && heartbeatTaskId.value) void loadHeartbeat()
  }, 10_000)
</script>

<style scoped>
  .m-job-detail-head-right {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  .m-detail-sub-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .m-detail-sub-row .m-copy-text {
    flex: 1;
    min-width: 0;
  }
  .m-detail-load-error,
  .m-step-load-error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }
  .m-section-title {
    margin-bottom: 8px;
  }
  .m-step-cards {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .m-step-card {
    margin-top: 0;
  }

  .m-step__head {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .m-step__idx {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 20px;
    padding: 0 6px;
    border-radius: 6px;
    background: var(--ios-fill-quaternary);
    color: var(--ios-label-secondary);
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }

  .m-step__title {
    min-width: 0;
    overflow-wrap: anywhere;
    font-weight: 600;
    font-size: 13.5px;
    color: var(--ios-label-primary);
  }

  .m-step__meta-grid {
    margin-top: 8px;
  }

  .m-heartbeat-details {
    margin-top: 8px;
  }

  .m-heartbeat-details__summary {
    font-size: 12px;
    font-weight: 500;
    color: var(--ios-blue);
    cursor: pointer;
    list-style: none;
  }

  .m-heartbeat-details__summary::-webkit-details-marker {
    display: none;
  }

  .m-heartbeat-json {
    margin-top: 6px;
  }

  .m-step__err {
    margin-top: 8px;
    padding: 9px 10px;
    border-radius: 10px;
    background: var(--color-danger-soft);
    border: 1px solid color-mix(in srgb, var(--color-danger) 24%, transparent);
    border-left: 3px solid var(--color-danger);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .m-step__err-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .m-step__err-code {
    display: inline-flex;
    align-items: center;
    padding: 2px 7px;
    border-radius: 6px;
    background: color-mix(in srgb, var(--color-danger) 18%, transparent);
    color: var(--color-danger-text);
    font-family: var(--m-font-mono);
    font-size: 11px;
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: 0.01em;
  }

  .m-step__err-summary {
    font-size: 13px;
    font-weight: 600;
    line-height: 1.4;
    color: var(--ios-label-primary);
  }

  .m-step__err-detail {
    padding-top: 6px;
    border-top: 1px solid color-mix(in srgb, var(--color-danger) 16%, transparent);
    font-family: var(--m-font-mono);
    font-size: 11.5px;
    line-height: 1.5;
    color: var(--ios-label-secondary);
    overflow-wrap: break-word;
    user-select: text;
  }

  .m-progress {
    height: 6px;
    border-radius: 999px;
    background: var(--ios-fill-tertiary);
    overflow: hidden;
    margin: 10px 0 4px;
  }

  .m-progress__bar {
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, var(--ios-blue), var(--ios-blue-strong));
    transition: width 0.3s ease;
  }

  .m-progress__pct {
    color: var(--ios-blue);
    font-size: 13px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .m-detail-trace-val {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-detail-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: nowrap;
    gap: 8px;
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid var(--ios-separator);
  }

  .m-detail-toolbar__utils,
  .m-detail-toolbar__ops {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .m-detail-toolbar__ops {
    margin-left: auto;
  }

  .m-detail-toolbar__ops .m-btn {
    flex: 0 0 auto;
    height: 32px;
    min-height: 32px;
    padding: 0 12px;
    font-size: 12.5px;
    line-height: 1;
    white-space: nowrap;
  }

  .m-detail-toolbar__ops .m-btn svg {
    width: 14px;
    height: 14px;
  }

  .m-detail-tabpanel {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .m-detail-icon-btn {
    display: inline-grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 1px solid var(--ios-separator);
    border-radius: 50%;
    background: var(--ios-bg-elevated);
    color: var(--ios-blue);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .m-detail-icon-btn:active {
    transform: scale(0.94);
  }
</style>
