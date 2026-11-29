<template>
  <div v-if="items.length" class="active-filter-bar" role="region" :aria-label="ariaLabel">
    <el-tag
      v-for="item in items"
      :key="item.key"
      :type="item.type ?? 'info'"
      size="small"
      closable
      disable-transitions
      @close="emit('remove', item.key)"
    >
      {{ item.label }}
    </el-tag>
  </div>
</template>

<script setup lang="ts">
  export interface ActiveFilterChip {
    key: string
    label: string
    type?: 'info' | 'warning' | 'danger' | 'success' | 'primary'
  }

  withDefaults(
    defineProps<{
      items: ActiveFilterChip[]
      ariaLabel?: string
    }>(),
    { ariaLabel: 'Active filters' },
  )

  const emit = defineEmits<{
    remove: [key: string]
  }>()
</script>

<style scoped>
  .active-filter-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 0 0 10px;
  }
</style>
