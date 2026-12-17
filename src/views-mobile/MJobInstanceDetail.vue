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
      <div v-else-if="loadError" class="m-empty m-detail-load-error" role="alert">
        <div>{{ t('mobile.common.loadFail') }}</div>
        <button class="m-btn" type="button" @click="load">{{ t('common.retry') }}</button>
      </div>
      <div v-else-if="!row || !hasCurrentRow" class="m-empty">
        {{ t('mobile.jobDetail.empty') }}
      </div>

      <template v-else>
        <div :class="['m-card', chipToCardTone(statusChipClass(row.instanceStatus))]">
          <div class="m-card__row">
            <div class="m-card__title">{{ row.jobCode }}</div>
            <span :class="['m-chip', statusChipClass(row.instanceStatus)]">
              {{ resolveEnumLabel('instanceStatus', row.instanceStatus) }}
            </span>
          </div>
          <div class="m-card__sub m-detail-sub-row">
            <button
              type="button"
              class="m-copy-text m-mono"
              :aria-label="`${t('common.copy')} ${t('mobile.jobs.instanceNo')} ${row.instanceNo}`"
              @click.stop="copy(row.instanceNo, 'instanceNo')"
            >
              {{ row.instanceNo }}
            </button>
            <button
              type="button"
              class="m-inline-pill"
              :aria-label="t('mobile.common.shareSummary')"
              @click="shareJobSummary"
            >
              <Share2 :size="12" aria-hidden="true" />
              <span>{{ t('mobile.common.shareSummary') }}</span>
            </button>
            <AiTroubleshootButton
              variant="mobile-pill"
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
              <span>{{ fmt(row.startedAt) }}</span>
            </div>
            <div class="m-card__meta-wide m-card__meta-inline">
              <span class="m-card__meta-key">{{ t('mobile.jobs.finishedAt') }}</span>
              <span>{{ fmt(row.finishedAt) }}</span>
            </div>
            <div v-if="row.traceId" class="m-card__meta-wide">
              <div class="m-inline-head">
                <span class="m-card__meta-key">{{ t('mobile.jobs.traceId') }}</span>
                <button
                  type="button"
                  class="m-inline-pill"
                  @click="$router.push({ path: '/m/logs', query: { traceId: row.traceId } })"
                >
                  <ScrollText :size="13" aria-hidden="true" />
                  <span>{{ t('mobile.jobDetail.viewLogs') }}</span>
                </button>
              </div>
              <button
                type="button"
                class="m-copy-text m-mono"
                :aria-label="`${t('common.copy')} ${t('mobile.jobs.traceId')} ${row.traceId}`"
                @click.stop="copy(row.traceId, 'traceId')"
              >
                {{ row.traceId }}
              </button>
            </div>
          </div>
          <div
            v-if="
              canWriteSystem &&
              (row.instanceStatus === 'RUNNING' ||
                row.instanceStatus === 'PAUSED' ||
                row.instanceStatus === 'FAILED' ||
                row.instanceStatus === 'PARTIAL_FAILED')
            "
            class="m-card__actions"
          >
            <button
              v-if="row.instanceStatus === 'RUNNING' || row.instanceStatus === 'PAUSED'"
              class="m-btn m-btn--plain-danger"
              :disabled="writesFrozen"
              @click="terminate"
            >
              <OctagonX :size="16" aria-hidden="true" />
              {{ t('mobile.jobs.terminate') }}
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

        <JobInstanceDiagnosisPanel
          v-if="row?.id"
          :instance-id="row.id"
          :instance-status="row.instanceStatus"
          mobile
        />

        <div class="m-card">
          <div class="m-card__title m-section-title">
            {{ t('mobile.jobDetail.sectionSteps') }}
          </div>
          <MSkeleton v-if="stepsLoading" :count="2" />
          <div v-else-if="stepsError" class="m-empty m-step-load-error" role="alert">
            <div>{{ t('mobile.common.loadFail') }}</div>
            <button class="m-btn" type="button" @click="retrySteps">{{ t('common.retry') }}</button>
          </div>
          <div v-else-if="steps.length === 0" class="m-empty">
            {{ t('mobile.jobDetail.stepEmpty') }}
          </div>
          <div v-else class="m-step-list">
            <div v-for="s in steps" :key="s.id" class="m-step">
              <div class="m-card__row">
                <div class="m-step__title">{{ s.stepCode }}</div>
                <span :class="['m-chip', stepChipClass(s.stepStatus)]">
                  {{ resolveEnumLabel('partitionStatus', s.stepStatus) }}
                </span>
              </div>
              <div class="m-step__meta">
                <span>{{ t('mobile.jobDetail.stepRetryCount') }} · {{ s.retryCount }}</span>
                <span v-if="s.startedAt">
                  {{ t('mobile.jobDetail.stepStartedAt') }} · {{ fmt(s.startedAt) }}
                </span>
                <span v-if="s.finishedAt">
                  {{ t('mobile.jobDetail.stepFinishedAt') }} · {{ fmt(s.finishedAt) }}
                </span>
              </div>
              <div v-if="s.errorCode || s.errorMessage" class="m-step__err">
                <span v-if="s.errorCode" class="m-step__err-code">[{{ s.errorCode }}]</span>
                {{ s.errorMessage }}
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
                <span>{{
                  heartbeatLatest.heartbeatAt ? fmt(heartbeatLatest.heartbeatAt) : '—'
                }}</span>
              </div>
              <div
                v-if="heartbeatLatest.cancelRequested"
                class="m-card__meta-wide m-card__meta-inline"
              >
                <span class="m-card__meta-key">{{ t('heartbeatPanel.cancelRequested') }}</span>
                <span>✓</span>
              </div>
            </div>
            <details v-if="heartbeatLatest.details" class="m-details">
              <summary>{{ t('mJobDetail.heartbeatRaw') }}</summary>
              <JsonPreview :data="heartbeatLatest.details" />
            </details>
            <div v-else class="m-card__sub">{{ t('heartbeatPanel.noDetailsBody') }}</div>
          </template>
        </div>

        <div class="m-card">
          <div class="m-card__title m-section-title">
            {{ t('jobInstanceDetail.paramsSnapshot') }}
          </div>
          <JsonPreview :data="row.paramsSnapshot" />
        </div>

        <div class="m-card">
          <div class="m-card__title m-section-title">
            {{ t('jobInstanceDetail.resultSummary') }}
          </div>
          <JsonPreview
            :data="row.resultSummary"
            :initially-open="['FAILED', 'PARTIAL_FAILED', 'CANCELLED'].includes(row.instanceStatus)"
          />
        </div>
      </template>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { jobInstanceTriggerSource } from '@/utils/jobInstanceTrigger'
  import { computed, onActivated, onDeactivated, ref, watch } from 'vue'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { OctagonX, Pause, Play, RotateCcw, ScrollText, Share2 } from '@lucide/vue'
  import AiTroubleshootButton from '@/components/common/AiTroubleshootButton.vue'
  import JobInstanceDiagnosisPanel from '@/components/diagnosis/JobInstanceDiagnosisPanel.vue'
  import { ElMessage } from 'element-plus'
  import { confirmActionSheet } from '@/layout-mobile/MActionSheet'
  import { useMobileShare } from '@/layout-mobile/useMobileShare'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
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
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import { chipToCardTone } from './mobileCardTone'
  import type {
    ConsoleJobInstanceResponse,
    ConsoleJobStepInstanceResponse,
  } from '@/types/console-api'
  import { fmtDatetime } from '@/utils/datetime'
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

  const instanceId = () => Number(route.params.id)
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

  function fmt(ts?: string | null) {
    return fmtDatetime(ts)
  }

  function stepChipClass(s?: string) {
    if (s === 'SUCCESS' || s === 'COMPLETED') return 'm-chip--success'
    if (s === 'RUNNING') return 'm-chip--info'
    if (s === 'FAILED' || s === 'CANCELLED') return 'm-chip--danger'
    if (s === 'WAITING' || s === 'READY' || s === 'RETRYING') return 'm-chip--warning'
    return ''
  }

  function statusChipClass(s?: string) {
    switch (s) {
      case 'SUCCESS':
      case 'COMPLETED':
        return 'm-chip--success'
      case 'RUNNING':
        return 'm-chip--info'
      case 'FAILED':
      case 'CANCELLED':
        return 'm-chip--danger'
      case 'WAITING':
      case 'CREATED':
        return 'm-chip--warning'
      default:
        return ''
    }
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
      await loadSteps(id, expectedTenant, generation)
    } catch {
      if (isCurrentLoad(id, expectedTenant, generation)) {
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
      await instanceApi.retry(target.instanceNo, target.tenantId, target.jobCode, target.bizDate)
      if (!isTargetCurrent(target)) return
      ElMessage.success(t('mobile.jobDetail.retrySuccess'))
      goBack()
    } catch {
      /* cancelled */
    }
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
  // 详情页 URL 变化(/m/jobs/123 → /m/jobs/456)也要重拉
  watch(() => [route.params.id, route.query.tenantId], load)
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

  .m-step-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .m-step {
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid var(--m-border-subtle);
    background: var(--ios-fill-quaternary);
  }

  .m-step__title {
    min-width: 0;
    overflow-wrap: anywhere;
    font-weight: 600;
    font-size: 13.5px;
    color: var(--ios-label-primary);
  }

  .m-step__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    margin-top: 6px;
    font-size: 12px;
    color: var(--ios-label-secondary);
    font-variant-numeric: tabular-nums;
  }

  .m-step__err {
    margin-top: 8px;
    padding: 7px 10px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--ios-red) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--ios-red) 20%, transparent);
    color: var(--ios-red);
    font-size: 12px;
    line-height: 1.45;
    word-break: break-all;
  }

  .m-step__err-code {
    font-weight: 700;
    margin-right: 4px;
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
</style>
