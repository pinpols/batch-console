<template>
  <div
    class="ai-message-content"
    :class="{ 'ai-message-content--plain': role === 'user' }"
    @click="copyCode"
  >
    <el-button
      v-if="role === 'assistant' && !streaming && content"
      class="ai-message-content__copy"
      text
      :icon="Copy"
      :aria-label="t('aiChat.copyAnswer')"
      @click.stop="copyAnswer"
    />
    <div
      v-if="role === 'assistant' && !streaming && markdownHtml"
      v-safe-html="markdownHtml"
      class="ai-message-content__markdown"
    />
    <span v-else>{{ content }}</span>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, shallowRef } from 'vue'
  import { copyText } from '@/utils/clipboard'
  import { ElMessage } from 'element-plus'
  import { useI18n } from 'vue-i18n'
  import { Copy } from '@lucide/vue'

  const props = defineProps<{ content: string; role: 'user' | 'assistant'; streaming?: boolean }>()
  const { t } = useI18n({ useScope: 'global' })
  const render = shallowRef<((content: string, copyLabel: string) => string) | null>(null)
  const markdownHtml = computed(() => render.value?.(props.content, t('aiChat.copyCode')) ?? '')

  onMounted(async () => {
    if (props.role !== 'assistant') return
    try {
      const module = await import('@/utils/aiMarkdown')
      render.value = module.renderAiMarkdown
    } catch {
      // Keep the plain-text answer visible if the optional Markdown chunk cannot load.
    }
  })

  async function copyCode(event: MouseEvent) {
    const target = event.target
    const root = event.currentTarget
    if (!(target instanceof Element) || !(root instanceof HTMLElement)) return
    const button = target.closest<HTMLButtonElement>('[data-ai-copy-code]')
    if (!button || !root.contains(button)) return
    const code = button.closest('.ai-markdown__code')?.querySelector('code')?.textContent
    if (code == null) return
    const ok = await copyText(code)
    if (ok) ElMessage.success(t('aiChat.codeCopied'))
    else ElMessage.error(t('aiChat.codeCopyFailed'))
  }

  async function copyAnswer() {
    const ok = await copyText(props.content)
    if (ok) ElMessage.success(t('aiChat.answerCopied'))
    else ElMessage.error(t('aiChat.answerCopyFailed'))
  }
</script>

<style scoped>
  .ai-message-content {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .ai-message-content__copy {
    float: right;
    margin-left: var(--space-xs);
  }
  .ai-message-content--plain,
  .ai-message-content > span {
    white-space: pre-wrap;
  }
  .ai-message-content__markdown {
    white-space: normal;
  }
  .ai-message-content__markdown :deep(:first-child) {
    margin-top: 0;
  }
  .ai-message-content__markdown :deep(:last-child) {
    margin-bottom: 0;
  }
  .ai-message-content__markdown :deep(.ai-markdown__code) {
    max-width: 100%;
    margin-block: var(--space-sm);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    overflow: hidden;
    background: var(--surface-recessed);
  }
  .ai-message-content__markdown :deep(.ai-markdown__code-head) {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-sm);
    padding: 5px 10px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-card) 72%, var(--surface-recessed));
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
  }
  .ai-message-content__markdown :deep(.ai-markdown__code-head button) {
    border: 0;
    padding: 2px 6px;
    border-radius: 4px;
    background: transparent;
    color: var(--color-primary-text);
    cursor: pointer;
    font: inherit;
    font-weight: 500;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }
  .ai-message-content__markdown :deep(.ai-markdown__code-head button:hover) {
    background: var(--color-primary-soft);
  }
  .ai-message-content__markdown :deep(pre) {
    margin: 0;
    padding: 10px 12px;
    max-height: 420px;
    overflow: auto;
    white-space: pre;
  }
  .ai-message-content__markdown :deep(code) {
    font-family: var(--font-family-mono);
  }
  .ai-message-content__markdown :deep(a) {
    overflow-wrap: anywhere;
  }
</style>
