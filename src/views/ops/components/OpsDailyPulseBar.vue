<template>
  <section class="ops-pulse" :aria-label="t('opsPulse.ariaLabel')">
    <!-- 1. 今日作业与运行脉搏 + 同比变化 (A1 + C2) -->
    <div class="ops-pulse__cell">
      <div class="ops-pulse__ring" aria-hidden="true">
        <svg viewBox="0 0 40 40" class="ops-pulse__svg">
          <circle class="ops-pulse__track" cx="20" cy="20" r="16" />
          <circle
            class="ops-pulse__arc ops-pulse__arc--primary"
            cx="20"
            cy="20"
            r="16"
            :stroke-dasharray="ringDash(jobHealthyRatio)"
          />
        </svg>
        <span class="ops-pulse__ring-val">{{ jobRingText }}</span>
      </div>
      <div class="ops-pulse__meta">
        <div class="ops-pulse__head">
          <span class="ops-pulse__label">{{ t('opsPulse.todayCompletion') }}</span>
          <span
            v-if="jobDeltaBadge"
            class="ops-pulse__delta"
            :class="`ops-pulse__delta--${jobDeltaBadge.tone}`"
            :title="t('opsPulse.deltaVsYesterday')"
          >
            {{ jobDeltaBadge.text }}
          </span>
        </div>
        <div class="ops-pulse__sub">
          {{
            t('opsPulse.todayCompletionSub', {
              running: summary.runningJobs ?? 0,
              total: displayJobTotal,
            })
          }}
        </div>
      </div>
    </div>

    <!-- 2. SLA 达标率小环 + 百分点同比 (A1 + C2) -->
    <div class="ops-pulse__cell">
      <div class="ops-pulse__ring" aria-hidden="true">
        <svg viewBox="0 0 40 40" class="ops-pulse__svg">
          <circle class="ops-pulse__track" cx="20" cy="20" r="16" />
          <circle
            class="ops-pulse__arc"
            :class="`ops-pulse__arc--${slaTone}`"
            cx="20"
            cy="20"
            r="16"
            :stroke-dasharray="ringDash(slaRatio)"
          />
        </svg>
        <span class="ops-pulse__ring-val">{{ slaRingText }}</span>
      </div>
      <div class="ops-pulse__meta">
        <div class="ops-pulse__head">
          <span class="ops-pulse__label">{{ t('opsPulse.slaAttainment') }}</span>
          <span
            v-if="slaDeltaBadge"
            class="ops-pulse__delta"
            :class="`ops-pulse__delta--${slaDeltaBadge.tone}`"
            :title="t('opsPulse.deltaVsYesterday')"
          >
            {{ slaDeltaBadge.text }}
          </span>
        </div>
        <div class="ops-pulse__sub">
          <template v-if="slaTotal > 0">
            {{ t('opsPulse.slaSampleCount', { onTime: slaOnTime, total: slaTotal }) }}
          </template>
          <template v-else>{{ t('opsPulse.slaNoSamples') }}</template>
        </div>
      </div>
    </div>

    <!-- 3. Worker 节点状态分段条 + 槽位水位 (A1 + C3) -->
    <div class="ops-pulse__cell">
      <div class="ops-pulse__meta ops-pulse__meta--full">
        <div class="ops-pulse__head">
          <span class="ops-pulse__label">{{ t('opsPulse.workerFleet') }}</span>
          <span class="ops-pulse__inline-val">
            {{
              t('opsPulse.workerOnlineText', {
                online: workerOnline,
                total: workerTotal,
              })
            }}
          </span>
        </div>
        <div class="ops-pulse__segbar" aria-hidden="true">
          <span
            v-if="workerOnline > 0"
            class="ops-pulse__seg ops-pulse__seg--online"
            :style="{ width: `${workerPct(workerOnline)}%` }"
          />
          <span
            v-if="workerDraining > 0"
            class="ops-pulse__seg ops-pulse__seg--draining"
            :style="{ width: `${workerPct(workerDraining)}%` }"
          />
          <span
            v-if="workerOffline > 0"
            class="ops-pulse__seg ops-pulse__seg--offline"
            :style="{ width: `${workerPct(workerOffline)}%` }"
          />
        </div>
        <div class="ops-pulse__sub">
          <template v-if="capacityDenominator > 0">
            <span class="ops-pulse__slot-tag" :class="`ops-pulse__slot-tag--${slotTone}`">
              {{
                t('opsPulse.workerSlotText', {
                  used: capacityUsed,
                  max: capacityDenominator,
                  pct: capacityPctText,
                })
              }}
            </span>
          </template>
          <template v-else>{{ t('opsPulse.workerNoSlots') }}</template>
        </div>
      </div>
    </div>

    <!-- 4. 异常快捷胶囊 (A1) -->
    <div class="ops-pulse__cell ops-pulse__cell--actions">
      <div v-if="exceptionChips.length > 0" class="ops-pulse__chips">
        <button
          v-for="chip in exceptionChips"
          :key="chip.key"
          type="button"
          class="ops-pulse__chip"
          :class="`ops-pulse__chip--${chip.tone}`"
          @click="chip.action()"
        >
          <i class="ops-pulse__chip-dot" aria-hidden="true" />
          <span>{{ chip.label }}</span>
        </button>
      </div>
      <div v-else class="ops-pulse__healthy">
        <CircleCheck :size="15" aria-hidden="true" />
        <span>{{ t('opsPulse.statusHealthy') }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { CircleCheck } from '@lucide/vue'
  import type { ConsolePeriodComparisonResponse, WorkerCapacitySummary } from '@/api/dashboard'
  import type { ConsoleOpsSummaryResponse } from '@/types/console-api'

  const RING_CIRCUMFERENCE = 2 * Math.PI * 16

  const props = defineProps<{
    summary: ConsoleOpsSummaryResponse
    jobTotal?: number
    slaOnTime?: number
    slaTotal?: number
    workerCapacitySummary?: WorkerCapacitySummary | null
    periodComparison?: ConsolePeriodComparisonResponse | null
  }>()

  const emit = defineEmits<{
    navigate: [path: string]
    failedJobs: []
  }>()

  const { t } = useI18n({ useScope: 'global' })

  function ringDash(ratio: number) {
    const clamped = Math.max(0, Math.min(1, ratio))
    const filled = Math.round(clamped * RING_CIRCUMFERENCE * 10) / 10
    return `${filled} ${RING_CIRCUMFERENCE.toFixed(1)}`
  }

  const displayJobTotal = computed(() => {
    const todayTotal = props.periodComparison?.jobTotal?.current
    if (todayTotal != null && todayTotal > 0) return todayTotal
    if (props.jobTotal != null && props.jobTotal > 0) return props.jobTotal
    return Number(props.summary.runningJobs ?? 0) + Number(props.summary.failedJobs ?? 0)
  })

  const jobHealthyRatio = computed(() => {
    const total = displayJobTotal.value
    if (total <= 0) return 0
    const failed =
      props.periodComparison?.jobFailed?.current ?? Number(props.summary.failedJobs ?? 0)
    return Math.max(0, Math.min(1, (total - failed) / total))
  })

  const jobRingText = computed(() => {
    if (displayJobTotal.value <= 0) return '—'
    return `${Math.round(jobHealthyRatio.value * 100)}%`
  })

  const slaOnTime = computed(() => Math.max(0, Number(props.slaOnTime ?? 0)))
  const slaTotal = computed(() => Math.max(0, Number(props.slaTotal ?? 0)))
  const slaRatio = computed(() => (slaTotal.value > 0 ? slaOnTime.value / slaTotal.value : 0))
  const slaTone = computed<'success' | 'warning' | 'danger' | 'neutral'>(() => {
    if (slaTotal.value <= 0) return 'neutral'
    const pct = slaRatio.value * 100
    if (pct >= 99) return 'success'
    if (pct >= 95) return 'warning'
    return 'danger'
  })
  const slaRingText = computed(() => {
    if (slaTotal.value <= 0) return '—'
    const pct = Math.round(slaRatio.value * 1000) / 10
    return pct === 100 ? '100%' : `${pct}%`
  })

  const jobDeltaBadge = computed(() => {
    const metric = props.periodComparison?.jobTotal
    if (!metric) return null
    if (metric.delta === 0) return { text: t('opsPulse.deltaFlat'), tone: 'neutral' as const }
    if (metric.deltaPercent == null) {
      return { text: `+${metric.delta}`, tone: 'info' as const }
    }
    const sign = metric.deltaPercent > 0 ? '+' : ''
    return { text: `${sign}${metric.deltaPercent}%`, tone: 'info' as const }
  })

  const slaDeltaBadge = computed(() => {
    const rate = props.periodComparison?.slaAttainmentRate
    if (!rate || rate.deltaPoints == null) return null
    if (rate.deltaPoints === 0) return { text: t('opsPulse.deltaFlat'), tone: 'neutral' as const }
    const sign = rate.deltaPoints > 0 ? '+' : ''
    return {
      text: `${sign}${rate.deltaPoints}pp`,
      tone: rate.deltaPoints > 0 ? ('success' as const) : ('danger' as const),
    }
  })

  const workerOnline = computed(() => Number(props.summary.onlineWorkers ?? 0))
  const workerDraining = computed(() => Number(props.summary.drainingWorkers ?? 0))
  const workerOffline = computed(() => Number(props.summary.offlineWorkers ?? 0))
  const workerTotal = computed(
    () => workerOnline.value + workerDraining.value + workerOffline.value,
  )

  function workerPct(count: number) {
    if (workerTotal.value <= 0) return 0
    return Math.max(4, Math.round((count / workerTotal.value) * 100))
  }

  const capacityUsed = computed(() => {
    const cap = props.workerCapacitySummary
    if (!cap) return 0
    return cap.onlineMaxConcurrent > 0 ? cap.onlineCurrentLoad : cap.totalCurrentLoad
  })
  const capacityDenominator = computed(() => {
    const cap = props.workerCapacitySummary
    if (!cap) return 0
    return cap.onlineMaxConcurrent > 0 ? cap.onlineMaxConcurrent : cap.totalMaxConcurrent
  })
  const capacityPct = computed(() => Number(props.workerCapacitySummary?.utilizationPercent ?? 0))
  const capacityPctText = computed(() => capacityPct.value.toFixed(1).replace(/\.0$/, ''))
  const slotTone = computed<'success' | 'warning' | 'danger'>(() => {
    if (capacityPct.value >= 90) return 'danger'
    if (capacityPct.value >= 70) return 'warning'
    return 'success'
  })

  const exceptionChips = computed(() => {
    const list: Array<{
      key: string
      label: string
      tone: 'danger' | 'warning'
      action: () => void
    }> = []
    const failedJobs = Number(props.summary.failedJobs ?? 0)
    const openAlerts = Number(props.summary.openAlerts ?? 0)
    const criticalAlerts = Number(props.summary.criticalAlerts ?? 0)
    const pendingApprovals = Number(props.summary.pendingApprovals ?? 0)
    const pendingReceipts = Number(props.summary.sentPendingReceiptCount ?? 0)
    const outboxTotal =
      Number(props.summary.outboxRetryBacklog ?? 0) +
      Number(props.summary.outboxDeliveryFailures ?? 0)

    if (failedJobs > 0) {
      list.push({
        key: 'failed',
        label: t('opsPulse.chipFailedJobs', { n: failedJobs }),
        tone: 'danger',
        action: () => emit('failedJobs'),
      })
    }
    if (openAlerts > 0) {
      list.push({
        key: 'alerts',
        label: t('opsPulse.chipOpenAlerts', { n: openAlerts }),
        tone: criticalAlerts > 0 ? 'danger' : 'warning',
        action: () => emit('navigate', '/observability/alerts?status=OPEN'),
      })
    }
    if (pendingApprovals > 0) {
      list.push({
        key: 'approvals',
        label: t('opsPulse.chipPendingApprovals', { n: pendingApprovals }),
        tone: 'warning',
        action: () => emit('navigate', '/approvals?status=PENDING'),
      })
    }
    if (pendingReceipts > 0) {
      list.push({
        key: 'pendingReceipts',
        label: `${t('bizDayOps.pendingReceipt')} ${pendingReceipts}`,
        tone: 'warning',
        action: () =>
          emit(
            'navigate',
            '/files/pipeline-obs?tab=dispatches&dispatchStatus=SENT&receiptStatus=PENDING',
          ),
      })
    }
    if (outboxTotal > 0) {
      list.push({
        key: 'outbox',
        label: t('opsPulse.chipOutboxBacklog', { n: outboxTotal }),
        tone: Number(props.summary.outboxDeliveryFailures ?? 0) > 0 ? 'danger' : 'warning',
        action: () => emit('navigate', '/observability/outbox'),
      })
    }
    return list
  })
</script>

<style scoped>
  .ops-pulse {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 1.35fr);
    gap: 10px;
    padding: 10px 14px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
  }

  .ops-pulse__cell {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    padding-right: 10px;
    border-right: 1px solid var(--color-border-light);
  }

  .ops-pulse__cell:last-child {
    padding-right: 0;
    border-right: none;
  }

  .ops-pulse__ring {
    position: relative;
    width: 40px;
    height: 40px;
    flex-shrink: 0;
    display: grid;
    place-items: center;
  }

  .ops-pulse__svg {
    width: 40px;
    height: 40px;
    transform: rotate(-90deg);
  }

  .ops-pulse__track {
    fill: none;
    stroke: color-mix(in srgb, var(--color-border-strong) 45%, transparent);
    stroke-width: 3.4;
  }

  .ops-pulse__arc {
    fill: none;
    stroke-width: 3.4;
    stroke-linecap: round;
    transition: stroke-dasharray var(--motion-duration-md) var(--motion-ease-standard);
  }

  .ops-pulse__arc--primary {
    stroke: var(--color-primary);
  }
  .ops-pulse__arc--success {
    stroke: var(--color-success);
  }
  .ops-pulse__arc--warning {
    stroke: var(--color-warning);
  }
  .ops-pulse__arc--danger {
    stroke: var(--color-danger);
  }
  .ops-pulse__arc--neutral {
    stroke: var(--color-text-tertiary);
  }

  .ops-pulse__ring-val {
    position: absolute;
    font-size: 12px;
    font-weight: 700;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .ops-pulse__meta {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    flex: 1 1 auto;
  }

  .ops-pulse__meta--full {
    width: 100%;
  }

  .ops-pulse__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-width: 0;
  }

  .ops-pulse__label {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-primary);
    white-space: nowrap;
  }

  .ops-pulse__inline-val {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .ops-pulse__sub {
    font-size: 12px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ops-pulse__delta {
    display: inline-flex;
    align-items: center;
    padding: 0 6px;
    height: 18px;
    border-radius: var(--radius-pill);
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .ops-pulse__delta--info {
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary-text);
  }
  .ops-pulse__delta--success {
    background: color-mix(in srgb, var(--color-success) 14%, transparent);
    color: var(--color-success-text);
  }
  .ops-pulse__delta--danger {
    background: color-mix(in srgb, var(--color-danger) 14%, transparent);
    color: var(--color-danger-text);
  }
  .ops-pulse__delta--neutral {
    background: color-mix(in srgb, var(--color-border-strong) 25%, transparent);
    color: var(--color-text-secondary);
  }

  .ops-pulse__segbar {
    display: flex;
    width: 100%;
    height: 6px;
    border-radius: 999px;
    overflow: hidden;
    gap: 1px;
    background: color-mix(in srgb, var(--color-border-strong) 35%, transparent);
  }

  .ops-pulse__seg {
    height: 100%;
    transition: width var(--motion-duration-md) var(--motion-ease-standard);
  }
  .ops-pulse__seg--online {
    background: var(--color-success);
  }
  .ops-pulse__seg--draining {
    background: var(--color-warning);
  }
  .ops-pulse__seg--offline {
    background: var(--color-text-tertiary);
  }

  .ops-pulse__slot-tag {
    font-weight: 600;
  }
  .ops-pulse__slot-tag--success {
    color: var(--color-success-text);
  }
  .ops-pulse__slot-tag--warning {
    color: var(--color-warning-text);
  }
  .ops-pulse__slot-tag--danger {
    color: var(--color-danger-text);
  }

  .ops-pulse__cell--actions {
    justify-content: flex-end;
  }

  .ops-pulse__chips {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 6px;
  }

  .ops-pulse__chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: var(--radius-pill);
    border: 1px solid transparent;
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ops-pulse__chip:active {
    transform: scale(0.97);
  }

  .ops-pulse__chip:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .ops-pulse__chip--danger {
    border-color: color-mix(in srgb, var(--color-danger) 30%, transparent);
    background: color-mix(in srgb, var(--color-danger) 10%, var(--color-bg-card));
    color: var(--color-danger-text);
  }

  .ops-pulse__chip--danger:hover {
    border-color: color-mix(in srgb, var(--color-danger) 55%, transparent);
    background: color-mix(in srgb, var(--color-danger) 16%, var(--color-bg-card));
  }

  .ops-pulse__chip--warning {
    border-color: color-mix(in srgb, var(--color-warning) 34%, transparent);
    background: color-mix(in srgb, var(--color-warning) 10%, var(--color-bg-card));
    color: var(--color-warning-text);
  }

  .ops-pulse__chip--warning:hover {
    border-color: color-mix(in srgb, var(--color-warning) 58%, transparent);
    background: color-mix(in srgb, var(--color-warning) 16%, var(--color-bg-card));
  }

  .ops-pulse__chip-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }

  .ops-pulse__healthy {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: var(--radius-pill);
    border: 1px solid color-mix(in srgb, var(--color-success) 26%, transparent);
    background: color-mix(in srgb, var(--color-success) 10%, var(--color-bg-card));
    color: var(--color-success-text);
    font-size: 12px;
    font-weight: 600;
  }

  @container ops-card (max-width: 1040px) {
    .ops-pulse {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .ops-pulse__cell {
      padding-right: 0;
      border-right: none;
    }

    .ops-pulse__cell--actions {
      justify-content: flex-start;
    }

    .ops-pulse__chips {
      justify-content: flex-start;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ops-pulse__arc,
    .ops-pulse__seg,
    .ops-pulse__chip {
      transition: none;
    }
  }
</style>
