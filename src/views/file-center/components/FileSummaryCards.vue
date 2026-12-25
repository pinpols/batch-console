<template>
  <SummaryKpiStrip class="file-summary" :items="items" @select="onSelect" />
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import SummaryKpiStrip, { type SummaryKpiItem } from '@/components/common/SummaryKpiStrip.vue'
  import type { ConsoleFileSummaryResponse } from '@/types/console-api'

  const props = defineProps<{
    summary: ConsoleFileSummaryResponse | null
    activeSummaryKey: string
  }>()
  const emit = defineEmits<{
    today: []
    status: [status: 'RECEIVED' | 'LOADED' | 'FAILED']
  }>()
  const { t } = useI18n({ useScope: 'global' })

  const items = computed<SummaryKpiItem[]>(() => [
    {
      key: 'today',
      label: t('fileList.summaryArrivedToday'),
      value: props.summary?.arrivedToday ?? 0,
      tone: 'info',
      active: props.activeSummaryKey === 'today',
    },
    {
      key: 'RECEIVED',
      label: t('fileList.summaryPending'),
      value: props.summary?.pending ?? 0,
      tone: 'warning',
      active: props.activeSummaryKey === 'RECEIVED',
    },
    {
      key: 'LOADED',
      label: t('fileList.summaryProcessed'),
      value: props.summary?.processed ?? 0,
      tone: 'success',
      active: props.activeSummaryKey === 'LOADED',
    },
    {
      key: 'FAILED',
      label: t('fileList.summaryFailed'),
      value: props.summary?.failed ?? 0,
      tone: 'danger',
      active: props.activeSummaryKey === 'FAILED',
    },
  ])

  function onSelect(key: string) {
    if (key === 'today') {
      emit('today')
      return
    }
    emit('status', key as 'RECEIVED' | 'LOADED' | 'FAILED')
  }
</script>
