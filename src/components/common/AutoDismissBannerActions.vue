<template>
  <div class="auto-dismiss-actions">
    <span v-if="countdownText" class="auto-dismiss-actions__countdown">{{ countdownText }}</span>
    <div v-if="$slots.default" class="auto-dismiss-actions__primary">
      <slot />
    </div>
    <div
      class="auto-dismiss-actions__meta"
      :class="{
        'has-divider': Boolean($slots.default) || Boolean(countdownText),
      }"
    >
      <el-button
        text
        circle
        :icon="X"
        :aria-label="closeLabel"
        :title="closeLabel"
        class="auto-dismiss-actions__close"
        @click="emit('dismiss')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { X } from '@lucide/vue'

  defineProps<{
    countdownText: string
    closeLabel: string
  }>()

  const emit = defineEmits<{ dismiss: [] }>()
</script>

<style scoped>
  .auto-dismiss-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 12px;
    flex: none;
    margin-left: auto;
  }

  .auto-dismiss-actions__primary {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex: none;
  }

  .auto-dismiss-actions__meta {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }

  .auto-dismiss-actions__meta.has-divider {
    padding-left: 12px;
    border-left: 1px solid var(--color-border-light);
  }

  .auto-dismiss-actions__countdown {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 7px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-text-primary) 5%, transparent);
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    line-height: 1;
  }

  .auto-dismiss-actions__close {
    width: 24px;
    height: 24px;
    min-height: 24px;
    padding: 0;
    color: var(--color-text-tertiary);
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .auto-dismiss-actions__close:hover {
    color: var(--color-text-primary);
    background-color: var(--color-bg-hover);
  }

  .auto-dismiss-actions :deep(.el-button + .el-button) {
    margin-left: 0;
  }

  @media (max-width: 720px) {
    .auto-dismiss-actions {
      width: 100%;
      justify-content: space-between;
      gap: 8px;
    }

    .auto-dismiss-actions__meta.has-divider {
      min-width: 0;
      padding-left: 0;
      border-left: none;
    }
  }
</style>
