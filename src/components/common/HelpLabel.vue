<template>
  <span class="help-label">
    <slot>{{ label }}</slot>
    <el-tooltip v-if="tip" :content="tip" placement="top" :show-after="240" :trigger-keys="[]">
      <button type="button" class="help-label__trigger" :aria-label="tip">
        <el-icon class="help-label__icon" aria-hidden="true"><QuestionFilled /></el-icon>
      </button>
    </el-tooltip>
  </span>
</template>

<script setup lang="ts">
  import { CircleHelp as QuestionFilled } from '@lucide/vue'

  defineProps<{
    label?: string
    tip: string
  }>()
</script>

<style scoped>
  .help-label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .help-label__trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 2px;
    margin: -2px;
    border: none;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: help;
    transition:
      color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .help-label__trigger:hover {
    color: var(--color-primary-text);
    background: var(--color-primary-soft);
  }

  .help-label__trigger:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
    color: var(--color-primary-text);
  }

  .help-label__icon {
    font-size: 14px;
    color: currentColor;
  }

  @media (prefers-reduced-motion: reduce) {
    .help-label__trigger {
      transition: none;
    }
  }
</style>
