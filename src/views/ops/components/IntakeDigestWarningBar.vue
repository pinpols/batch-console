<template>
  <div
    v-if="assessment.level !== 'idle'"
    class="digest-warning-bar"
    :class="`digest-warning-bar--${assessment.level}`"
    role="status"
  >
    <div class="digest-warning-bar__left">
      <el-tag size="small" :type="tagType" effect="light">
        {{ t(`intakeDigest.level.${assessment.level}`) }}
      </el-tag>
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
    <span v-if="assessment.suggestBackpressureReview" class="digest-warning-bar__hint">
      {{ t('intakeDigest.backpressureHint') }}
    </span>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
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

  const tagType = computed(() => {
    if (assessment.value.level === 'critical') return 'danger'
    if (assessment.value.level === 'warning') return 'warning'
    return 'success'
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
    return `(${parts.join(' · ')})`
  })
</script>

<style scoped>
  .digest-warning-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    padding: 8px 12px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    font-size: 12px;
  }

  .digest-warning-bar--warning {
    border-color: color-mix(in srgb, var(--color-warning) 45%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-warning) 6%, var(--color-bg-card));
  }

  .digest-warning-bar--critical {
    border-color: color-mix(in srgb, var(--color-danger) 48%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-danger) 6%, var(--color-bg-card));
  }

  .digest-warning-bar__left {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .digest-warning-bar__text {
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .digest-warning-bar__hint {
    color: var(--color-danger-text);
    font-weight: 500;
  }
</style>
