<template>
  <div class="policy-value">
    <span :class="(seconds ?? 0) > 0 ? 'policy-value__active' : 'policy-value__disabled'">{{
      valueLabel
    }}</span>
    <el-tag v-if="(seconds ?? 0) > 0" :type="severityType" effect="plain" size="small">
      {{ severity }}
    </el-tag>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'

  const props = defineProps<{
    seconds: number | null | undefined
    severity: string | null | undefined
  }>()

  const { t, n } = useI18n({ useScope: 'global' })
  const valueLabel = computed(() => {
    if (props.seconds == null || props.seconds <= 0) {
      return t('jobMonitoringPolicy.disabled')
    }
    if (props.seconds % 60 === 0) {
      const minutes = props.seconds / 60
      const formattedMinutes = n(minutes)
      return t('jobMonitoringPolicy.minutesValue', { minutes: formattedMinutes })
    }
    const formattedSeconds = n(props.seconds)
    return t('jobMonitoringPolicy.secondsValue', { seconds: formattedSeconds })
  })
  const severityType = computed(() => {
    switch (props.severity) {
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
  .policy-value {
    display: inline-flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
  }

  .policy-value__active {
    color: var(--color-text-primary);
    font-weight: 500;
  }

  .policy-value__disabled {
    color: var(--color-text-tertiary);
  }
</style>
