<template>
  <nav v-if="links.length" class="related-pages" :aria-label="t('pageHeader.relatedPages')">
    <span class="related-pages__label">
      <Compass :size="13" class="related-pages__icon" aria-hidden="true" />
      <span>{{ t('pageHeader.relatedPages') }}</span>
    </span>
    <div class="related-pages__list">
      <router-link v-for="path in links" :key="path" :to="path" class="related-pages__chip">
        <span>{{ t(pageTitleKey(path)) }}</span>
        <ArrowUpRight :size="12" class="related-pages__arrow" aria-hidden="true" />
      </router-link>
    </div>
  </nav>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ArrowUpRight, Compass } from '@lucide/vue'
  import { pageTitleKey } from '@/constants/pageMeta'
  import { useRouteAccess } from '@/composables/useRouteAccess'

  /** 概览类页面互相指路；只列当前角色能打开的页面。 */
  const props = defineProps<{ paths: readonly string[] }>()

  const { t } = useI18n({ useScope: 'global' })
  const { canOpenPath } = useRouteAccess()
  const links = computed(() => props.paths.filter((path) => canOpenPath(path)))
</script>

<style scoped>
  .related-pages {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 0;
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
  }

  .related-pages__label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--color-text-tertiary);
    font-weight: 500;
    white-space: nowrap;
  }

  .related-pages__icon {
    opacity: 0.78;
  }

  .related-pages__list {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .related-pages__chip {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 26px;
    padding: 0 9px 0 10px;
    border-radius: 999px;
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-card) 84%, var(--color-bg-canvas) 16%);
    color: var(--color-text-primary);
    font-size: 12px;
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    transition:
      border-color 0.15s ease,
      background-color 0.15s ease,
      color 0.15s ease,
      transform 0.12s cubic-bezier(0.32, 0.72, 0, 1);
  }

  .related-pages__arrow {
    color: var(--color-text-tertiary);
    transition:
      transform 0.15s ease,
      color 0.15s ease;
  }

  .related-pages__chip:hover,
  .related-pages__chip:focus-visible {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border) 58%);
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card) 92%);
    color: var(--color-primary-text);
  }

  .related-pages__chip:hover .related-pages__arrow,
  .related-pages__chip:focus-visible .related-pages__arrow {
    color: var(--color-primary-text);
    transform: translate(1px, -1px);
  }

  .related-pages__chip:active {
    transform: scale(0.96);
  }

  @media (prefers-reduced-motion: reduce) {
    .related-pages__chip,
    .related-pages__arrow {
      transition: none;
      transform: none;
    }
  }
</style>
