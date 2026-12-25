<template>
  <nav v-if="links.length" class="related-pages" :aria-label="t('pageHeader.relatedPages')">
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
  import JumpLinkChip from './JumpLinkChip.vue'
  import { pageTitleKey } from '@/constants/pageMeta'
  import { useRouteAccess } from '@/composables/useRouteAccess'

  /** 概览类页面跨页直达胶囊；只列当前角色能打开的页面，不附加冗余前缀文字。 */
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
    margin: 0;
  }

  .related-pages__list {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
</style>
