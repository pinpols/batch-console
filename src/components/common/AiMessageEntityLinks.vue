<template>
  <div v-if="links.length" class="ai-entity-links" :aria-label="t('aiPanel.entityLinksTitle')">
    <span class="ai-entity-links__label">{{ t('aiPanel.entityLinksTitle') }}</span>
    <button
      v-for="item in links"
      :key="item.key"
      type="button"
      class="ai-entity-links__chip"
      @click="emit('navigate', item.to)"
    >
      <span>{{ labelFor(item) }}</span>
      <ArrowUpRight :size="12" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ArrowUpRight } from '@lucide/vue'
  import { extractAiMessageEntityLinks, type AiExtractedEntityLink } from '@/utils/aiMessageLinks'

  const props = defineProps<{
    content: string
    mobile?: boolean
  }>()

  const emit = defineEmits<{ navigate: [to: string] }>()
  const { t } = useI18n({ useScope: 'global' })

  const links = computed(() => extractAiMessageEntityLinks(props.content, { mobile: props.mobile }))

  function labelFor(item: AiExtractedEntityLink): string {
    switch (item.kind) {
      case 'workflow-run':
        return t('aiDiag.evWorkflowRun', { id: item.id })
      case 'job-instance':
        return t('aiPanel.entityJobInstance', { id: item.id })
      case 'dead-letter':
        return t('aiDiag.evDeadLetterItem', { id: item.id })
      case 'trace':
        return t('aiPanel.entityTrace', {
          id: item.id.length > 14 ? `${item.id.slice(0, 12)}…` : item.id,
        })
    }
  }
</script>

<style scoped>
  .ai-entity-links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: var(--space-xs);
  }

  .ai-entity-links__label {
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    font-weight: 500;
  }

  .ai-entity-links__chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 9px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border-light));
    border-radius: 999px;
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
    font-size: var(--font-size-xs);
    font-weight: 500;
    line-height: 1.4;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-entity-links__chip:hover {
    border-color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 16%, var(--color-bg-card));
  }

  .ai-entity-links__chip:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }
</style>
