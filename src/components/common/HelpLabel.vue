<template>
  <span class="help-label">
    <slot>{{ label }}</slot>
    <el-tooltip
      v-if="tip"
      :content="tip"
      effect="light"
      popper-class="help-label-tooltip"
      placement="top-start"
      :offset="8"
      :show-after="200"
      :trigger-keys="[]"
    >
      <button type="button" class="help-label__trigger" :aria-label="tip">
        <QuestionFilled
          :size="13.5"
          :stroke-width="1.9"
          class="help-label__icon"
          aria-hidden="true"
        />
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
    gap: 5px;
  }

  .help-label__trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    padding: 0;
    margin: 0;
    border: none;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: help;
    flex-shrink: 0;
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
    display: block;
    color: currentColor;
  }

  @media (prefers-reduced-motion: reduce) {
    .help-label__trigger {
      transition: none;
    }
  }
</style>
