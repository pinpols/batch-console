<template>
  <div
    class="mini-dag"
    :class="{ 'mini-dag--interactive': interactive }"
    :style="workflowRunVisualCssVars"
  >
    <div v-if="interactive" class="mini-dag__tools button-row--gap">
      <el-tooltip
        :content="t('workflowMermaidViewer.tipZoomOut')"
        placement="top"
        :trigger-keys="[]"
      >
        <el-button
          size="small"
          :icon="ZoomOut"
          :aria-label="t('workflowMermaidViewer.tipZoomOut')"
          @click="changeZoom(-0.2)"
        />
      </el-tooltip>
      <el-tooltip
        :content="t('workflowMermaidViewer.tipZoomIn')"
        placement="top"
        :trigger-keys="[]"
      >
        <el-button
          size="small"
          :icon="ZoomIn"
          :aria-label="t('workflowMermaidViewer.tipZoomIn')"
          @click="changeZoom(0.2)"
        />
      </el-tooltip>
      <el-tooltip :content="t('workflowMermaidViewer.tipFit')" placement="top" :trigger-keys="[]">
        <el-button
          size="small"
          :icon="Maximize"
          :aria-label="t('workflowMermaidViewer.tipFit')"
          @click="fitGraph"
        />
      </el-tooltip>
      <el-tooltip :content="t('workflowMermaidViewer.tipReset')" placement="top" :trigger-keys="[]">
        <el-button
          size="small"
          :icon="RotateCcw"
          :aria-label="t('workflowMermaidViewer.tipReset')"
          @click="resetZoom"
        />
      </el-tooltip>
    </div>
    <DataState
      :loading="loading"
      :error="renderError || errorMessage"
      :has-data="Boolean(mermaidText)"
      :empty-text="emptyText"
    >
      <div
        ref="graphRef"
        class="mini-dag__graph console-mermaid-graph"
        :style="graphStyle"
        @click="selectGraphNode"
        @keydown="onGraphKeydown"
      />
    </DataState>
    <div v-if="mermaidText" class="mini-dag__footer">
      <slot name="footer" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { getActivePinia } from 'pinia'
  import { useI18n } from 'vue-i18n'
  import { Maximize, RotateCcw, ZoomIn, ZoomOut } from '@lucide/vue'
  import { useAppStore } from '@/stores/app'
  import DataState from '@/components/common/DataState.vue'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import { loadMermaid } from '@/utils/mermaid'
  import { sanitizeMermaidId } from '@/utils/mermaidId'
  import { clearTrustedSvg, setTrustedMermaidSvg } from '@/utils/trustedMermaidSvg'
  import {
    workflowRunMermaidClassDefs,
    workflowRunStatusClass,
    workflowRunVisualCssVars,
  } from '@/constants/workflowStatusTheme'
  import type { ConsoleWorkflowNodeRunResponse } from '@/types/console-api'

  /**
   * Mini DAG 预览组件:
   * - 给定 mermaid 文本 + 可选 nodeRuns 状态着色,渲染一个不可缩放/平移的小型 SVG 预览
   * - 用于 WorkflowDefinitionList 抽屉的 "DAG 预览" Tab 和 WorkflowRunDetail 顶部
   * - 不挂 svg-pan-zoom,纯静态预览,要交互去 WorkflowMermaidViewer
   */
  const props = withDefaults(
    defineProps<{
      mermaidText: string
      nodeRuns?: ConsoleWorkflowNodeRunResponse[]
      /** 自定义最大高度;默认 280px,RunDetail 顶部用 200 */
      interactive?: boolean
      autoFit?: boolean
      maxHeight?: number
      loading?: boolean
      errorMessage?: string
      emptyText?: string
      nodeOptions?: { code: string; label: string }[]
      selectedNode?: string | null
      /** 与 mermaidText 中连线顺序一致的 edgeType 列表，用于按类型给连线/标签着色 */
      edgeTypes?: string[]
    }>(),
    { autoFit: true },
  )
  const emit = defineEmits<{ selectNode: [code: string] }>()

  const { t } = useI18n()
  const appStore = getActivePinia() ? useAppStore() : null
  const zoom = ref(1)
  let manualZoom = false
  let intrinsicWidth = 0
  let resizeObserver: ResizeObserver | null = null
  const graphRef = ref<HTMLDivElement | null>(null)
  let renderedOptions: { code: string; label: string }[] = []
  let renderedId = ''

  function optionForNode(node: Element) {
    const dataId = node.getAttribute('data-id') ?? ''
    const id = node.getAttribute('id') ?? ''
    const prefix = `${renderedId}-flowchart-`
    const match =
      /^n(\d+)$/.exec(dataId) ??
      (renderedId && id.startsWith(prefix) ? /^n(\d+)-\d+$/.exec(id.slice(prefix.length)) : null)
    return match ? renderedOptions[Number(match[1])] : undefined
  }

  function updateSelectableNodes() {
    graphRef.value?.querySelectorAll<SVGElement>('.node').forEach((node) => {
      const option = optionForNode(node)
      if (!option) return
      node.setAttribute('tabindex', '0')
      node.setAttribute('role', 'button')
      node.setAttribute('aria-label', option.label)
      node.setAttribute('aria-pressed', String(option.code === props.selectedNode))
    })
  }

  function selectGraphNode(event: Event) {
    const target = event.target
    if (!(target instanceof Element)) return
    const node = target.closest('.node')
    if (!node || !graphRef.value?.contains(node)) return
    const option = optionForNode(node)
    if (option) emit('selectNode', option.code)
  }

  function onGraphKeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    const target = event.target
    if (!(target instanceof Element) || !target.closest('.node[role="button"]')) return
    event.preventDefault()
    selectGraphNode(event)
  }
  const graphStyle = computed(() => ({
    maxHeight: `${props.maxHeight ?? 280}px`,
  }))
  const renderError = ref<string>('')

  function applyStateOverlay(text: string, nodeRuns: ConsoleWorkflowNodeRunResponse[]): string {
    if (!text || nodeRuns.length === 0) return text
    const latest = new Map<string, ConsoleWorkflowNodeRunResponse>()
    for (const r of nodeRuns) {
      const code = r.nodeCode
      if (!code) continue
      const prior = latest.get(code)
      const candidateIsNewerRun = !prior || (r.id ?? 0) > (prior.id ?? 0)
      if (candidateIsNewerRun) latest.set(code, r)
    }
    const classLines: string[] = []
    for (const [code, r] of latest) {
      const klass = workflowRunStatusClass(r.nodeStatus)
      if (klass) classLines.push(`class ${sanitizeMermaidId(code)} ${klass}`)
    }
    return (
      text.trimEnd() +
      '\n' +
      workflowRunMermaidClassDefs() +
      '\n' +
      classLines.map((l) => '  ' + l).join('\n') +
      '\n'
    )
  }

  function applyEdgeTypes() {
    const types = props.edgeTypes ?? []
    if (!types.length || !graphRef.value) return
    const paths = graphRef.value.querySelectorAll<SVGPathElement>('path.flowchart-link')
    const labels = graphRef.value.querySelectorAll<SVGGElement>('.edgeLabel')
    const classSuffix: Record<string, string> = {
      SUCCESS: 'success',
      FAILURE: 'failure',
      CONDITION: 'condition',
      ALWAYS: 'always',
    }
    types.forEach((type, index) => {
      const suffix = classSuffix[(type || '').toUpperCase()] ?? 'always'
      paths[index]?.classList.add(`edge-type--${suffix}`)
      labels[index]?.classList.add(`edge-label--${suffix}`)
    })
  }

  function applyZoom() {
    if (!props.interactive || !intrinsicWidth) return
    const svg = graphRef.value?.querySelector('svg')
    if (svg) {
      svg.style.width = `${Math.ceil(intrinsicWidth * zoom.value)}px`
      svg.style.height = 'auto'
    }
  }
  function changeZoom(delta: number) {
    manualZoom = true
    zoom.value = Math.max(0.25, Math.min(3, zoom.value + delta))
    applyZoom()
  }
  function fitGraph() {
    if (!intrinsicWidth || !graphRef.value) return
    manualZoom = false
    const available = Math.max(120, graphRef.value.clientWidth - 24)
    zoom.value = Math.max(0.25, Math.min(1, available / intrinsicWidth))
    applyZoom()
  }
  function resetZoom() {
    manualZoom = true
    zoom.value = 1
    applyZoom()
  }

  let renderSequence = 0
  async function render() {
    const sequence = ++renderSequence
    renderedOptions = []
    renderedId = ''
    const options = props.nodeOptions?.map((option) => ({ ...option })) ?? []
    renderError.value = ''
    if (!props.mermaidText.trim()) {
      clearTrustedSvg(graphRef.value)
      return
    }
    try {
      const mermaid = await loadMermaid()
      const overlaid = applyStateOverlay(props.mermaidText, props.nodeRuns ?? [])
      const renderId = `mini-dag-${Date.now()}-${Math.floor(Math.random() * 1e4)}`
      const { svg } = await mermaid.render(renderId, overlaid)
      await nextTick()
      if (sequence === renderSequence) {
        setTrustedMermaidSvg(graphRef.value, svg)
        renderedOptions = options
        renderedId = renderId
        updateSelectableNodes()
        applyEdgeTypes()
        intrinsicWidth = graphRef.value?.querySelector('svg')?.viewBox.baseVal.width ?? 0
        if (props.autoFit) fitGraph()
        else applyZoom()
      }
    } catch (err: unknown) {
      if (sequence === renderSequence) renderError.value = userErrorMessage(err)
    }
  }

  onMounted(() => {
    void render()
    if (typeof ResizeObserver !== 'undefined' && graphRef.value) {
      resizeObserver = new ResizeObserver(() => {
        if (props.interactive && props.autoFit && !manualZoom && intrinsicWidth) {
          fitGraph()
        }
      })
      resizeObserver.observe(graphRef.value)
    }
  })
  watch(
    () => [
      props.mermaidText,
      props.nodeRuns,
      props.nodeOptions,
      props.edgeTypes,
      appStore?.theme,
      appStore?.themeAccent,
    ],
    () => void render(),
    { deep: true },
  )
  watch(() => props.selectedNode, updateSelectableNodes)
  onBeforeUnmount(() => {
    renderSequence++
    resizeObserver?.disconnect()
    resizeObserver = null
    clearTrustedSvg(graphRef.value)
  })
</script>

<style scoped>
  .mini-dag {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .mini-dag__graph {
    display: flex;
    justify-content: center;
    align-items: center;
    width: 100%;
    min-height: 156px;
    overflow: auto;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    padding: 16px 14px;
  }
  .mini-dag__graph :deep(svg) {
    max-width: 100%;
    height: auto;
  }
  .mini-dag__tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-xs);
  }
  .mini-dag--interactive .mini-dag__graph {
    justify-content: flex-start;
  }
  .mini-dag--interactive .mini-dag__graph :deep(svg) {
    max-width: none;
    flex-shrink: 0;
  }
  .mini-dag__graph :deep(.node[role='button']) {
    cursor: pointer;
  }
  .mini-dag__graph :deep(.node[role='button'][aria-pressed='true'] rect),
  .mini-dag__graph :deep(.node[role='button']:focus-visible rect) {
    stroke: var(--color-primary);
    stroke-width: 3px;
  }
  .mini-dag__footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
