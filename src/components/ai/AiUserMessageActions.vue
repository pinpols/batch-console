<template>
  <div v-if="content" class="ai-user-actions" :class="`ai-user-actions--${variant}`">
    <button
      v-if="canRecall"
      type="button"
      class="ai-user-actions__btn"
      :aria-label="t('aiChat.recallQuestion')"
      @click="emit('recall')"
    >
      <Undo2 :size="iconSize" aria-hidden="true" />
      <span>{{ t('aiChat.recallQuestion') }}</span>
    </button>
    <button
      type="button"
      class="ai-user-actions__btn"
      :class="{ 'is-copied': copied }"
      :aria-label="t('aiChat.copyQuestion')"
      @click="handleCopy"
    >
      <Check v-if="copied" :size="iconSize" aria-hidden="true" />
      <Copy v-else :size="iconSize" aria-hidden="true" />
      <span>{{ copied ? t('aiChat.copiedShort') : t('aiChat.copyQuestion') }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Check, Copy, Undo2 } from '@lucide/vue'
  import { copyText } from '@/utils/clipboard'

  const props = withDefaults(
    defineProps<{
      content: string
      canRecall?: boolean
      variant?: 'panel' | 'mobile' | 'chat'
    }>(),
    {
      canRecall: false,
      variant: 'panel',
    },
  )

  const emit = defineEmits<{ recall: [] }>()

  const { t } = useI18n({ useScope: 'global' })
  const copied = ref(false)
  let copiedTimer: ReturnType<typeof setTimeout> | null = null

  const iconSize = computed(() => (props.variant === 'panel' ? 12 : 13))

  async function handleCopy() {
    const ok = await copyText(props.content)
    if (ok) {
      copied.value = true
      if (copiedTimer) clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => {
        copied.value = false
      }, 1800)
      ElMessage.success(t('aiChat.questionCopied'))
    } else {
      ElMessage.error(t('aiChat.answerCopyFailed'))
    }
  }

  onBeforeUnmount(() => {
    if (copiedTimer) clearTimeout(copiedTimer)
  })
</script>

<style scoped>
  .ai-user-actions {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 4px;
  }

  .ai-user-actions--panel {
    gap: 2px;
  }

  .ai-user-actions--mobile {
    display: flex;
    gap: 6px;
    margin-top: 4px;
  }

  .ai-user-actions__btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--color-text-tertiary);
    font-size: 12px;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-user-actions--mobile .ai-user-actions__btn {
    height: 28px;
    padding: 0 9px;
    font-size: var(--font-size-xs);
  }

  .ai-user-actions__btn:hover {
    background: var(--surface-recessed);
    color: var(--color-text-primary);
  }

  .ai-user-actions__btn.is-copied {
    color: var(--color-success-text);
  }

  .ai-user-actions__btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }
</style>
