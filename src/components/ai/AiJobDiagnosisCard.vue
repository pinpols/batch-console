<template>
  <section
    class="ai-diag-card"
    :class="[`ai-diag-card--${tone}`, { 'ai-diag-card--mobile': mobile }]"
    aria-label="Job instance diagnosis"
  >
    <header class="ai-diag-card__head">
      <div class="ai-diag-card__title-group">
        <span class="ai-diag-card__badge">{{
          t(`aiDiag.jobCat.${diagnosis.primaryCategory}`)
        }}</span>
        <strong class="ai-diag-card__title">
          {{ t('aiDiag.jobCardTitle', { id: diagnosis.jobInstanceId }) }}
        </strong>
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
        <span class="ai-diag-fact__label">{{ t('aiDiag.fieldJobCode') }}</span>
        <span class="ai-diag-fact__val ai-diag-fact__val--emphasis">{{ diagnosis.jobCode }}</span>
      </div>
      <div class="ai-diag-fact">
        <span class="ai-diag-fact__label">{{ t('aiDiag.fieldBizDate') }}</span>
        <span class="ai-diag-fact__val">{{ diagnosis.bizDate }}</span>
      </div>
      <div class="ai-diag-fact">
        <span class="ai-diag-fact__label">{{ t('aiDiag.fieldQueue') }}</span>
        <span class="ai-diag-fact__val">{{ diagnosis.queueCode }}</span>
      </div>
      <div class="ai-diag-fact">
        <span class="ai-diag-fact__label">{{ t('aiDiag.fieldStatus') }}</span>
        <span class="ai-diag-fact__val">{{ diagnosis.instanceStatus }}</span>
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

    <!-- P1 对比表：预计 vs 实际耗时、失败分片与重试次数对比 -->
    <div class="ai-diag-section">
      <button
        type="button"
        class="ai-diag-section__toggle"
        :aria-expanded="compareOpen"
        @click="compareOpen = !compareOpen"
      >
        <span>{{ t('aiDiag.jobCompareTitle') }}</span>
        <ChevronDown :size="13" :class="{ 'is-open': compareOpen }" aria-hidden="true" />
      </button>
      <div v-if="compareOpen" class="ai-diag-table-wrap">
        <table class="ai-diag-table">
          <thead>
            <tr>
              <th>{{ t('aiDiag.colMetric') }}</th>
              <th>{{ t('aiDiag.colBaseline') }}</th>
              <th>{{ t('aiDiag.colActual') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in diagnosis.comparisonRows" :key="row.id">
              <td>{{ t(row.metricKey) }}</td>
              <td>{{ row.baselineText }}</td>
              <td :class="`is-${row.tone}`">{{ row.actualText }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 关键步骤/分片明细表 -->
    <div v-if="diagnosis.stepRows.length" class="ai-diag-section">
      <button
        type="button"
        class="ai-diag-section__toggle"
        :aria-expanded="stepsOpen"
        @click="stepsOpen = !stepsOpen"
      >
        <span>{{ t('aiDiag.jobStepsTitle') }} ({{ diagnosis.stepRows.length }})</span>
        <ChevronDown :size="13" :class="{ 'is-open': stepsOpen }" aria-hidden="true" />
      </button>
      <div v-if="stepsOpen" class="ai-diag-table-wrap">
        <table class="ai-diag-table">
          <thead>
            <tr>
              <th>{{ t('aiDiag.colStep') }}</th>
              <th>{{ t('aiDiag.colStepStatus') }}</th>
              <th>{{ t('aiDiag.colRetries') }}</th>
              <th>{{ t('aiDiag.colErrorCode') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="step in diagnosis.stepRows" :key="step.id">
              <td>{{ step.stepCode }}</td>
              <td>{{ step.stepStatus }}</td>
              <td>{{ step.retryCount }}</td>
              <td>{{ step.errorCode || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  /**
   * 作业实例详情实态诊断卡（P1 对比表与故障排错闭环，桌面端 & 移动端共用）：
   * - 展示业务日、作业编码、队列、预计 vs 实际耗时/失败分片/重试对比表与焦点步骤；
   * - 移动端默认折叠对比表，优先露出故障原因与最相关的 2-3 个直达/追问入口。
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
  import type { JobInstanceDiagnosis } from '@/utils/aiJobDiagnosis'
  import type { DiagnosisNextAction } from '@/utils/aiWorkflowDiagnosis'

  const props = withDefaults(
    defineProps<{
      diagnosis: JobInstanceDiagnosis
      loading?: boolean
      mobile?: boolean
    }>(),
    { loading: false, mobile: false },
  )

  const emit = defineEmits<{
    navigate: [to: string]
    prompt: [text: string]
    refresh: []
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const compareOpen = ref(!props.mobile)
  const stepsOpen = ref(false)

  const tone = computed<'danger' | 'warn' | 'ok'>(() => {
    if (props.diagnosis.primaryCategory === 'STEP_FAILED') return 'danger'
    if (
      props.diagnosis.primaryCategory === 'SLA_BREACHED' ||
      props.diagnosis.primaryCategory === 'RETRYING' ||
      props.diagnosis.primaryCategory === 'WAITING_OR_QUEUED'
    ) {
      return 'warn'
    }
    return 'ok'
  })

  const visibleActions = computed(() =>
    props.mobile ? props.diagnosis.nextActions.slice(0, 3) : props.diagnosis.nextActions,
  )

  const formattedTime = computed(() => {
    const iso = props.diagnosis.collectedAt
    if (!iso) return '—'
    const normalized = iso.replace('T', ' ').replace(/\.\d+/, '').replace(/Z$/, '')
    return normalized.length >= 19 ? normalized.slice(5, 19) : normalized
  })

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
  .ai-diag-table-wrap {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }

  .ai-diag-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
  }

  .ai-diag-table th,
  .ai-diag-table td {
    padding: 5px 8px;
    border: 1px solid var(--color-border-light);
    text-align: left;
    white-space: nowrap;
  }

  .ai-diag-table th {
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-weight: 600;
  }

  .ai-diag-table td.is-danger {
    color: var(--color-danger-text);
    font-weight: 600;
  }

  .ai-diag-table td.is-warn {
    color: var(--color-warning-text);
    font-weight: 600;
  }

  .ai-diag-table td.is-ok {
    color: var(--color-success-text);
    font-weight: 600;
  }
</style>
