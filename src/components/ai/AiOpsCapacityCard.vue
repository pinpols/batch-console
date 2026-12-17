<template>
  <section
    class="ai-diag-card"
    :class="[`ai-diag-card--${tone}`, { 'ai-diag-card--mobile': mobile }]"
    aria-label="Operations trend and capacity diagnosis"
  >
    <header class="ai-diag-card__head">
      <div class="ai-diag-card__title-group">
        <span class="ai-diag-card__badge">{{
          t(`aiDiag.opsCat.${diagnosis.primaryCategory}`)
        }}</span>
        <strong class="ai-diag-card__title">{{ t('aiDiag.opsCardTitle') }}</strong>
      </div>
      <div class="ai-diag-card__meta">
        <span class="ai-diag-card__time" :title="t('aiDiag.collectedAtLabel')">
          <Clock :size="12" aria-hidden="true" />
          {{ formattedTime }}
        </span>
        <button
          type="button"
          class="ai-diag-card__refresh"
          :disabled="loading"
          :aria-label="t('common.refresh')"
          @click="emit('refresh')"
        >
          <RefreshCw :size="12" :class="{ 'is-spinning': loading }" aria-hidden="true" />
        </button>
      </div>
    </header>

    <div class="ai-diag-card__facts">
      <div class="ai-diag-fact">
        <span class="ai-diag-fact__label">{{ t('aiDiag.fieldFailedJobs') }}</span>
        <span class="ai-diag-fact__val ai-diag-fact__val--emphasis">{{
          diagnosis.failedJobs
        }}</span>
      </div>
      <div class="ai-diag-fact">
        <span class="ai-diag-fact__label">{{ t('aiDiag.fieldSlaBreaches') }}</span>
        <span class="ai-diag-fact__val">{{ diagnosis.slaBreaches }}</span>
      </div>
      <div class="ai-diag-fact">
        <span class="ai-diag-fact__label">{{ t('aiDiag.fieldWaitingPartitions') }}</span>
        <span class="ai-diag-fact__val">{{ diagnosis.waitingPartitions }}</span>
      </div>
      <div class="ai-diag-fact">
        <span class="ai-diag-fact__label">{{ t('aiDiag.fieldWorkerUtil') }}</span>
        <span class="ai-diag-fact__val">
          {{
            diagnosis.workerUtilizationPercent != null
              ? `${diagnosis.workerUtilizationPercent}%`
              : '—'
          }}
        </span>
      </div>
    </div>

    <p class="ai-diag-card__reason">
      <AlertCircle
        v-if="tone === 'danger'"
        :size="14"
        class="ai-diag-card__reason-ico"
        aria-hidden="true"
      />
      <AlertTriangle
        v-else-if="tone === 'warn'"
        :size="14"
        class="ai-diag-card__reason-ico"
        aria-hidden="true"
      />
      <CheckCircle2 v-else :size="14" class="ai-diag-card__reason-ico" aria-hidden="true" />
      <span>{{ t(diagnosis.reasonKey, diagnosis.reasonParams) }}</span>
    </p>

    <!-- L3 下一步：业务直达与针对性追问 -->
    <div v-if="visibleActions.length" class="ai-diag-card__actions">
      <span class="ai-diag-card__section-label">{{ t('aiDiag.nextStepsTitle') }}</span>
      <div class="ai-diag-actions__list">
        <button
          v-for="action in visibleActions"
          :key="action.id"
          type="button"
          class="ai-diag-action"
          :class="{ 'ai-diag-action--primary': action.kind === 'navigate' }"
          @click="handleAction(action)"
        >
          <ExternalLink v-if="action.kind === 'navigate'" :size="12" aria-hidden="true" />
          <CornerDownRight v-else :size="12" aria-hidden="true" />
          <span>{{ t(action.labelKey, action.params ?? {}) }}</span>
        </button>
      </div>
    </div>

    <!-- 实例选择器：当前页面无法确定具体哪次运行时，供用户一键选定运行实例下钻诊断 -->
    <div v-if="diagnosis.selectableRuns.length" class="ai-diag-section">
      <span class="ai-diag-card__section-label">{{ t('aiDiag.pickRunTitle') }}</span>
      <div class="ai-ops-runs">
        <button
          v-for="run in visibleRuns"
          :key="run.id"
          type="button"
          class="ai-ops-run-chip"
          @click="emit('selectRun', run.id)"
        >
          <span class="ai-ops-run-chip__id">#{{ run.id }}</span>
          <span class="ai-ops-run-chip__status" :class="`is-${runTone(run.runStatus)}`">
            {{ run.runStatus }}
          </span>
          <span class="ai-ops-run-chip__meta">{{ run.bizDate }}</span>
        </button>
      </div>
    </div>

    <!-- P2 趋势与容量水位图（纯轻量化 SVG/CSS，桌面默认展开，移动端默认折叠） -->
    <div
      v-if="diagnosis.trendPoints.length || diagnosis.capacityBars.length"
      class="ai-diag-section"
    >
      <button
        type="button"
        class="ai-diag-section__toggle"
        :aria-expanded="capacityOpen"
        @click="capacityOpen = !capacityOpen"
      >
        <span>{{ t('aiDiag.trendCapacityTitle') }}</span>
        <ChevronDown :size="13" :class="{ 'is-open': capacityOpen }" aria-hidden="true" />
      </button>

      <div v-if="capacityOpen" class="ai-ops-visuals">
        <div v-if="diagnosis.capacityBars.length" class="ai-ops-bars">
          <div v-for="bar in diagnosis.capacityBars" :key="bar.id" class="ai-ops-bar">
            <div class="ai-ops-bar__head">
              <span>{{ t(bar.labelKey, bar.params ?? {}) }}</span>
              <span class="ai-ops-bar__val">{{ bar.valueText }}</span>
            </div>
            <div class="ai-ops-bar__track">
              <div
                class="ai-ops-bar__fill"
                :class="`is-${bar.tone}`"
                :style="{ width: `${bar.percent}%` }"
              />
            </div>
          </div>
        </div>

        <div v-if="diagnosis.trendPoints.length" class="ai-ops-trend">
          <span class="ai-ops-trend__caption">{{ t('aiDiag.trend7dCaption') }}</span>
          <div class="ai-ops-trend__chart" role="list" :aria-label="t('aiDiag.trend7dCaption')">
            <div
              v-for="point in diagnosis.trendPoints"
              :key="point.label"
              class="ai-ops-trend__col"
              role="listitem"
              :title="`${point.label}: ${point.total} (${point.failed} failed)`"
            >
              <div class="ai-ops-trend__bar-wrap">
                <div
                  class="ai-ops-trend__bar"
                  :class="{ 'has-fail': point.failed > 0 }"
                  :style="{ height: `${point.barHeightPercent}%` }"
                />
              </div>
              <span class="ai-ops-trend__label">{{ point.label }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  /**
   * 今日运行与列表页的 P2 趋势与容量诊断卡（桌面端 & 移动端共用）：
   * - 回答「昨晚日批为什么没跑完」「这几天为什么越来越慢」；
   * - 提供轻量容量水位条与 7 日作业/失败趋势图；
   * - 当页面未锁定单次运行 ID 时，提供近期运行实例选择器，点击即下钻到单次工作流诊断卡。
   */
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    AlertCircle,
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    Clock,
    CornerDownRight,
    ExternalLink,
    RefreshCw,
  } from '@lucide/vue'
  import type { OpsCapacityDiagnosis } from '@/utils/aiOpsCapacityDiagnosis'
  import type { DiagnosisNextAction } from '@/utils/aiWorkflowDiagnosis'

  const props = withDefaults(
    defineProps<{
      diagnosis: OpsCapacityDiagnosis
      loading?: boolean
      mobile?: boolean
    }>(),
    { loading: false, mobile: false },
  )

  const emit = defineEmits<{
    navigate: [to: string]
    prompt: [text: string]
    selectRun: [runId: number]
    refresh: []
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const capacityOpen = ref(!props.mobile)

  const tone = computed<'danger' | 'warn' | 'ok'>(() => {
    if (props.diagnosis.primaryCategory === 'FAILURE_SPIKE') return 'danger'
    if (
      props.diagnosis.primaryCategory === 'CAPACITY_SATURATED' ||
      props.diagnosis.primaryCategory === 'SLA_PRESSURE'
    ) {
      return 'warn'
    }
    return 'ok'
  })

  const visibleActions = computed(() =>
    props.mobile ? props.diagnosis.nextActions.slice(0, 3) : props.diagnosis.nextActions,
  )

  const visibleRuns = computed(() =>
    props.mobile ? props.diagnosis.selectableRuns.slice(0, 3) : props.diagnosis.selectableRuns,
  )

  const formattedTime = computed(() => {
    const iso = props.diagnosis.collectedAt
    if (!iso) return '—'
    const normalized = iso.replace('T', ' ').replace(/\.\d+/, '').replace(/Z$/, '')
    return normalized.length >= 19 ? normalized.slice(5, 19) : normalized
  })

  function runTone(status: string): 'danger' | 'warn' | 'ok' {
    if (status === 'FAILED' || status === 'TERMINATED') return 'danger'
    if (status === 'WAITING' || status === 'WAITING_DEPENDENCY' || status === 'PAUSED') {
      return 'warn'
    }
    return 'ok'
  }

  function handleAction(action: DiagnosisNextAction) {
    if (action.kind === 'navigate' && action.to) {
      emit('navigate', action.to)
      return
    }
    if (action.kind === 'prompt' && action.promptKey) {
      emit('prompt', t(action.promptKey, action.params ?? {}))
    }
  }
</script>

<style scoped src="./AiWorkflowDiagnosisCard.css"></style>
<style scoped>
  .ai-ops-runs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .ai-ops-run-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border: 1px solid var(--color-border-light);
    border-radius: 999px;
    background: var(--surface-recessed);
    color: var(--color-text-primary);
    font-size: var(--font-size-xs);
    cursor: pointer;
    transition: border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-ops-run-chip:hover {
    border-color: var(--color-primary);
  }

  .ai-ops-run-chip:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .ai-ops-run-chip__id {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .ai-ops-run-chip__status {
    padding: 0 5px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
  }

  .ai-ops-run-chip__status.is-danger {
    background: var(--color-danger-light);
    color: var(--color-danger-text);
  }

  .ai-ops-run-chip__status.is-warn {
    background: var(--color-warning-light);
    color: var(--color-warning-text);
  }

  .ai-ops-run-chip__status.is-ok {
    background: var(--color-success-light);
    color: var(--color-success-text);
  }

  .ai-ops-run-chip__meta {
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .ai-ops-visuals {
    display: grid;
    gap: 10px;
  }

  .ai-ops-bars {
    display: grid;
    gap: 7px;
  }

  .ai-ops-bar {
    display: grid;
    gap: 3px;
  }

  .ai-ops-bar__head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .ai-ops-bar__val {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-primary);
  }

  .ai-ops-bar__track {
    height: 6px;
    border-radius: 999px;
    background: var(--surface-recessed);
    overflow: hidden;
  }

  .ai-ops-bar__fill {
    height: 100%;
    border-radius: 999px;
    background: var(--color-primary);
  }

  .ai-ops-bar__fill.is-ok {
    background: var(--color-success);
  }

  .ai-ops-bar__fill.is-warn {
    background: var(--color-warning);
  }

  .ai-ops-bar__fill.is-danger {
    background: var(--color-danger);
  }

  .ai-ops-trend {
    display: grid;
    gap: 6px;
  }

  .ai-ops-trend__caption {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .ai-ops-trend__chart {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 6px;
    padding: 8px 8px 6px;
    border-radius: var(--radius-control);
    background: var(--surface-recessed);
  }

  .ai-ops-trend__col {
    display: grid;
    gap: 4px;
    justify-items: center;
  }

  .ai-ops-trend__bar-wrap {
    width: 100%;
    max-width: 18px;
    height: 44px;
    display: flex;
    align-items: flex-end;
  }

  .ai-ops-trend__bar {
    width: 100%;
    border-radius: 4px 4px 2px 2px;
    background: var(--color-primary);
    opacity: 0.78;
  }

  .ai-ops-trend__bar.has-fail {
    background: var(--color-danger);
    opacity: 0.9;
  }

  .ai-ops-trend__label {
    font-size: 10px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }
</style>
