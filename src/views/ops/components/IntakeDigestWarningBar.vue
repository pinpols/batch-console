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
    type IntakeDigestInput,
  } from '../composables/intakeDigestCapacity'

  const props = defineProps<{
    input: IntakeDigestInput
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const assessment = computed(() => assessIntakeDigestCapacity(props.input))

  const tagType = computed(() => {
    if (assessment.value.level === 'critical') return 'danger'
    if (assessment.value.level === 'warning') return 'warning'
    return 'success'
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
