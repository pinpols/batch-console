<template>
  <div v-if="supportsStartDeadline" class="scheduled-policy">
    <div class="scheduled-policy__row">
      <span class="scheduled-policy__label">
        <CalendarClock :size="14" aria-hidden="true" />
        {{ t('jobMonitoringPolicy.startGrace') }}
      </span>
      <PolicyValue :seconds="job.startGraceSeconds" :severity="job.startGraceSeverity" />
    </div>
    <div class="scheduled-policy__row">
      <span class="scheduled-policy__label">
        <Clock3 :size="14" aria-hidden="true" />
        {{ t('jobMonitoringPolicy.completionDeadline') }}
      </span>
      <PolicyValue
        v-if="(job.dependencyCompletionWindowSeconds ?? 0) > 0"
        :seconds="job.dependencyCompletionWindowSeconds"
        :severity="job.completionDeadlineSeverity"
      />
      <span v-else-if="deadlineLabel" class="scheduled-policy__deadline">
        {{ deadlineLabel }}
        <el-tag effect="plain" size="small" :type="severityType">
          {{ job.completionDeadlineSeverity ?? 'WARN' }}
        </el-tag>
      </span>
      <span v-else class="scheduled-policy__disabled">
        {{ t('jobMonitoringPolicy.disabled') }}
      </span>
    </div>
  </div>
  <span v-else class="scheduled-policy__manual">
    {{ t('jobMonitoringPolicy.manualScheduleHintShort') }}
  </span>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { CalendarClock, Clock3 } from '@lucide/vue'
  import type { ConsoleJobDefinitionResponse } from '@/types/console-api'
  import PolicyValue from './JobMonitoringPolicyValue.vue'

  const props = defineProps<{ job: ConsoleJobDefinitionResponse }>()
  const { t } = useI18n({ useScope: 'global' })

  const isDependent = computed(() => Boolean(props.job.dependsOnJobCode?.trim()))
  const supportsStartDeadline = computed(
    () =>
      props.job.scheduleType === 'CRON' ||
      isDependent.value ||
      (props.job.startGraceSeconds ?? 0) > 0 ||
      (props.job.dependencyCompletionWindowSeconds ?? 0) > 0 ||
      Boolean(props.job.completionDeadlineLocalTime),
  )
  const deadlineLabel = computed(() => {
    if (!props.job.completionDeadlineLocalTime) return ''
    const localTime = props.job.completionDeadlineLocalTime.slice(0, 5)
    const dayLabel =
      props.job.completionDeadlineDayOffset === 1
        ? t('jobMonitoringPolicy.nextDay')
        : t('jobMonitoringPolicy.sameDay')
    return `${dayLabel} ${localTime}`
  })
  const severityType = computed(() => {
    switch (props.job.completionDeadlineSeverity) {
      case 'CRITICAL':
      case 'ERROR':
        return 'danger'
      case 'WARN':
        return 'warning'
      default:
        return 'info'
    }
  })
</script>

<style scoped>
  .scheduled-policy {
    display: inline-grid;
    grid-template-columns: 184px minmax(0, auto);
    align-items: center;
    gap: 10px;
    min-width: 0;
    font-size: 12px;
    white-space: nowrap;
  }

  .scheduled-policy__row {
    display: inline-flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
  }

  .scheduled-policy__row + .scheduled-policy__row {
    padding-left: 10px;
    border-left: 1px solid var(--el-border-color-lighter);
  }

  .scheduled-policy__label {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 4px;
    color: var(--el-text-color-secondary);
    white-space: nowrap;
  }

  .scheduled-policy__label :deep(svg) {
    flex: 0 0 auto;
  }

  .scheduled-policy__deadline {
    display: inline-flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: 5px;
    color: var(--color-text-primary);
    font-weight: 500;
    white-space: nowrap;
  }

  .scheduled-policy__disabled,
  .scheduled-policy__manual {
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }
</style>
