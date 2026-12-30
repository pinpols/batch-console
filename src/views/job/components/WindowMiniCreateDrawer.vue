<template>
  <GovernanceWindowCreateDialog
    v-model:visible="visible"
    :tenant-id="tenantId"
    @created="(code) => emit('created', code)"
  />
</template>

<script setup lang="ts">
  import GovernanceWindowCreateDialog from '@/components/governance/GovernanceWindowCreateDialog.vue'

  defineProps<{
    tenantId: string
  }>()
  const emit = defineEmits<{
    created: [windowCode: string]
  }>()
  const visible = defineModel<boolean>('visible', { default: false })
</script>
