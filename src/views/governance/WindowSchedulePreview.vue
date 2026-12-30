<template>
  <SharedWindowSchedulePreview
    :start-time="startTime"
    :end-time="endTime"
    :timezone="timezone"
    :allow-cross-day="allowCrossDay"
  />
</template>

<script setup lang="ts">
  import SharedWindowSchedulePreview from '@/components/governance/WindowSchedulePreview.vue'

  defineProps<{
    startTime: string
    endTime: string
    timezone: string
    allowCrossDay: boolean
  }>()
</script>
