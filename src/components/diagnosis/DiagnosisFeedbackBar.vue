<template>
  <div class="diag-feedback" data-testid="diag-feedback-bar">
    <div class="diag-feedback__row">
      <div class="diag-feedback__lead">
        <span class="diag-feedback__prompt">{{ t('aiDiag.feedback.prompt') }}</span>
        <div class="diag-feedback__actions" role="group" :aria-label="t('aiDiag.feedback.prompt')">
          <button
            type="button"
            class="diag-feedback__rate-btn diag-feedback__rate-btn--helpful"
            :class="{ 'is-active': selectedRating === 'HELPFUL' }"
            :aria-pressed="selectedRating === 'HELPFUL'"
            :disabled="submitting || writesFrozen"
            data-testid="diag-feedback-helpful"
            @click="onPickRating('HELPFUL')"
          >
            <el-icon
              v-if="submitting && pendingRating === 'HELPFUL'"
              class="diag-feedback__icon diag-feedback__icon--spin"
              :size="13"
              aria-hidden="true"
            >
              <Loading />
            </el-icon>
            <svg
              v-else
              class="diag-feedback__icon"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M7 10v12" />
              <path
                d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"
              />
            </svg>
            <span>{{ t('aiDiag.feedback.helpful') }}</span>
          </button>
          <button
            type="button"
            class="diag-feedback__rate-btn diag-feedback__rate-btn--negative"
            :class="{ 'is-active': selectedRating === 'NOT_HELPFUL' }"
            :aria-pressed="selectedRating === 'NOT_HELPFUL'"
            :disabled="submitting || writesFrozen"
            data-testid="diag-feedback-not-helpful"
            @click="onPickRating('NOT_HELPFUL')"
          >
            <el-icon
              v-if="submitting && pendingRating === 'NOT_HELPFUL'"
              class="diag-feedback__icon diag-feedback__icon--spin"
              :size="13"
              aria-hidden="true"
            >
              <Loading />
            </el-icon>
            <svg
              v-else
              class="diag-feedback__icon"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M17 14V2" />
              <path
                d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"
              />
            </svg>
            <span>{{ t('aiDiag.feedback.notHelpful') }}</span>
          </button>
        </div>
      </div>

      <div
        v-if="recordedReasonLabel && !showReasonPicker"
        class="diag-feedback__status diag-feedback__status--ok"
        role="status"
        data-testid="diag-feedback-recorded"
      >
        <el-icon class="diag-feedback__status-icon" :size="14" aria-hidden="true">
          <CircleCheck />
        </el-icon>
        <span>{{ t('aiDiag.feedback.recordedHint', { reason: recordedReasonLabel }) }}</span>
      </div>

      <div
        v-else-if="submitFailed"
        class="diag-feedback__status diag-feedback__status--muted"
        role="status"
        data-testid="diag-feedback-failed"
      >
        <el-icon class="diag-feedback__status-icon" :size="14" aria-hidden="true">
          <Warning />
        </el-icon>
        <span>{{ t('aiDiag.feedback.failedHint') }}</span>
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
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { CircleCheck, Loading, Warning } from '@element-plus/icons-vue'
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
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    padding: 8px 12px;
    border-radius: var(--radius-card);
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 78%, var(--color-bg-card));
  }

  .diag-feedback__row {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }

  .diag-feedback__lead {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .diag-feedback__prompt {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--color-text-primary);
  }

  .diag-feedback__actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .diag-feedback__rate-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 11px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    line-height: 1;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard),
      box-shadow var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .diag-feedback__rate-btn--helpful:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--color-success) 48%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-success) 8%, var(--color-bg-card));
    color: var(--color-success-text);
  }

  .diag-feedback__rate-btn--helpful.is-active {
    border-color: color-mix(in srgb, var(--color-success) 52%, transparent);
    background: color-mix(in srgb, var(--color-success) 13%, var(--color-bg-card));
    color: var(--color-success-text);
    box-shadow: 0 1px 2px color-mix(in srgb, var(--color-success) 10%, transparent);
  }

  .diag-feedback__rate-btn--negative:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--color-warning) 50%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-warning) 8%, var(--color-bg-card));
    color: var(--color-warning-text);
  }

  .diag-feedback__rate-btn--negative.is-active {
    border-color: color-mix(in srgb, var(--color-warning) 54%, transparent);
    background: color-mix(in srgb, var(--color-warning) 14%, var(--color-bg-card));
    color: var(--color-warning-text);
    box-shadow: 0 1px 2px color-mix(in srgb, var(--color-warning) 10%, transparent);
  }

  .diag-feedback__rate-btn:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .diag-feedback__rate-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .diag-feedback__icon {
    flex-shrink: 0;
  }

  .diag-feedback__icon--spin {
    animation: diag-feedback-spin 0.9s linear infinite;
  }

  @keyframes diag-feedback-spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .diag-feedback__icon--spin {
      animation: none;
    }
  }

  .diag-feedback__reasons {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
    padding: 0;
    border: 0;
    background: transparent;
  }

  .diag-feedback__reason-label {
    font-size: 11.5px;
    font-weight: 500;
    color: var(--color-text-tertiary);
  }

  .diag-feedback__reason-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .diag-feedback__chip {
    padding: 4px 10px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 11.5px;
    line-height: 1.25;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .diag-feedback__chip:hover:not(:disabled) {
    border-color: var(--color-primary);
    background: var(--color-bg-card);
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

  .diag-feedback__status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: var(--radius-pill);
    font-size: 12px;
    line-height: 1.4;
  }

  .diag-feedback__status-icon {
    flex-shrink: 0;
  }

  .diag-feedback__status--ok {
    border: 1px solid color-mix(in srgb, var(--color-success) 30%, transparent);
    background: color-mix(in srgb, var(--color-success) 10%, var(--color-bg-card));
    color: var(--color-success-text);
  }

  .diag-feedback__status--muted {
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-tertiary);
  }

  @media (pointer: coarse), (max-width: 768px) {
    .diag-feedback__rate-btn {
      min-height: 34px;
      padding: 0 13px;
    }

    .diag-feedback__chip {
      min-height: 34px;
      padding: 6px 12px;
    }
  }
</style>
