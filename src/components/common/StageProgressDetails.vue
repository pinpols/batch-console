<template>
  <div v-if="sample" class="stage-progress-details">
    <div v-if="running && sample.milestone">
      {{ t(`filePipelineObservability.milestones.${sample.milestone}`) }}
    </div>
    <div v-if="running && sample.lastAdvanceAt != null">
      {{ t('filePipelineObservability.lastAdvance', { time: fmtDatetime(sample.lastAdvanceAt) }) }}
    </div>
    <div v-if="running && sample.lastHeartbeatAt == null">
      {{ t('filePipelineObservability.noLiveSample') }}
    </div>
    <div v-else-if="running && isProgressHeartbeatStale(sample.lastHeartbeatAt, now)">
      {{ t('common.etaStalled') }}
    </div>
    <div v-if="sample.checkpointRows != null" :title="fmtDatetime(sample.checkpointUpdatedAt)">
      {{
        t('filePipelineObservability.checkpointRows', { count: fmtNumber(sample.checkpointRows) })
      }}
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import type { components } from '@/types/api.generated'
  import { isProgressHeartbeatStale } from '@/composables/useProgressClock'
  import { fmtDatetime } from '@/utils/datetime'
  import { fmtNumber } from '@/utils/number'

  defineProps<{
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
  const { t } = useI18n()
</script>

<style scoped>
  .stage-progress-details {
    color: var(--el-text-color-secondary);
    font-size: var(--el-font-size-small);
  }
</style>
