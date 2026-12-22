<template>
  <Teleport to="body">
    <Transition name="floating-bulk-slide">
      <div
        v-if="selectedCount > 0"
        class="floating-bulk-bar"
        role="region"
        :aria-label="t('common.selectedCount', { n: selectedCount })"
      >
        <span class="floating-bulk-bar__count">
          {{ t('common.selectedCount', { n: selectedCount }) }}
        </span>
        <span
          class="floating-bulk-bar__sep toolbar-divider toolbar-divider--strong"
          aria-hidden="true"
        />
        <div class="floating-bulk-bar__actions">
          <slot />
        </div>
        <el-button link size="small" class="floating-bulk-bar__clear" @click="emit('clear')">
          {{ t('common.clearSelection') }}
        </el-button>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'

  defineProps<{
    selectedCount: number
  }>()

  const emit = defineEmits<{ clear: [] }>()
  const { t } = useI18n({ useScope: 'global' })
</script>

<style scoped>
  .floating-bulk-bar {
    position: fixed;
    left: 50%;
    bottom: 20px;
    transform: translateX(-50%);
    z-index: 1500;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    max-width: min(92vw, 760px);
    padding: 8px 14px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-strong);
    background: color-mix(in srgb, var(--color-bg-elevated) 94%, transparent);
    backdrop-filter: blur(10px);
    box-shadow: var(--shadow-pop);
  }

  .floating-bulk-bar__count {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .floating-bulk-bar__sep {
    height: 14px;
    flex-shrink: 0;
  }

  .floating-bulk-bar__actions {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .floating-bulk-bar__clear {
    color: var(--color-text-tertiary);
    margin-left: 2px;
  }

  .floating-bulk-slide-enter-active,
  .floating-bulk-slide-leave-active {
    transition:
      opacity 0.16s ease,
      transform 0.16s ease;
  }

  .floating-bulk-slide-enter-from,
  .floating-bulk-slide-leave-to {
    opacity: 0;
    transform: translate(-50%, 10px);
  }

  @media (prefers-reduced-motion: reduce) {
    .floating-bulk-slide-enter-active,
    .floating-bulk-slide-leave-active {
      transition: none;
    }
  }
</style>
