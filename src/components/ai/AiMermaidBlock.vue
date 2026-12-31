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
          v-if="!renderFailed && !showSource && effectiveDirection"
          type="button"
          class="ai-mermaid__action-btn"
          @click="toggleDirection"
        >
          <ArrowLeftRight v-if="effectiveDirection === 'TD'" :size="12" aria-hidden="true" />
          <ArrowUpDown v-else :size="12" aria-hidden="true" />
          <span>
            {{
              effectiveDirection === 'TD'
                ? t('aiDiag.diagramHorizontal')
                : t('aiDiag.diagramVertical')
            }}
          </span>
        </button>
        <button
          v-if="!renderFailed && !showSource"
          type="button"
          class="ai-mermaid__action-btn"
          @click="exportSvg"
        >
          <Download :size="12" aria-hidden="true" />
          <span>{{ t('aiDiag.diagramExportSvg') }}</span>
        </button>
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
      ><code>{{ normalizedCode }}</code></pre>
      <div v-else class="ai-mermaid__canvas-wrap">
        <div v-if="rendering" class="ai-mermaid__loading" role="status">
          {{ t('common.loading') }}
        </div>
        <div
          ref="svgHost"
          class="ai-mermaid__canvas"
          :class="{ 'is-horizontal': effectiveDirection === 'LR' }"
        />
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
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import {
    ArrowLeftRight,
    ArrowUpDown,
    Check,
    ChevronDown,
    Code2,
    Copy,
    Download,
    GitBranch,
  } from '@lucide/vue'
  import { loadMermaid } from '@/utils/mermaid'
  import { useAppStore } from '@/stores/app'
  import { normalizeMermaidSource, quoteMermaidNodeLabels } from '@/utils/aiMarkdown'
  import {
    detectMermaidDirection,
    downloadTextFile,
    setMermaidDirection,
    type MermaidDirection,
  } from '@/utils/aiExport'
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
  const app = useAppStore()
  const mermaidTheme = computed<'neutral' | 'dark'>(() =>
    app.theme === 'dark' ? 'dark' : 'neutral',
  )
  const directionOverride = ref<MermaidDirection | null>(null)
  const baseNormalizedCode = computed(() => normalizeMermaidSource(props.code))
  const detectedDirection = computed<MermaidDirection | null>(() =>
    detectMermaidDirection(baseNormalizedCode.value),
  )
  // 流程图默认强制横向（LR），用户仍可按需手动切换为纵向（TD）
  const effectiveDirection = computed<MermaidDirection | null>(() => {
    if (!detectedDirection.value) return null
    return directionOverride.value ?? 'LR'
  })
  const normalizedCode = computed(() => {
    const base = baseNormalizedCode.value
    return effectiveDirection.value ? setMermaidDirection(base, effectiveDirection.value) : base
  })
  const expanded = ref(props.defaultExpanded)
  const showSource = ref(false)
  const rendering = ref(false)
  const renderFailed = ref(false)
  const copied = ref(false)
  const svgHost = ref<HTMLElement | null>(null)
  let copiedTimer: ReturnType<typeof setTimeout> | null = null
  let renderSeq = 0

  async function tryRenderMermaid(
    mermaid: Awaited<ReturnType<typeof loadMermaid>>,
    source: string,
  ): Promise<string> {
    const id = `ai-mermaid-${Date.now()}-${++diagramSeed}`
    const { svg } = await mermaid.render(id, source)
    return svg
  }

  /**
   * Mermaid 默认 `{...}` 菱形按外接矩形 45° 放大，中文标签稍长就会膨胀成巨型呆板菱形；
   * 渲染前自动升级为扁平六边形 `{{...}}`（保留“条件判断”语义，尺寸紧凑且比例协调），不改原始源码。
   */
  function softenFlowchartDiamonds(source: string): string {
    if (!/^\s*(?:flowchart|graph)\b/i.test(source)) return source
    return source
      .split('\n')
      .map((line) => {
        if (/^\s*(?:%%|classDef\b|style\b|linkStyle\b|subgraph\b)/i.test(line)) return line
        return line.replace(
          /(\b[A-Za-z_][\w-]*)\{(?!\{)([^{}\n]+?)\}(?!\})/g,
          (_m, id: string, label: string) => `${id}{{${label}}}`,
        )
      })
      .join('\n')
  }

  /** 为 SVG 连线单字/短文本标签（如「是」「否」「有」「无」）补足胶囊留白与圆角。 */
  function polishRenderedSvg(host: HTMLElement | null) {
    if (!host) return
    const edgeLabels = host.querySelectorAll('.edgeLabel')
    for (const label of edgeLabels) {
      const rect = label.querySelector('rect, .labelBkg')
      if (!rect || rect.tagName.toLowerCase() !== 'rect') continue
      const w = Number.parseFloat(rect.getAttribute('width') ?? '')
      const h = Number.parseFloat(rect.getAttribute('height') ?? '')
      const x = Number.parseFloat(rect.getAttribute('x') ?? '0')
      const y = Number.parseFloat(rect.getAttribute('y') ?? '0')
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) continue
      const padX = Math.max(6, Math.ceil((28 - w) / 2))
      const padY = 2.5
      rect.setAttribute('x', String(x - padX))
      rect.setAttribute('y', String(y - padY))
      rect.setAttribute('width', String(w + padX * 2))
      rect.setAttribute('height', String(h + padY * 2))
      rect.setAttribute('rx', String((h + padY * 2) / 2))
      rect.setAttribute('ry', String((h + padY * 2) / 2))
    }
  }

  async function renderDiagram() {
    if (!expanded.value || showSource.value) return
    const trimmed = normalizedCode.value
    if (!trimmed) {
      clearTrustedSvg(svgHost.value)
      return
    }
    const renderSource = softenFlowchartDiamonds(trimmed)
    const seq = ++renderSeq
    rendering.value = true
    renderFailed.value = false
    try {
      const mermaid = await loadMermaid(mermaidTheme.value)
      let svg: string
      try {
        svg = await tryRenderMermaid(mermaid, renderSource)
      } catch (initialError) {
        // 模型常在未加引号的节点文案中混入 `/ : ( ) ?`，首次解析失败时自动补双引号重试一次
        const quoted = quoteMermaidNodeLabels(renderSource)
        if (quoted === renderSource) throw initialError
        svg = await tryRenderMermaid(mermaid, quoted)
      }
      if (seq !== renderSeq) return
      await nextTick()
      if (seq !== renderSeq) return
      setTrustedMermaidSvg(svgHost.value, svg)
      polishRenderedSvg(svgHost.value)
    } catch {
      if (seq !== renderSeq) return
      renderFailed.value = true
      clearTrustedSvg(svgHost.value)
    } finally {
      if (seq === renderSeq) rendering.value = false
    }
  }

  function toggleDirection() {
    if (!effectiveDirection.value) return
    directionOverride.value = effectiveDirection.value === 'TD' ? 'LR' : 'TD'
  }

  function exportSvg() {
    const svgEl = svgHost.value?.querySelector('svg')
    if (!svgEl) return
    const serializer = new XMLSerializer()
    const svgText = serializer.serializeToString(svgEl)
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)
    downloadTextFile(`ai-diagram-${stamp}.svg`, svgText, 'image/svg+xml;charset=utf-8')
  }

  async function copySource() {
    const ok = await copyText(normalizedCode.value || props.code)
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
    () => props.code,
    () => {
      directionOverride.value = null
    },
  )

  watch(
    () =>
      [
        normalizedCode.value,
        expanded.value,
        showSource.value,
        mermaidTheme.value,
        app.themeAccent,
      ] as const,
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
    min-width: 0;
    max-width: 100%;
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
    overscroll-behavior-x: contain;
    -webkit-overflow-scrolling: touch;
    padding: 20px 18px;
    background-color: color-mix(in srgb, var(--surface-recessed) 48%, var(--color-bg-card));
    background-image: radial-gradient(
      circle,
      color-mix(in srgb, var(--color-border-strong) 42%, transparent) 1px,
      transparent 1px
    );
    background-size: 16px 16px;
  }

  .ai-mermaid__canvas :deep(svg) {
    display: block;
    max-width: 100%;
    max-height: 480px;
    width: auto;
    height: auto;
    margin: 0 auto;
    font-family: var(--font-sans);
  }

  /* 横向多节点流程图保持可读字号并支持横向滚动，避免被强行压成极小文字 */
  .ai-mermaid__canvas.is-horizontal :deep(svg) {
    max-width: none;
    max-height: 440px;
  }

  /* 安全净化会移除 Mermaid 内嵌 <style>，此处使用项目可信 Design Token 渲染矢量图形（适配亮/暗色模式） */
  .ai-mermaid__canvas :deep(.node rect),
  .ai-mermaid__canvas :deep(.node circle),
  .ai-mermaid__canvas :deep(.node ellipse),
  .ai-mermaid__canvas :deep(.node path),
  .ai-mermaid__canvas :deep(.actor),
  .ai-mermaid__canvas :deep(.labelBox) {
    fill: var(--color-bg-card);
    stroke: color-mix(in srgb, var(--color-primary) 32%, var(--color-border));
    stroke-width: 1.35px;
    filter: drop-shadow(0 2px 6px rgb(15 23 42 / 6%));
  }

  .ai-mermaid__canvas :deep(.node rect) {
    rx: 10px;
    ry: 10px;
  }

  /* 决策/判断节点（六边形/菱形）采用柔和琥珀语义区分，一眼识别分支起点 */
  .ai-mermaid__canvas :deep(.node polygon) {
    fill: color-mix(in srgb, var(--color-warning) 12%, var(--color-bg-card));
    stroke: color-mix(in srgb, var(--color-warning) 56%, var(--color-border));
    stroke-width: 1.5px;
    stroke-linejoin: round;
    filter: drop-shadow(0 2px 6px rgb(15 23 42 / 5%));
  }

  /* 对齐系统架构图同款角色色板（净化移除 Mermaid 内嵌 <style> 后依然保留角色配色） */
  .ai-mermaid__canvas :deep(.node.entry rect),
  .ai-mermaid__canvas :deep(.node.entry polygon) {
    fill: color-mix(in srgb, var(--color-primary) 12%, var(--color-bg-card));
    stroke: var(--color-primary);
    stroke-width: 1.5px;
  }

  .ai-mermaid__canvas :deep(.node.control rect),
  .ai-mermaid__canvas :deep(.node.control polygon) {
    fill: color-mix(in srgb, var(--color-info) 12%, var(--color-bg-card));
    stroke: var(--color-info);
    stroke-width: 1.5px;
  }

  .ai-mermaid__canvas :deep(.node.mq rect),
  .ai-mermaid__canvas :deep(.node.mq polygon) {
    fill: color-mix(in srgb, var(--color-warning) 12%, var(--color-bg-card));
    stroke: var(--color-warning);
    stroke-width: 1.5px;
  }

  .ai-mermaid__canvas :deep(.node.worker rect),
  .ai-mermaid__canvas :deep(.node.worker polygon) {
    fill: color-mix(in srgb, var(--color-success) 12%, var(--color-bg-card));
    stroke: var(--color-success);
    stroke-width: 1.5px;
  }

  .ai-mermaid__canvas :deep(.node.store rect),
  .ai-mermaid__canvas :deep(.node.store polygon),
  .ai-mermaid__canvas :deep(.node.store path) {
    fill: color-mix(
      in srgb,
      var(--color-accent-purple, var(--color-primary)) 12%,
      var(--color-bg-card)
    );
    stroke: var(--color-accent-purple, var(--color-primary));
    stroke-width: 1.5px;
  }

  .ai-mermaid__canvas :deep(.node.ext rect),
  .ai-mermaid__canvas :deep(.node.lib rect) {
    fill: color-mix(in srgb, var(--color-text-tertiary) 10%, var(--color-bg-card));
    stroke: var(--color-text-tertiary);
    stroke-width: 1.2px;
  }

  .ai-mermaid__canvas :deep(.node.ext rect) {
    stroke-dasharray: 4 3;
  }

  .ai-mermaid__canvas :deep(.cluster rect) {
    fill: color-mix(in srgb, var(--surface-recessed) 72%, var(--color-bg-card));
    stroke: var(--color-border);
    stroke-width: 1.2px;
    stroke-dasharray: 4 3;
    rx: 10px;
    ry: 10px;
  }

  .ai-mermaid__canvas :deep(.note) {
    fill: var(--color-warning-light);
    stroke: var(--color-warning);
    stroke-width: 1.2px;
  }

  .ai-mermaid__canvas :deep(.node text),
  .ai-mermaid__canvas :deep(.cluster-label text),
  .ai-mermaid__canvas :deep(.actor text),
  .ai-mermaid__canvas :deep(.messageText),
  .ai-mermaid__canvas :deep(.noteText) {
    fill: var(--color-text-primary);
    font-family: var(--font-sans);
    font-size: 13px;
    font-weight: 500;
    text-anchor: middle;
  }

  .ai-mermaid__canvas :deep(.node tspan),
  .ai-mermaid__canvas :deep(.edgeLabel tspan) {
    fill: inherit;
  }

  .ai-mermaid__canvas :deep(path.flowchart-link),
  .ai-mermaid__canvas :deep(.edgePath path),
  .ai-mermaid__canvas :deep(.edgePaths path),
  .ai-mermaid__canvas :deep(.transition),
  .ai-mermaid__canvas :deep(.messageLine0),
  .ai-mermaid__canvas :deep(.messageLine1),
  .ai-mermaid__canvas :deep(.actor-line) {
    fill: none;
    stroke: color-mix(in srgb, var(--color-text-tertiary) 72%, var(--color-border));
    stroke-width: 1.45px;
  }

  .ai-mermaid__canvas :deep(path.flowchart-link.edge-pattern-dotted),
  .ai-mermaid__canvas :deep(.messageLine1) {
    stroke-dasharray: 4 3;
  }

  .ai-mermaid__canvas :deep(marker path),
  .ai-mermaid__canvas :deep(marker polygon),
  .ai-mermaid__canvas :deep(marker circle) {
    fill: color-mix(in srgb, var(--color-text-tertiary) 82%, var(--color-border));
    stroke: color-mix(in srgb, var(--color-text-tertiary) 82%, var(--color-border));
    stroke-width: 1px;
  }

  .ai-mermaid__canvas :deep(.edgeLabel rect),
  .ai-mermaid__canvas :deep(.edgeLabel polygon),
  .ai-mermaid__canvas :deep(.labelBkg) {
    fill: var(--color-bg-card);
    stroke: var(--color-border);
    stroke-width: 1px;
    filter: drop-shadow(0 1px 2px rgb(15 23 42 / 5%));
  }

  .ai-mermaid__canvas :deep(.edgeLabel text) {
    fill: var(--color-text-primary);
    font-family: var(--font-sans);
    font-size: 11.5px;
    font-weight: 600;
    text-anchor: middle;
  }

  .ai-mermaid--mobile .ai-mermaid__canvas :deep(svg) {
    max-width: none;
    max-height: none;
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
