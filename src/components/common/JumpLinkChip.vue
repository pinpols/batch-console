<template>
  <router-link :to="to" class="jump-chip">
    <span class="jump-chip__label"><slot /></span>
    <ArrowUpRight :size="12" class="jump-chip__arrow" aria-hidden="true" />
  </router-link>
</template>

<script setup lang="ts">
  import type { RouteLocationRaw } from 'vue-router'
  import { ArrowUpRight } from '@lucide/vue'

  /** 跨页跳转统一胶囊：相关页面、卡片「前往 xx」等入口共用同一视觉与交互，避免链接/文字按钮混用。 */
  defineProps<{ to: RouteLocationRaw }>()
</script>

<style scoped>
  .jump-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: var(--control-height-sm, 28px);
    padding: 0 10px 0 11px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-card) 84%, var(--color-bg-canvas) 16%);
    color: var(--color-text-primary);
    font-size: 12px;
    font-weight: 500;
    line-height: 1;
    text-decoration: none;
    white-space: nowrap;
    transition:
      border-color 0.15s ease,
      background-color 0.15s ease,
      color 0.15s ease,
      transform 0.12s cubic-bezier(0.32, 0.72, 0, 1);
  }

  .jump-chip__arrow {
    flex-shrink: 0;
    color: var(--color-text-tertiary);
    transition:
      transform 0.15s ease,
      color 0.15s ease;
  }

  .jump-chip:hover,
  .jump-chip:focus-visible {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border) 58%);
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card) 92%);
    color: var(--color-primary-text);
  }

  .jump-chip:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .jump-chip:active {
    transform: scale(0.97);
  }

  .jump-chip:hover .jump-chip__arrow,
  .jump-chip:focus-visible .jump-chip__arrow {
    color: var(--color-primary-text);
    transform: translate(1px, -1px);
  }

  .jump-chip:active {
    transform: scale(0.96);
  }

  @media (prefers-reduced-motion: reduce) {
    .jump-chip,
    .jump-chip__arrow {
      transition: none;
      transform: none;
    }
  }
</style>
