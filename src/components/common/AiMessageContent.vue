<template>
  <div
    class="ai-message-content"
    :data-ai-quotable="role === 'assistant' && !streaming ? 'true' : undefined"
    :class="{
      'ai-message-content--plain': role === 'user',
      'ai-message-content--streaming': Boolean(streaming && content),
      'ai-message-content--streaming-md': Boolean(
        streaming && role === 'assistant' && content && hasRenderedSegments,
      ),
    }"
    @click="onContentClick"
  >
    <el-button
      v-if="showCopyButton && role === 'assistant' && !streaming && content"
      class="ai-message-content__copy"
      text
      size="small"
      :icon="copied ? Check : Copy"
      :aria-label="t('aiChat.copyAnswer')"
      @click.stop="copyAnswer"
    />
    <div
      v-if="role === 'assistant' && streaming && !content && !hasLiveSteps"
      class="ai-thinking"
      role="status"
    >
      <span class="ai-thinking__dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span class="ai-thinking__label">{{ t('aiChat.thinking') }}</span>
    </div>
    <div
      v-else-if="role === 'assistant' && content && hasRenderedSegments"
      class="ai-message-content__markdown"
    >
      <template v-for="(segment, index) in renderedSegments" :key="`${segment.type}-${index}`">
        <AiMermaidBlock
          v-if="segment.type === 'mermaid'"
          :code="segment.code"
          :mobile="mobile"
          :default-expanded="!mobile"
        />
        <AiDiffBlock v-else-if="segment.type === 'diff'" :code="segment.code" :mobile="mobile" />
        <div v-else class="ai-message-content__md-chunk" v-safe-html="segment.html" />
      </template>
    </div>
    <span v-else-if="content" class="ai-message-content__text">{{ content }}</span>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
  import { copyText } from '@/utils/clipboard'
  import { ElMessage } from 'element-plus'
  import { useI18n } from 'vue-i18n'
  import { Check, Copy } from '@lucide/vue'
  import AiMermaidBlock from '@/components/common/AiMermaidBlock.vue'
  import AiDiffBlock from '@/components/common/AiDiffBlock.vue'
  import {
    adaptAiInternalRouteForDevice,
    isAllowedInternalAiRoute,
    type AiMarkdownSegment,
  } from '@/utils/aiMarkdown'

  const props = withDefaults(
    defineProps<{
      content: string
      role: 'user' | 'assistant'
      streaming?: boolean
      hasLiveSteps?: boolean
      showCopyButton?: boolean
      mobile?: boolean
    }>(),
    { streaming: false, hasLiveSteps: false, showCopyButton: true, mobile: false },
  )
  const emit = defineEmits<{ navigate: [to: string] }>()
  const { t } = useI18n({ useScope: 'global' })
  const markdownModule = shallowRef<{
    renderAiMarkdown: (content: string, copyLabel: string, options?: { mobile?: boolean }) => string
    splitAiMarkdownSegments: (content: string) => AiMarkdownSegment[]
  } | null>(null)

  const renderedSegments = computed(() => {
    const mod = markdownModule.value
    if (!mod || !props.content) return []
    const copyLabel = t('aiChat.copyCode')
    return mod.splitAiMarkdownSegments(props.content).map((segment) =>
      segment.type === 'markdown'
        ? {
            type: 'markdown' as const,
            html: mod.renderAiMarkdown(segment.content, copyLabel, { mobile: props.mobile }),
          }
        : segment,
    )
  })

  const hasRenderedSegments = computed(() => renderedSegments.value.length > 0)
  const copied = ref(false)
  let copyTimer: ReturnType<typeof setTimeout> | null = null

  onMounted(async () => {
    if (props.role !== 'assistant') return
    try {
      const module = await import('@/utils/aiMarkdown')
      markdownModule.value = {
        renderAiMarkdown: module.renderAiMarkdown,
        splitAiMarkdownSegments: module.splitAiMarkdownSegments,
      }
    } catch {
      // 可选 Markdown 渲染块加载失败时保持纯文本回答可见
    }
  })

  onBeforeUnmount(() => {
    if (copyTimer) clearTimeout(copyTimer)
  })

  async function onContentClick(event: MouseEvent) {
    const target = event.target
    const root = event.currentTarget
    if (!(target instanceof Element) || !(root instanceof HTMLElement)) return
    const anchor = target.closest<HTMLAnchorElement>('a[href]')
    if (anchor && root.contains(anchor)) {
      const href = anchor.getAttribute('href')
      const hasModifier = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
      if (!hasModifier && href && isAllowedInternalAiRoute(href)) {
        event.preventDefault()
        emit('navigate', adaptAiInternalRouteForDevice(href, props.mobile))
        return
      }
    }
    const button = target.closest<HTMLButtonElement>('[data-ai-copy-code]')
    if (!button || !root.contains(button)) return
    const code = button.closest('.ai-markdown__code')?.querySelector('code')?.textContent
    if (code == null) return
    const ok = await copyText(code)
    if (ok) {
      const prevLabel = button.textContent
      button.textContent = t('aiChat.copiedShort')
      button.classList.add('is-copied')
      setTimeout(() => {
        if (button.isConnected) {
          button.textContent = prevLabel || t('aiChat.copyCode')
          button.classList.remove('is-copied')
        }
      }, 1800)
      ElMessage.success(t('aiChat.codeCopied'))
    } else {
      ElMessage.error(t('aiChat.codeCopyFailed'))
    }
  }

  async function copyAnswer() {
    const ok = await copyText(props.content)
    if (ok) {
      copied.value = true
      if (copyTimer) clearTimeout(copyTimer)
      copyTimer = setTimeout(() => {
        copied.value = false
      }, 1800)
      ElMessage.success(t('aiChat.answerCopied'))
    } else {
      ElMessage.error(t('aiChat.answerCopyFailed'))
    }
  }
</script>

<style scoped>
  .ai-message-content {
    min-width: 0;
    overflow-wrap: anywhere;
    font-size: var(--font-size-md);
    line-height: 1.7;
    color: var(--color-text-primary);
  }

  .ai-message-content__copy {
    float: right;
    margin-left: var(--space-xs);
  }

  .ai-message-content--plain,
  .ai-message-content__text {
    white-space: pre-wrap;
  }

  .ai-message-content--streaming .ai-message-content__text::after,
  .ai-message-content--streaming-md
    .ai-message-content__md-chunk:last-child
    :deep(> p:last-child::after),
  .ai-message-content--streaming-md
    .ai-message-content__md-chunk:last-child
    :deep(> ul:last-child > li:last-child::after),
  .ai-message-content--streaming-md
    .ai-message-content__md-chunk:last-child
    :deep(> ol:last-child > li:last-child::after),
  .ai-message-content--streaming-md
    .ai-message-content__md-chunk:last-child
    :deep(> h1:last-child::after),
  .ai-message-content--streaming-md
    .ai-message-content__md-chunk:last-child
    :deep(> h2:last-child::after),
  .ai-message-content--streaming-md
    .ai-message-content__md-chunk:last-child
    :deep(> h3:last-child::after) {
    content: '';
    display: inline-block;
    width: 2px;
    height: 1.05em;
    margin-left: 3px;
    vertical-align: -0.15em;
    border-radius: 1px;
    background: var(--color-primary);
    animation: ai-cursor-blink 0.9s steps(2, start) infinite;
  }

  .ai-thinking {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 4px 0;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-sm);
  }

  .ai-thinking__dots {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .ai-thinking__dots span {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-primary);
    opacity: 0.35;
    animation: ai-dot-pulse 1.2s ease-in-out infinite;
  }

  .ai-thinking__dots span:nth-child(2) {
    animation-delay: 0.18s;
  }

  .ai-thinking__dots span:nth-child(3) {
    animation-delay: 0.36s;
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

  .ai-message-content__markdown :deep(p) {
    margin: 0 0 0.72em;
  }

  .ai-message-content__markdown :deep(h1),
  .ai-message-content__markdown :deep(h2),
  .ai-message-content__markdown :deep(h3),
  .ai-message-content__markdown :deep(h4) {
    margin: 1.1em 0 0.45em;
    font-weight: 600;
    line-height: 1.38;
    color: var(--color-text-primary);
  }

  .ai-message-content__markdown :deep(h1) {
    font-size: 1.2em;
  }

  .ai-message-content__markdown :deep(h2) {
    font-size: 1.1em;
  }

  .ai-message-content__markdown :deep(h3),
  .ai-message-content__markdown :deep(h4) {
    font-size: 1em;
  }

  .ai-message-content__markdown :deep(ul),
  .ai-message-content__markdown :deep(ol) {
    margin: 0 0 0.78em;
    padding-left: 1.45em;
  }

  .ai-message-content__markdown :deep(li) {
    margin-bottom: 0.3em;
  }

  .ai-message-content__markdown :deep(li > p) {
    margin-bottom: 0.25em;
  }

  .ai-message-content__markdown :deep(blockquote) {
    position: relative;
    margin: 0.75em 0;
    padding: 8px 12px 8px 16px;
    border-radius: var(--radius-control);
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
  }

  .ai-message-content__markdown :deep(blockquote::before) {
    content: '';
    position: absolute;
    left: 4px;
    top: 6px;
    bottom: 6px;
    width: 3px;
    border-radius: 999px;
    background: var(--color-primary);
  }

  .ai-message-content__markdown :deep(hr) {
    border: 0;
    border-top: 1px solid var(--color-border-light);
    margin: 1em 0;
  }

  .ai-message-content__markdown :deep(:not(pre) > code) {
    padding: 0.12em 0.42em;
    border-radius: 5px;
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    color: var(--color-text-primary);
    font-size: 0.88em;
  }

  .ai-message-content__markdown :deep(table) {
    display: block;
    max-width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    border-collapse: collapse;
    margin: 0.75em 0;
    font-size: var(--font-size-sm);
    font-variant-numeric: tabular-nums;
  }

  .ai-message-content__markdown :deep(th),
  .ai-message-content__markdown :deep(td) {
    padding: 6px 10px;
    border: 1px solid var(--color-border-light);
    text-align: left;
    white-space: nowrap;
  }

  .ai-message-content__markdown :deep(tbody tr:nth-child(even)) {
    background: color-mix(in srgb, var(--surface-recessed) 55%, transparent);
  }

  .ai-message-content__markdown :deep(th) {
    background: var(--surface-recessed);
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .ai-message-content__markdown :deep(.ai-markdown__code) {
    max-width: 100%;
    margin-block: var(--space-sm);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    overflow: hidden;
    background: var(--surface-recessed);
  }

  .ai-message-content__markdown :deep(.ai-markdown__code-head) {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-sm);
    padding: 6px 12px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-card) 72%, var(--surface-recessed));
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-family: var(--font-family-mono);
  }

  .ai-message-content__markdown :deep(.ai-markdown__code-head button) {
    border: 0;
    padding: 2px 8px;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--color-primary-text);
    cursor: pointer;
    font-family: var(--font-sans);
    font-size: var(--font-size-xs);
    font-weight: 500;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-message-content__markdown :deep(.ai-markdown__code-head button:hover) {
    background: var(--color-primary-soft);
  }

  .ai-message-content__markdown :deep(.ai-markdown__code-head button.is-copied) {
    color: var(--color-success-text);
    background: var(--color-success-light);
  }

  .ai-message-content__markdown :deep(pre) {
    margin: 0;
    padding: 12px 14px;
    max-height: 420px;
    overflow: auto;
    white-space: pre;
    font-size: var(--font-size-sm);
    line-height: 1.55;
  }

  .ai-message-content__markdown :deep(code) {
    font-family: var(--font-family-mono);
  }

  .ai-message-content__markdown :deep(a) {
    color: var(--color-primary-text);
    overflow-wrap: anywhere;
  }

  .ai-message-content__markdown :deep(a.ai-inline-link--entity) {
    display: inline-flex;
    align-items: baseline;
    gap: 2px;
    padding: 0 5px;
    border-radius: 5px;
    background: var(--color-primary-soft);
    text-decoration: none;
    font-weight: 500;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-message-content__markdown :deep(a.ai-inline-link--entity:hover) {
    background: color-mix(in srgb, var(--color-primary) 18%, var(--color-bg-card));
    text-decoration: underline;
  }

  .ai-message-content__markdown :deep(a.ai-inline-link:focus-visible) {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
    border-radius: 4px;
  }

  @keyframes ai-cursor-blink {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0;
    }
  }

  @keyframes ai-dot-pulse {
    0%,
    80%,
    100% {
      opacity: 0.3;
      transform: scale(0.85);
    }
    40% {
      opacity: 1;
      transform: scale(1);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ai-message-content--streaming .ai-message-content__text::after,
    .ai-message-content--streaming-md .ai-message-content__md-chunk:last-child :deep(::after),
    .ai-thinking__dots span {
      animation: none;
      opacity: 0.7;
    }
  }
</style>
