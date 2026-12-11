<template>
  <div v-if="sources.length" class="ai-sources" :aria-label="t('aiChat.sources')">
    <span class="ai-sources__label">{{ t('aiChat.sources') }}</span>
    <span v-for="source in sources" :key="source.source" class="ai-sources__pill">
      <FileText :size="12" aria-hidden="true" />
      <span>{{ source.source }}</span>
    </span>
  </div>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { FileText } from '@lucide/vue'
  import type { AiChatResponse } from '@/types/console-api'

  defineProps<{ sources: AiChatResponse['sources'] }>()
  const { t } = useI18n({ useScope: 'global' })
</script>

<style scoped>
  .ai-sources {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: var(--space-xs);
  }

  .ai-sources__label {
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    font-weight: 500;
  }

  .ai-sources__pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    padding: 2px 8px;
    border: 1px solid var(--color-border-light);
    border-radius: 999px;
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    line-height: 1.45;
  }
</style>
