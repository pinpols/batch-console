<template>
  <GovernanceCalendarCreateDialog
    v-model:visible="visible"
    :tenant-id="tenantId"
    @created="(code) => emit('created', code)"
  />
</template>

<script setup lang="ts">
  import GovernanceCalendarCreateDialog from '@/components/governance/GovernanceCalendarCreateDialog.vue'

  defineProps<{
    tenantId: string
  }>()
  const emit = defineEmits<{
    created: [calendarCode: string]
  }>()
  const visible = defineModel<boolean>('visible', { default: false })
</script>
