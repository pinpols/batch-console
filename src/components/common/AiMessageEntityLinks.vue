<template>
  <div v-if="links.length" class="ai-entity-links" :aria-label="t('aiPanel.entityLinksTitle')">
    <span class="ai-entity-links__label">{{ t('aiPanel.entityLinksTitle') }}</span>
    <div class="ai-entity-links__list">
      <button
        v-for="item in links"
        :key="item.key"
        type="button"
        class="ai-entity-links__chip"
        @click="emit('navigate', item.to)"
      >
        <span>{{ labelFor(item) }}</span>
        <ArrowUpRight :size="12" class="ai-entity-links__arrow" aria-hidden="true" />
      </button>
    </div>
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
    display: grid;
    grid-template-columns: 56px minmax(0, 1fr);
    align-items: start;
    gap: 8px;
    margin-top: 2px;
  }

  .ai-entity-links__label {
    padding-top: 4px;
    color: var(--color-text-tertiary);
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1.4;
    white-space: nowrap;
  }

  .ai-entity-links__list {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .ai-entity-links__chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 24px;
    padding: 0 9px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 24%, var(--color-border-light));
    border-radius: 7px;
    background: color-mix(in srgb, var(--color-primary) 7%, var(--color-bg-card));
    color: var(--color-primary-text);
    font-size: 12px;
    font-weight: 500;
    line-height: 1;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-entity-links__arrow {
    opacity: 0.72;
    transition: transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-entity-links__chip:hover {
    border-color: color-mix(in srgb, var(--color-primary) 52%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 13%, var(--color-bg-card));
  }

  .ai-entity-links__chip:hover .ai-entity-links__arrow {
    opacity: 1;
    transform: translate(1px, -1px);
  }

  .ai-entity-links__chip:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }
</style>
