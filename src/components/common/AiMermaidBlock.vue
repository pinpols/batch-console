<template>
  <div class="ai-mermaid" :class="{ 'ai-mermaid--mobile': mobile }">
    <div class="ai-mermaid__head">
      <button
        type="button"
        class="ai-mermaid__toggle"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        <GitBranch :size="14" aria-hidden="true" />
        <span class="ai-mermaid__title">{{ title || t('aiDiag.diagramTitle') }}</span>
        <ChevronDown
          :size="14"
          class="ai-mermaid__chevron"
          :class="{ 'is-open': expanded }"
          aria-hidden="true"
        />
      </button>
      <div v-if="expanded" class="ai-mermaid__actions">
        <button
          v-if="!renderFailed"
          type="button"
          class="ai-mermaid__action-btn"
          @click="showSource = !showSource"
        >
          <Code2 :size="12" aria-hidden="true" />
          <span>{{ showSource ? t('aiDiag.viewDiagram') : t('aiDiag.viewSource') }}</span>
        </button>
        <button
          type="button"
          class="ai-mermaid__action-btn"
          :class="{ 'is-copied': copied }"
          @click="copySource"
        >
          <Check v-if="copied" :size="12" aria-hidden="true" />
          <Copy v-else :size="12" aria-hidden="true" />
          <span>{{ copied ? t('aiChat.copiedShort') : t('aiChat.copyCode') }}</span>
        </button>
      </div>
    </div>

    <div v-if="expanded" class="ai-mermaid__body">
      <p v-if="renderFailed" class="ai-mermaid__fallback-hint" role="status">
        {{ t('aiDiag.diagramFallback') }}
      </p>
      <pre
        v-if="showSource || renderFailed"
        class="ai-mermaid__source"
      ><code>{{ code }}</code></pre>
      <div v-else class="ai-mermaid__canvas-wrap">
        <div v-if="rendering" class="ai-mermaid__loading" role="status">
          {{ t('common.loading') }}
        </div>
        <div ref="svgHost" class="ai-mermaid__canvas" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * 聊天与故障诊断卡共用的 Mermaid 流程图安全渲染块：
   * - 复用全局 `loadMermaid`（strict 模式）+ `setTrustedMermaidSvg`（DOMPurify 单一安全边界）；
   * - 桌面端可默认展开，手机端默认折叠以优先让结论与下一步操作落入首屏；
   * - 语法异常时平滑降级为源码展示，不破坏对话流。
   */
  import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Check, ChevronDown, Code2, Copy, GitBranch } from '@lucide/vue'
  import { loadMermaid } from '@/utils/mermaid'
  import { clearTrustedSvg, setTrustedMermaidSvg } from '@/utils/trustedMermaidSvg'
  import { copyText } from '@/utils/clipboard'

  let diagramSeed = 0

  const props = withDefaults(
    defineProps<{
      code: string
      title?: string
      defaultExpanded?: boolean
      mobile?: boolean
    }>(),
    { title: '', defaultExpanded: true, mobile: false },
  )

  const { t } = useI18n({ useScope: 'global' })
  const expanded = ref(props.defaultExpanded)
  const showSource = ref(false)
  const rendering = ref(false)
  const renderFailed = ref(false)
  const copied = ref(false)
  const svgHost = ref<HTMLElement | null>(null)
  let copiedTimer: ReturnType<typeof setTimeout> | null = null
  let renderSeq = 0

  async function renderDiagram() {
    if (!expanded.value || showSource.value) return
    const trimmed = props.code.trim()
    if (!trimmed) {
      clearTrustedSvg(svgHost.value)
      return
    }
    const seq = ++renderSeq
    rendering.value = true
    renderFailed.value = false
    try {
      const mermaid = await loadMermaid()
      const id = `ai-mermaid-${Date.now()}-${++diagramSeed}`
      const { svg } = await mermaid.render(id, trimmed)
      if (seq !== renderSeq) return
      await nextTick()
      if (seq !== renderSeq) return
      setTrustedMermaidSvg(svgHost.value, svg)
    } catch {
      if (seq !== renderSeq) return
      renderFailed.value = true
      clearTrustedSvg(svgHost.value)
    } finally {
      if (seq === renderSeq) rendering.value = false
    }
  }

  async function copySource() {
    const ok = await copyText(props.code)
    if (ok) {
      copied.value = true
      if (copiedTimer) clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => {
        copied.value = false
      }, 1800)
      ElMessage.success(t('aiChat.codeCopied'))
    } else {
      ElMessage.error(t('aiChat.codeCopyFailed'))
    }
  }

  onMounted(() => {
    if (expanded.value) void renderDiagram()
  })

  watch(
    () => [props.code, expanded.value, showSource.value] as const,
    ([, isExpanded, isSource]) => {
      if (isExpanded && !isSource) {
        void nextTick(() => renderDiagram())
      }
    },
  )

  onBeforeUnmount(() => {
    ++renderSeq
    if (copiedTimer) clearTimeout(copiedTimer)
    clearTrustedSvg(svgHost.value)
  })
</script>

<style scoped>
  .ai-mermaid {
    margin: 8px 0;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .ai-mermaid__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 10px;
    background: var(--surface-recessed);
  }

  .ai-mermaid__toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex: 1 1 auto;
    padding: 2px 0;
    border: 0;
    background: transparent;
    color: var(--color-text-primary);
    font-size: var(--font-size-xs);
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }

  .ai-mermaid__toggle:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
    border-radius: 4px;
  }

  .ai-mermaid__title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-mermaid__chevron {
    flex: none;
    color: var(--color-text-tertiary);
    transition: transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-mermaid__chevron.is-open {
    transform: rotate(180deg);
  }

  .ai-mermaid__actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: none;
  }

  .ai-mermaid__action-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 7px;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-mermaid__action-btn:hover {
    background: var(--color-bg-card);
    color: var(--color-text-primary);
  }

  .ai-mermaid__action-btn.is-copied {
    color: var(--color-success-text);
  }

  .ai-mermaid__action-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .ai-mermaid__body {
    border-top: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .ai-mermaid__canvas-wrap {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    padding: 12px;
  }

  .ai-mermaid__canvas :deep(svg) {
    display: block;
    max-width: 100%;
    height: auto;
    margin: 0 auto;
  }

  .ai-mermaid--mobile .ai-mermaid__canvas :deep(svg) {
    max-width: none;
    min-width: 320px;
  }

  .ai-mermaid__loading {
    padding: 10px 0;
    text-align: center;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .ai-mermaid__fallback-hint {
    margin: 0;
    padding: 6px 10px;
    border-bottom: 1px solid var(--color-border-light);
    background: var(--color-warning-light);
    color: var(--color-warning-text);
    font-size: var(--font-size-xs);
  }

  .ai-mermaid__source {
    margin: 0;
    padding: 10px 12px;
    max-height: 280px;
    overflow: auto;
    background: var(--surface-recessed);
    font-family: var(--font-family-mono);
    font-size: var(--font-size-xs);
    line-height: 1.5;
  }
</style>
