<template>
  <Teleport to="body">
    <div
      v-if="quote"
      data-ai-quote-popover="true"
      class="ai-quote-popover"
      :style="{ top: `${quote.top}px`, left: `${quote.left}px` }"
    >
      <button
        type="button"
        class="ai-quote-popover__btn"
        @mousedown.prevent
        @click="emit('quote', quote.text)"
      >
        <Quote :size="13" aria-hidden="true" />
        <span>{{ t('aiChat.quoteSelection') }}</span>
      </button>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { Quote } from '@lucide/vue'
  import type { AiSelectionQuoteState } from '@/composables/useAiSelectionQuote'

  defineProps<{
    quote: AiSelectionQuoteState | null
  }>()

  const emit = defineEmits<{
    quote: [text: string]
  }>()

  const { t } = useI18n({ useScope: 'global' })
</script>

<style scoped>
  .ai-quote-popover {
    position: fixed;
    z-index: var(--z-modal);
    transform: translateX(-50%);
    pointer-events: auto;
  }

  .ai-quote-popover__btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 30px;
    padding: 0 11px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 35%, var(--color-border));
    border-radius: var(--radius-pill);
    background: var(--color-bg-card);
    color: var(--color-text-primary);
    font-size: var(--font-size-xs);
    font-weight: 600;
    box-shadow: var(--shadow-surface-hover);
    cursor: pointer;
    white-space: nowrap;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-quote-popover__btn:hover {
    border-color: var(--color-primary);
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  .ai-quote-popover__btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }
</style>
