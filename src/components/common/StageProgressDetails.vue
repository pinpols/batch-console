<template>
  <div v-if="hasDetails" class="stage-progress-details">
    <div v-if="running && sample?.milestone">
      {{ milestoneLabel(sample.milestone) }}
    </div>
    <div v-if="running && sample?.lastAdvanceAt != null">
      {{ t('filePipelineObservability.lastAdvance', { time: fmtDatetime(sample.lastAdvanceAt) }) }}
    </div>
    <div v-if="running && sample?.lastHeartbeatAt == null">
      {{ t('filePipelineObservability.noLiveSample') }}
    </div>
    <div v-else-if="running && isProgressHeartbeatStale(sample?.lastHeartbeatAt, now)">
      {{ t('common.etaStalled') }}
    </div>
    <div
      v-if="sample?.checkpointRows != null"
      :title="sample.checkpointUpdatedAt != null ? fmtDatetime(sample.checkpointUpdatedAt) : ''"
    >
      {{
        t('filePipelineObservability.checkpointRows', { count: fmtNumber(sample.checkpointRows) })
      }}
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { components } from '@/types/api.generated'
  import { isProgressHeartbeatStale } from '@/composables/useProgressClock'
  import { fmtDatetime } from '@/utils/datetime'
  import { fmtNumber } from '@/utils/number'

  const props = defineProps<{
    sample?: {
      milestone?: components['schemas']['PipelineProgressMilestone']
      lastAdvanceAt?: number | string | null
      lastHeartbeatAt?: number | string | null
      checkpointRows?: number | null
      checkpointUpdatedAt?: number | string | null
    }
    running: boolean
    now: number
  }>()
  const { t, te } = useI18n()

  const hasDetails = computed(() => props.running || props.sample?.checkpointRows != null)

  function milestoneLabel(
    milestone: NonNullable<components['schemas']['PipelineProgressMilestone']>,
  ) {
    const key = `filePipelineObservability.milestones.${milestone}`
    return te(key) ? t(key) : milestone
  }
</script>

<style scoped>
  .stage-progress-details {
    color: var(--el-text-color-secondary);
    font-size: var(--el-font-size-small);
  }
</style>
