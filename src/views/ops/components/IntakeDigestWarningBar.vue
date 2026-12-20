<template>
  <div
    v-if="assessment.level !== 'idle'"
    class="digest-warning-bar"
    :class="`digest-warning-bar--${assessment.level}`"
    role="status"
  >
    <div class="digest-warning-bar__left">
      <span
        class="digest-warning-bar__badge"
        :class="`digest-warning-bar__badge--${assessment.level}`"
      >
        <component :is="levelIcon" :size="13" aria-hidden="true" />
        <span>{{ levelLabel }}</span>
      </span>
      <span class="digest-warning-bar__text">
        {{
          t('intakeDigest.summary', {
            backlog: assessment.backlogCount,
            drainMin: assessment.estimatedDrainMinutes,
            cutoffMin: assessment.minutesToCutoff,
          })
        }}
      </span>
      <span v-if="basisCaption" class="digest-warning-bar__basis">{{ basisCaption }}</span>
    </div>
    <div class="digest-warning-bar__right">
      <span v-if="assessment.suggestBackpressureReview" class="digest-warning-bar__hint">
        {{ t('intakeDigest.backpressureHint') }}
      </span>
      <AiTroubleshootButton
        page-type="ops-summary"
        :label="levelLabel"
        :prompt="aiExplainPrompt"
        :button-label="t('intakeDigest.aiExplainAction')"
        size="small"
        class="digest-warning-bar__ai-btn"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { CircleCheck, Clock, TriangleAlert } from '@lucide/vue'
  import AiTroubleshootButton from '@/components/ai/AiTroubleshootButton.vue'
  import {
    assessIntakeDigestCapacity,
    type DigestRiskLevel,
    type IntakeDigestAssessment,
    type IntakeDigestInput,
  } from '../composables/intakeDigestCapacity'

  export interface ServerIntakeDigestSummary {
    level?: string
    backlogCount?: number
    estimatedDrainMinutes?: number
    minutesToCutoff?: number
    pressurePct?: number
    suggestBackpressureReview?: boolean
    avgJobMinutes?: number
    usedDefaultAvgDuration?: boolean
    usedDefaultCutoff?: boolean
    onlineMaxConcurrentSlots?: number
  }

  const props = defineProps<{
    input: IntakeDigestInput
    serverDigest?: ServerIntakeDigestSummary | null
  }>()

  const { t } = useI18n({ useScope: 'global' })

  function normalizeLevel(raw?: string): DigestRiskLevel {
    const upper = typeof raw === 'string' ? raw.toUpperCase() : ''
    if (upper === 'CRITICAL') return 'critical'
    if (upper === 'WARNING') return 'warning'
    if (upper === 'SAFE') return 'safe'
    return 'idle'
  }

  /** 优先直接展示后端权威估算结果（不二次重算），仅旧后端未返回时才回退前端本地估算。 */
  const assessment = computed<IntakeDigestAssessment>(() => {
    const s = props.serverDigest
    if (s && typeof s.level === 'string') {
      return {
        level: normalizeLevel(s.level),
        backlogCount: s.backlogCount ?? 0,
        estimatedDrainMinutes: s.estimatedDrainMinutes ?? 0,
        minutesToCutoff: s.minutesToCutoff ?? 0,
        pressurePct: s.pressurePct ?? 0,
        suggestBackpressureReview: Boolean(s.suggestBackpressureReview),
      }
    }
    return assessIntakeDigestCapacity(props.input)
  })

  const levelLabel = computed(() => t(`intakeDigest.level.${assessment.value.level}`))

  const levelIcon = computed(() => {
    if (assessment.value.level === 'critical') return TriangleAlert
    if (assessment.value.level === 'warning') return Clock
    return CircleCheck
  })

  // O5: 透明展示估算依据（实测均值 vs 默认兜底 / 在线并发槽位），避免无历史样本时被误当成精确承诺
  const basisCaption = computed(() => {
    const s = props.serverDigest
    if (!s || typeof s.avgJobMinutes !== 'number') return ''
    const parts: string[] = []
    parts.push(`${s.avgJobMinutes}m/job${s.usedDefaultAvgDuration ? ' (default)' : ''}`)
    if (typeof s.onlineMaxConcurrentSlots === 'number') {
      parts.push(`slots=${s.onlineMaxConcurrentSlots}`)
    }
    if (s.usedDefaultCutoff) {
      parts.push('cutoff=23:00 default')
    }
    return parts.join(' · ')
  })

  const aiExplainPrompt = computed(() =>
    t('intakeDigest.aiExplainPrompt', {
      level: levelLabel.value,
      backlog: assessment.value.backlogCount,
      drainMin: assessment.value.estimatedDrainMinutes,
      cutoffMin: assessment.value.minutesToCutoff,
      basis: basisCaption.value || 'default',
    }),
  )
</script>

<style scoped>
  .digest-warning-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    flex-wrap: wrap;
    padding: 5px 10px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    border-left-width: 3px;
    background: var(--color-bg-subtle);
    font-size: var(--font-size-xs);
    line-height: 1.35;
  }

  .digest-warning-bar--safe {
    border-color: color-mix(in srgb, var(--color-success) 30%, var(--color-border-light));
    border-left-color: var(--color-success);
    background: color-mix(in srgb, var(--color-success) 5%, var(--color-bg-card));
  }

  .digest-warning-bar--warning {
    border-color: color-mix(in srgb, var(--color-warning) 36%, var(--color-border-light));
    border-left-color: var(--color-warning);
    background: color-mix(in srgb, var(--color-warning) 6%, var(--color-bg-card));
  }

  .digest-warning-bar--critical {
    border-color: color-mix(in srgb, var(--color-danger) 36%, var(--color-border-light));
    border-left-color: var(--color-danger);
    background: color-mix(in srgb, var(--color-danger) 5%, var(--color-bg-card));
  }

  .digest-warning-bar__left {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    min-width: 0;
  }

  .digest-warning-bar__badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 7px;
    border-radius: 999px;
    font-size: var(--font-size-xs);
    font-weight: 600;
    white-space: nowrap;
  }

  .digest-warning-bar__badge--safe {
    color: var(--color-success-text);
    background: color-mix(in srgb, var(--color-success) 13%, transparent);
  }

  .digest-warning-bar__badge--warning {
    color: var(--color-warning-text);
    background: color-mix(in srgb, var(--color-warning) 14%, transparent);
  }

  .digest-warning-bar__badge--critical {
    color: var(--color-danger-text);
    background: color-mix(in srgb, var(--color-danger) 13%, transparent);
  }

  .digest-warning-bar__text {
    color: var(--color-text-primary);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  .digest-warning-bar__basis {
    padding: 1px 6px;
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--color-border-light) 48%, transparent);
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .digest-warning-bar__right {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    margin-left: auto;
    min-width: 0;
  }

  .digest-warning-bar__hint {
    color: var(--color-danger-text);
    font-weight: 500;
    white-space: nowrap;
  }

  .digest-warning-bar__ai-btn {
    flex-shrink: 0;
  }

  @media (max-width: 1360px) {
    .digest-warning-bar__hint {
      white-space: normal;
    }
  }
</style>
