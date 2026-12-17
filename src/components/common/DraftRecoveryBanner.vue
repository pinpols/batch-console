<template>
  <div v-if="savedAt != null" class="draft-recovery-banner" role="status">
    <span class="draft-recovery-banner__main">
      <History :size="14" class="draft-recovery-banner__icon" aria-hidden="true" />
      <span>{{ t('dirtyForm.draftFound', { time: formattedTime }) }}</span>
    </span>
    <span class="draft-recovery-banner__actions">
      <el-button size="small" type="primary" @click="emit('restore')">
        {{ t('dirtyForm.draftRestore') }}
      </el-button>
      <el-button size="small" text @click="emit('discard')">
        {{ t('dirtyForm.draftDiscard') }}
      </el-button>
    </span>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { History } from '@lucide/vue'

  const props = defineProps<{
    savedAt: number | null
  }>()

  const emit = defineEmits<{
    (e: 'restore'): void
    (e: 'discard'): void
  }>()

  const { t } = useI18n({ useScope: 'global' })

  const formattedTime = computed(() => {
    if (props.savedAt == null) return ''
    const date = new Date(props.savedAt)
    const hh = String(date.getHours()).padStart(2, '0')
    const mm = String(date.getMinutes()).padStart(2, '0')
    return `${hh}:${mm}`
  })
</script>

<style scoped>
  .draft-recovery-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 12px;
    margin-bottom: 12px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 24%, transparent);
    border-radius: 10px;
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card));
    color: var(--color-primary-text);
    font-size: 12.5px;
  }
  .draft-recovery-banner__main {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    font-weight: 500;
  }
  .draft-recovery-banner__icon {
    flex-shrink: 0;
  }
  .draft-recovery-banner__actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
</style>
