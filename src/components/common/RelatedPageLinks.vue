<template>
  <nav v-if="links.length" class="related-pages" :aria-label="t('pageHeader.relatedPages')">
    <span class="related-pages__label">
      <Compass :size="13" class="related-pages__icon" aria-hidden="true" />
      <span>{{ t('pageHeader.relatedPages') }}</span>
    </span>
    <div class="related-pages__list">
      <JumpLinkChip v-for="path in links" :key="path" :to="path">
        {{ t(pageTitleKey(path)) }}
      </JumpLinkChip>
    </div>
  </nav>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Compass } from '@lucide/vue'
  import JumpLinkChip from './JumpLinkChip.vue'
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
</style>
