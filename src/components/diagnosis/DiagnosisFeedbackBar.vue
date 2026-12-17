<template>
  <div class="diag-feedback" data-testid="diag-feedback-bar">
    <div class="diag-feedback__row">
      <span class="diag-feedback__prompt">{{ t('aiDiag.feedback.prompt') }}</span>
      <div class="diag-feedback__actions">
        <el-button
          size="small"
          :type="selectedRating === 'HELPFUL' ? 'success' : 'default'"
          plain
          :loading="submitting && pendingRating === 'HELPFUL'"
          :disabled="submitting || writesFrozen"
          data-testid="diag-feedback-helpful"
          @click="onPickRating('HELPFUL')"
        >
          {{ t('aiDiag.feedback.helpful') }}
        </el-button>
        <el-button
          size="small"
          :type="selectedRating === 'NOT_HELPFUL' ? 'warning' : 'default'"
          plain
          :loading="submitting && pendingRating === 'NOT_HELPFUL'"
          :disabled="submitting || writesFrozen"
          data-testid="diag-feedback-not-helpful"
          @click="onPickRating('NOT_HELPFUL')"
        >
          {{ t('aiDiag.feedback.notHelpful') }}
        </el-button>
      </div>
    </div>

    <div v-if="showReasonPicker" class="diag-feedback__reasons" data-testid="diag-feedback-reasons">
      <span class="diag-feedback__reason-label">{{ t('aiDiag.feedback.reasonPrompt') }}</span>
      <div class="diag-feedback__reason-chips">
        <button
          v-for="item in activeReasonOptions"
          :key="item.code"
          type="button"
          class="diag-feedback__chip"
          :class="{ 'is-active': selectedReason === item.code }"
          :disabled="submitting || writesFrozen"
          :data-testid="`diag-feedback-reason-${item.code}`"
          @click="submitWithReason(item.code)"
        >
          {{ t(item.labelKey) }}
        </button>
      </div>
    </div>

    <div
      v-if="recordedReasonLabel && !showReasonPicker"
      class="diag-feedback__status diag-feedback__status--ok"
      role="status"
      data-testid="diag-feedback-recorded"
    >
      {{ t('aiDiag.feedback.recordedHint', { reason: recordedReasonLabel }) }}
    </div>

    <div
      v-else-if="submitFailed"
      class="diag-feedback__status diag-feedback__status--muted"
      role="status"
      data-testid="diag-feedback-failed"
    >
      {{ t('aiDiag.feedback.failedHint') }}
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import {
    submitDiagnosisFeedback,
    type DiagnosisFeedbackRating,
    type DiagnosisFeedbackReasonCode,
    type DiagnosisHarnessScenario,
    type DiagnosisHarnessTargetType,
  } from '@/api/aiDiagnosisHarness'

  const props = defineProps<{
    scenario: DiagnosisHarnessScenario
    targetType: DiagnosisHarnessTargetType
    snapshotRef: string
    tenantId?: string
    modelInvoked: boolean
    degraded: boolean
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const { writesFrozen } = useWriteAvailability()

  interface ReasonOption {
    code: DiagnosisFeedbackReasonCode
    labelKey: string
  }

  const HELPFUL_REASONS: readonly ReasonOption[] = [
    { code: 'ACCURATE_ROOT_CAUSE', labelKey: 'aiDiag.feedback.reasonAccurateRootCause' },
    { code: 'USEFUL_CHECK_ORDER', labelKey: 'aiDiag.feedback.reasonUsefulCheckOrder' },
  ]

  const NEGATIVE_REASONS: readonly ReasonOption[] = [
    { code: 'MISSED_EVIDENCE', labelKey: 'aiDiag.feedback.reasonMissedEvidence' },
    { code: 'INCORRECT_RANKING', labelKey: 'aiDiag.feedback.reasonIncorrectRanking' },
    { code: 'STALE_SNAPSHOT', labelKey: 'aiDiag.feedback.reasonStaleSnapshot' },
    { code: 'OTHER', labelKey: 'aiDiag.feedback.reasonOther' },
  ]

  const selectedRating = ref<DiagnosisFeedbackRating | null>(null)
  const pendingRating = ref<DiagnosisFeedbackRating | null>(null)
  const selectedReason = ref<DiagnosisFeedbackReasonCode | null>(null)
  const showReasonPicker = ref(false)
  const submitting = ref(false)
  const submitFailed = ref(false)
  const recordedReason = ref<DiagnosisFeedbackReasonCode | null>(null)

  const activeReasonOptions = computed(() =>
    selectedRating.value === 'HELPFUL' ? HELPFUL_REASONS : NEGATIVE_REASONS,
  )

  const recordedReasonLabel = computed(() => {
    if (!recordedReason.value) return ''
    const all = [...HELPFUL_REASONS, ...NEGATIVE_REASONS]
    const matched = all.find((item) => item.code === recordedReason.value)
    return matched ? t(matched.labelKey) : recordedReason.value
  })

  watch(
    () => props.snapshotRef,
    () => {
      selectedRating.value = null
      pendingRating.value = null
      selectedReason.value = null
      showReasonPicker.value = false
      submitting.value = false
      submitFailed.value = false
      recordedReason.value = null
    },
  )

  function onPickRating(rating: DiagnosisFeedbackRating) {
    if (writesFrozen.value || submitting.value) return
    selectedRating.value = rating
    submitFailed.value = false
    showReasonPicker.value = true
  }

  async function submitWithReason(reasonCode: DiagnosisFeedbackReasonCode) {
    const rating = selectedRating.value
    if (!rating || submitting.value || writesFrozen.value) return
    pendingRating.value = rating
    selectedReason.value = reasonCode
    submitting.value = true
    submitFailed.value = false
    const capturedRef = props.snapshotRef
    try {
      const res = await submitDiagnosisFeedback(
        {
          scenario: props.scenario,
          targetType: props.targetType,
          snapshotRef: capturedRef,
          rating,
          reasonCode,
          modelInvoked: props.modelInvoked,
          degraded: props.degraded,
        },
        props.tenantId,
      )
      if (capturedRef !== props.snapshotRef) return
      if (res.recorded) {
        recordedReason.value = res.reasonCode
        showReasonPicker.value = false
      } else {
        submitFailed.value = true
      }
    } catch {
      if (capturedRef === props.snapshotRef) {
        submitFailed.value = true
      }
    } finally {
      if (capturedRef === props.snapshotRef) {
        submitting.value = false
        pendingRating.value = null
      }
    }
  }
</script>

<style scoped>
  .diag-feedback {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 12px;
    border-top: 1px solid var(--color-border-light);
  }

  .diag-feedback__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .diag-feedback__prompt {
    font-size: 12px;
    font-weight: 500;
    color: var(--color-text-secondary);
  }

  .diag-feedback__actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .diag-feedback__reasons {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
    padding: 8px 11px;
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
  }

  .diag-feedback__reason-label {
    font-size: 11.5px;
    color: var(--color-text-tertiary);
  }

  .diag-feedback__reason-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .diag-feedback__chip {
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 11.5px;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .diag-feedback__chip:hover:not(:disabled) {
    border-color: var(--color-primary);
    color: var(--color-primary-text);
  }

  .diag-feedback__chip:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .diag-feedback__chip:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .diag-feedback__chip.is-active {
    border-color: var(--color-primary);
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  @media (pointer: coarse), (max-width: 768px) {
    .diag-feedback__chip {
      min-height: 36px;
      padding: 6px 12px;
    }
  }

  .diag-feedback__status {
    font-size: 12px;
    line-height: 1.45;
  }

  .diag-feedback__status--ok {
    color: var(--color-success-text);
  }

  .diag-feedback__status--muted {
    color: var(--color-text-tertiary);
  }
</style>
