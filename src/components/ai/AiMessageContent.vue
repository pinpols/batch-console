<template>
  <div
    class="ai-message-content"
    :class="{
      'ai-message-content--plain': role === 'user',
      'ai-message-content--streaming': Boolean(streaming && content),
      'ai-message-content--streaming-md': Boolean(streaming && content),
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
      v-else-if="role === 'assistant' && hasRenderedSegments"
      class="ai-message-content__markdown"
    >
      <template v-for="(segment, index) in renderedSegments" :key="`${segment.type}-${index}`">
        <AiMermaidBlock
          v-if="segment.type === 'mermaid'"
          :code="segment.code"
          :mobile="mobile"
          :default-expanded="true"
        />
        <div
          v-else-if="segment.type === 'mermaid-pending'"
          class="ai-mermaid-pending"
          role="status"
        >
          <div class="ai-mermaid-pending__head">
            <GitBranch :size="14" aria-hidden="true" />
            <span>{{ t('aiDiag.diagramStreaming') }}</span>
            <span class="ai-mermaid-pending__dot" aria-hidden="true" />
          </div>
          <pre
            v-if="segment.code"
            class="ai-mermaid-pending__code"
          ><code>{{ segment.code }}</code></pre>
        </div>
        <AiDiffBlock v-else-if="segment.type === 'diff'" :code="segment.code" :mobile="mobile" />
        <div
          v-else
          v-memo="[segment.memoKey]"
          class="ai-message-content__segment"
          v-safe-html="segment.html"
        />
      </template>
    </div>
    <span v-else class="ai-message-content__text">{{ content }}</span>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref } from 'vue'
  import { copyText } from '@/utils/clipboard'
  import { ElMessage } from 'element-plus'
  import { useI18n } from 'vue-i18n'
  import { Check, Copy, GitBranch } from '@lucide/vue'
  import AiMermaidBlock from '@/components/ai/AiMermaidBlock.vue'
  import AiDiffBlock from '@/components/ai/AiDiffBlock.vue'
  import {
    adaptAiInternalRouteForDevice,
    healStreamingMarkdown,
    isAllowedInternalAiRoute,
    renderAiMarkdown,
    splitAiMarkdownSegments,
    splitMarkdownBlocks,
  } from '@/utils/aiMarkdown'

  const props = withDefaults(
    defineProps<{
      content: string
      role: 'user' | 'assistant'
      streaming?: boolean
      showCopyButton?: boolean
      mobile?: boolean
      hasLiveSteps?: boolean
    }>(),
    { streaming: false, showCopyButton: true, mobile: false, hasLiveSteps: false },
  )
  const emit = defineEmits<{ navigate: [to: string] }>()
  const { t } = useI18n({ useScope: 'global' })

  type RenderedSegment =
    | { type: 'markdown'; memoKey: string; html: string }
    | { type: 'mermaid'; code: string }
    | { type: 'mermaid-pending'; code: string }
    | { type: 'diff'; code: string }

  // 块级 HTML 渲染缓存：流式期间已闭合块直接复用上次结果并由 v-memo 冻结 DOM，杜绝整段重绘闪烁
  const blockHtmlCache = new Map<string, string>()

  function renderCachedBlock(rawBlock: string, copyLabel: string, mobile: boolean): string {
    const cacheKey = `${mobile ? '1' : '0'}:${copyLabel}:${rawBlock}`
    const hit = blockHtmlCache.get(cacheKey)
    if (hit !== undefined) return hit
    const html = renderAiMarkdown(rawBlock, copyLabel, { mobile })
    if (blockHtmlCache.size > 200) {
      blockHtmlCache.clear()
    }
    blockHtmlCache.set(cacheKey, html)
    return html
  }

  const renderedSegments = computed<RenderedSegment[]>(() => {
    if (props.role !== 'assistant' || !props.content) return []
    const copyLabel = t('aiChat.copyCode')
    const rawSegments = splitAiMarkdownSegments(props.content, { streaming: props.streaming })
    const result: RenderedSegment[] = []
    for (let segIdx = 0; segIdx < rawSegments.length; segIdx += 1) {
      const segment = rawSegments[segIdx]
      if (segment.type !== 'markdown') {
        result.push(segment)
        continue
      }
      const blocks = splitMarkdownBlocks(segment.content)
      const isLastSegment = segIdx === rawSegments.length - 1
      for (let blockIdx = 0; blockIdx < blocks.length; blockIdx += 1) {
        const isStreamingTail =
          Boolean(props.streaming) && isLastSegment && blockIdx === blocks.length - 1
        const effectiveRaw = isStreamingTail
          ? healStreamingMarkdown(blocks[blockIdx])
          : blocks[blockIdx]
        const memoKey = `${props.mobile ? '1' : '0'}:${copyLabel}:${effectiveRaw}`
        result.push({
          type: 'markdown',
          memoKey,
          html: renderCachedBlock(effectiveRaw, copyLabel, props.mobile),
        })
      }
    }
    return result
  })

  const hasRenderedSegments = computed(() => renderedSegments.value.length > 0)
  const copied = ref(false)
  let copyTimer: ReturnType<typeof setTimeout> | null = null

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
    position: relative;
    min-width: 0;
    overflow-wrap: anywhere;
    font-size: 13px;
    line-height: 1.6;
    color: var(--color-text-secondary);
  }

  /* 绝对定位悬浮复制按钮：流式结束显现时不挤压首行正文，彻底消除结束瞬间的横排跳动 */
  .ai-message-content__copy {
    position: absolute;
    top: -2px;
    right: -2px;
    z-index: 2;
    opacity: 0;
    background: color-mix(in srgb, var(--color-bg-card) 88%, transparent);
    backdrop-filter: blur(6px);
    transition: opacity 150ms ease;
  }

  .ai-message-content:hover .ai-message-content__copy,
  .ai-message-content:focus-within .ai-message-content__copy {
    opacity: 1;
  }

  @media (hover: none) {
    .ai-message-content__copy {
      opacity: 0.85;
    }
  }

  .ai-message-content__segment:not(:last-child) {
    contain: layout style;
  }

  .ai-message-content--plain {
    font-size: 13px;
    line-height: 1.55;
    font-weight: 500;
    color: var(--color-text-primary);
    white-space: pre-wrap;
  }

  .ai-message-content__text {
    white-space: pre-wrap;
  }

  /* Claude/GPT 风格柔和呼吸圆点光标：精准落点在末段或末列表项末尾，避免在 <ul>/<ol> 下方凭空撑出空行 */
  .ai-message-content--streaming .ai-message-content__text::after,
  .ai-message-content--streaming
    .ai-message-content__segment:last-child
    :deep(> :last-child:not(table):not(div):not(pre):not(hr):not(ul):not(ol))::after,
  .ai-message-content--streaming
    .ai-message-content__segment:last-child
    :deep(> ul:last-child > li:last-child)::after,
  .ai-message-content--streaming
    .ai-message-content__segment:last-child
    :deep(> ol:last-child > li:last-child)::after {
    content: '';
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 5px;
    vertical-align: 0.08em;
    border-radius: 50%;
    background: var(--color-primary);
    animation: ai-cursor-blink 1.1s ease-in-out infinite;
  }

  .ai-mermaid-pending {
    margin: 8px 0;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .ai-mermaid-pending__head {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 8px 12px;
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 550;
  }

  .ai-mermaid-pending__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-primary);
    animation: ai-dot-pulse 1.2s ease-in-out infinite;
  }

  .ai-mermaid-pending__code {
    margin: 0;
    padding: 10px 12px;
    max-height: 200px;
    overflow: auto;
    border-top: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--surface-recessed) 55%, var(--color-bg-card));
    color: var(--color-text-secondary);
    font-family: var(--font-family-mono);
    font-size: var(--font-size-xs);
    line-height: 1.5;
    white-space: pre-wrap;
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
    margin: 0 0 0.55em;
  }

  .ai-message-content__markdown :deep(strong) {
    color: var(--color-text-primary);
    font-weight: 600;
  }

  .ai-message-content__markdown :deep(h1),
  .ai-message-content__markdown :deep(h2),
  .ai-message-content__markdown :deep(h3),
  .ai-message-content__markdown :deep(h4) {
    margin: 0.9em 0 0.35em;
    font-weight: 600;
    line-height: 1.38;
    color: var(--color-text-primary);
  }

  .ai-message-content__markdown :deep(h2:not(:first-child)) {
    padding-top: 8px;
    border-top: 1px dashed color-mix(in srgb, var(--color-border-light) 78%, transparent);
  }

  .ai-message-content__markdown :deep(h1) {
    font-size: 1.15em;
  }

  .ai-message-content__markdown :deep(h2) {
    font-size: 1.08em;
  }

  .ai-message-content__markdown :deep(h3),
  .ai-message-content__markdown :deep(h4) {
    font-size: 1em;
  }

  .ai-message-content__markdown :deep(ul),
  .ai-message-content__markdown :deep(ol) {
    margin: 0 0 0.55em;
    padding-left: 1.38em;
  }

  .ai-message-content__markdown :deep(li) {
    margin-bottom: 0.2em;
  }

  .ai-message-content__markdown :deep(li > p) {
    margin-bottom: 0.2em;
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
    padding: 0.08em 0.38em;
    border-radius: 5px;
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    color: var(--color-text-primary);
    font-size: 0.86em;
  }

  .ai-message-content__markdown :deep(table) {
    width: 100%;
    max-width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    margin: 0.55em 0;
    border: 1px solid var(--color-border-light);
    border-radius: 10px;
    overflow: hidden;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    background: var(--color-bg-card);
  }

  .ai-message-content__markdown :deep(th),
  .ai-message-content__markdown :deep(td) {
    padding: 6px 10px;
    border-bottom: 1px solid var(--color-border-light);
    text-align: left;
    vertical-align: top;
    line-height: 1.48;
  }

  .ai-message-content__markdown :deep(th) {
    background: var(--surface-recessed);
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-secondary);
    white-space: nowrap;
  }

  .ai-message-content__markdown :deep(td) {
    white-space: normal;
    word-break: break-word;
    overflow-wrap: anywhere;
  }

  .ai-message-content__markdown :deep(td:first-child) {
    min-width: 112px;
    font-weight: 500;
    color: var(--color-text-primary);
  }

  .ai-message-content__markdown :deep(td code) {
    white-space: normal;
    overflow-wrap: anywhere;
    word-break: break-word;
  }

  .ai-message-content__markdown :deep(tbody tr:last-child td) {
    border-bottom: 0;
  }

  .ai-message-content__markdown :deep(tbody tr:nth-child(even)) {
    background: color-mix(in srgb, var(--surface-recessed) 42%, transparent);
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
    padding: 10px 14px;
    max-height: 420px;
    overflow: auto;
    -webkit-overflow-scrolling: touch;
    white-space: pre;
    font-size: 12.5px;
    line-height: 1.55;
    tab-size: 2;
  }

  .ai-message-content__markdown :deep(.ai-markdown__code-lang) {
    text-transform: uppercase;
    letter-spacing: 0.04em;
    font-size: 10.5px;
    font-weight: 600;
    color: var(--color-text-tertiary);
  }

  /* 轻量语法高亮色板（浅色 / 深色自动适配，兼顾桌面与手机阅读对比度） */
  .ai-message-content__markdown :deep(.ai-tok--kw) {
    color: #1d4ed8; /* hex-exempt: 代码语法高亮语义色板，浅深色成对维护，无通用 token */
    font-weight: 600;
  }

  .ai-message-content__markdown :deep(.ai-tok--str) {
    color: #15803d; /* hex-exempt: 代码语法高亮语义色板，浅深色成对维护，无通用 token */
  }

  .ai-message-content__markdown :deep(.ai-tok--num) {
    color: #b45309; /* hex-exempt: 代码语法高亮语义色板，浅深色成对维护，无通用 token */
  }

  .ai-message-content__markdown :deep(.ai-tok--cmt) {
    color: var(--color-text-tertiary);
    font-style: italic;
  }

  .ai-message-content__markdown :deep(.ai-tok--key) {
    color: #0369a1; /* hex-exempt: 代码语法高亮语义色板，浅深色成对维护，无通用 token */
  }

  .ai-message-content__markdown :deep(.ai-tok--flag) {
    color: #7c3aed; /* hex-exempt: 代码语法高亮语义色板，浅深色成对维护，无通用 token */
  }

  .ai-message-content__markdown :deep(.ai-tok--type) {
    color: #0f766e; /* hex-exempt: 代码语法高亮语义色板，浅深色成对维护，无通用 token */
  }

  .ai-message-content__markdown :deep(.ai-tok--err) {
    color: var(--color-danger-text);
    font-weight: 600;
  }

  :global(html.dark) .ai-message-content__markdown :deep(.ai-tok--kw) {
    color: #60a5fa; /* hex-exempt: 代码语法高亮语义色板，浅深色成对维护，无通用 token */
  }

  :global(html.dark) .ai-message-content__markdown :deep(.ai-tok--str) {
    color: #4ade80; /* hex-exempt: 代码语法高亮语义色板，浅深色成对维护，无通用 token */
  }

  :global(html.dark) .ai-message-content__markdown :deep(.ai-tok--num) {
    color: #fbbf24; /* hex-exempt: 代码语法高亮语义色板，浅深色成对维护，无通用 token */
  }

  :global(html.dark) .ai-message-content__markdown :deep(.ai-tok--key) {
    color: #38bdf8; /* hex-exempt: 代码语法高亮语义色板，浅深色成对维护，无通用 token */
  }

  :global(html.dark) .ai-message-content__markdown :deep(.ai-tok--flag) {
    color: #c084fc; /* hex-exempt: 代码语法高亮语义色板，浅深色成对维护，无通用 token */
  }

  :global(html.dark) .ai-message-content__markdown :deep(.ai-tok--type) {
    color: #2dd4bf; /* hex-exempt: 代码语法高亮语义色板，浅深色成对维护，无通用 token */
  }

  @media (max-width: 768px) {
    .ai-message-content__markdown :deep(pre) {
      padding: 9px 11px;
      max-height: 300px;
      font-size: 12px;
      line-height: 1.5;
    }

    .ai-message-content__markdown :deep(.ai-markdown__code-head) {
      padding: 5px 10px;
    }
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
      opacity: 0.92;
      transform: scale(1);
    }
    50% {
      opacity: 0.32;
      transform: scale(0.84);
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
    .ai-message-content--streaming
      .ai-message-content__segment:last-child
      :deep(> :last-child:not(table):not(div):not(pre):not(hr):not(ul):not(ol))::after,
    .ai-message-content--streaming
      .ai-message-content__segment:last-child
      :deep(> ul:last-child > li:last-child)::after,
    .ai-message-content--streaming
      .ai-message-content__segment:last-child
      :deep(> ol:last-child > li:last-child)::after,
    .ai-mermaid-pending__dot,
    .ai-thinking__dots span {
      animation: none;
      opacity: 0.7;
    }
  }
</style>
