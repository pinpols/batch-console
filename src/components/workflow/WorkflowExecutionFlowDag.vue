<script setup lang="ts">
  /**
   * 运行态 Workflow DAG 画布（基于 Vue Flow + dagre）：
   * - 与设计器 DagCanvas 共用节点形状/配色、平滑折线/虚实线型、左下角可折叠图例与右下角视口停靠坞
   * - 仅在拓扑结构或布局方向变化时自动 fitView，实时 SSE 状态更新不打断用户平移与缩放
   */
  import {
    computed,
    markRaw,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    watch,
    type DeepReadonly,
  } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ArrowLeftRight, ArrowUpDown, Info, Route, Scan, X, ZoomIn, ZoomOut } from '@lucide/vue'
  import {
    ConnectionMode,
    MarkerType,
    VueFlow,
    useVueFlow,
    type Edge,
    type Node,
  } from '@vue-flow/core'
  import { Background } from '@vue-flow/background'
  import '@vue-flow/core/dist/style.css'
  import '@vue-flow/core/dist/theme-default.css'
  import { workflowRunVisualCssVars } from '@/constants/workflowStatusTheme'
  import {
    buildExecutionFlowGraph,
    createExecutionLayoutCache,
    estimateExecutionFitZoom,
    executionCanvasHeight,
    pickExecutionFocusNode,
    type ExecutionFlowDirection,
    type ExecutionProgressEdge,
    type ExecutionProgressNode,
  } from './executionFlowLayout'
  import ExecutionFlowNode, { type ExecutionFlowNodeData } from './ExecutionFlowNode.vue'
  import ExecutionFlowEdge, { type ExecutionFlowEdgeData } from './ExecutionFlowEdge.vue'
  import {
    computeWorkflowCriticalPath,
    criticalEdgeKey,
    formatCriticalDuration,
  } from './criticalPath'

  let flowInstanceSeq = 0

  const props = withDefaults(
    defineProps<{
      nodes: readonly DeepReadonly<ExecutionProgressNode>[]
      edges: readonly Readonly<ExecutionProgressEdge>[]
      selectedNode?: string | null
      statusText?: (status: string) => string
      emptyText?: string
      /** execution：运行态叠加状态徽章；definition：静态定义只读视图（与设计器一致，不显示运行态徽章） */
      mode?: 'execution' | 'definition'
      minHeight?: number
      maxHeight?: number
      /** 是否展示横竖布局方向切换按钮（线性作业阶段图默认关闭，工作流 DAG 保持开启） */
      allowDirectionToggle?: boolean
      /** 是否展示关键路径高亮按钮（多分支工作流 DAG 开启，线性阶段链默认关闭） */
      allowCriticalPath?: boolean
      /** 紧凑嵌入模式：默认折叠图例并缩小底角工具条，避免遮挡画布节点 */
      compact?: boolean
    }>(),
    {
      statusText: () => '',
      mode: 'execution',
      allowDirectionToggle: true,
      allowCriticalPath: true,
      compact: false,
    },
  )

  const emit = defineEmits<{
    selectNode: [code: string | null]
  }>()

  const { t } = useI18n()
  const flowId = `workflow-exec-dag-${++flowInstanceSeq}`
  const canvasRef = ref<HTMLDivElement | null>(null)
  const layoutDirection = ref<ExecutionFlowDirection>('LR')
  const legendOpen = ref(!props.compact)
  const criticalPathEnabled = ref(false)
  let manualViewport = false
  let pendingFit = false
  let resizeObserver: ResizeObserver | null = null

  const nodeTypes = {
    'exec-node': markRaw(ExecutionFlowNode),
  }

  const edgeTypes = {
    'exec-edge': markRaw(ExecutionFlowEdge),
  }

  const {
    setNodes,
    setEdges,
    fitView,
    setCenter,
    zoomIn: vfZoomIn,
    zoomOut: vfZoomOut,
    zoomTo: vfZoomTo,
    viewport,
    onNodesInitialized,
  } = useVueFlow(flowId)

  const zoomPercent = computed(() => Math.round((viewport.value.zoom || 1) * 100))

  const layoutCache = createExecutionLayoutCache()
  const flowGraph = computed(() =>
    buildExecutionFlowGraph(props.nodes, props.edges, layoutDirection.value, {
      compact: props.compact,
      layoutCache,
    }),
  )

  const criticalPath = computed(() =>
    criticalPathEnabled.value ? computeWorkflowCriticalPath(props.nodes, props.edges) : null,
  )

  const criticalSummaryText = computed(() => {
    const cp = criticalPath.value
    if (!cp) return ''
    if (cp.hasTimingData) {
      return t('workflowProgress.criticalPathSummaryTimed', {
        count: cp.orderedNodes.length,
        duration: formatCriticalDuration(cp.totalDurationMs),
      })
    }
    return t('workflowProgress.criticalPathSummaryHops', {
      count: cp.orderedNodes.length,
    })
  })

  const canvasHeight = computed(() => {
    const raw = Math.max(
      props.minHeight ?? 0,
      executionCanvasHeight(flowGraph.value.nodes, props.compact),
    )
    return props.maxHeight ? Math.min(props.maxHeight, raw) : raw
  })

  const topologyKey = computed(() => {
    const nodeKey = props.nodes.map((n) => `${n.nodeCode}:${n.nodeType}`).join(',')
    const edgeKey = props.edges
      .map((e) => `${e.fromNodeCode}->${e.toNodeCode}:${e.edgeType ?? ''}`)
      .join(',')
    return `${layoutDirection.value}|${nodeKey}|${edgeKey}`
  })

  function isVirtualBoundaryNode(type: string): boolean {
    return type === 'START' || type === 'END'
  }

  function handleSelectNode(code: string) {
    const target = flowGraph.value.nodes.find((n) => n.code === code)
    if (target && isVirtualBoundaryNode(target.normalizedType)) return
    emit('selectNode', code)
  }

  function buildFlowNodes(): Node<ExecutionFlowNodeData>[] {
    const cp = criticalPath.value
    return flowGraph.value.nodes.map((model) => {
      const selectable = !isVirtualBoundaryNode(model.normalizedType)
      const isCrit = cp ? cp.nodeCodes.has(model.code) : false
      const criticalState = !cp ? 'normal' : isCrit ? 'critical' : 'dimmed'
      const nodeDuration = cp?.hasTimingData ? cp.nodeDurationsMs.get(model.code) : undefined
      return {
        id: model.code,
        type: 'exec-node',
        position: { x: model.x, y: model.y },
        draggable: false,
        selectable,
        selected: selectable && props.selectedNode === model.code,
        data: {
          model,
          statusLabel: props.mode === 'definition' ? '' : props.statusText(model.displayStatus),
          showStatus: props.mode !== 'definition',
          compact: props.compact,
          selectable,
          selected: selectable && props.selectedNode === model.code,
          criticalState,
          criticalDurationLabel:
            isCrit && nodeDuration !== undefined ? formatCriticalDuration(nodeDuration) : '',
          onSelect: handleSelectNode,
        },
      }
    })
  }

  function buildFlowEdges(): Edge<ExecutionFlowEdgeData>[] {
    const cp = criticalPath.value
    return flowGraph.value.edges.map((model) => {
      const isCrit = cp ? cp.edgeKeys.has(criticalEdgeKey(model.source, model.target)) : false
      const criticalState = !cp ? 'normal' : isCrit ? 'critical' : 'dimmed'
      return {
        id: model.id,
        type: 'exec-edge',
        source: model.source,
        target: model.target,
        sourceHandle: model.sourceHandle,
        targetHandle: model.targetHandle,
        animated: model.animated,
        selectable: false,
        data: { model, criticalState },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 15,
          height: 15,
          color: isCrit ? 'var(--color-warning)' : model.stroke,
        },
      }
    })
  }

  function syncFlow() {
    setNodes(buildFlowNodes())
    setEdges(buildFlowEdges())
  }

  const COMPACT_AUTO_MIN_ZOOM = 0.55
  const COMPACT_FOCUS_ZOOM = 0.58

  function applySmartViewport(animated: boolean, forceFullFit: boolean) {
    const nodes = flowGraph.value.nodes
    if (nodes.length === 0) return
    const pad = props.compact ? 0.12 : 0.2
    const duration = animated ? 160 : 0
    if (!forceFullFit && props.compact && canvasRef.value) {
      const { clientWidth, clientHeight } = canvasRef.value
      const fitZoom = estimateExecutionFitZoom(nodes, clientWidth, clientHeight, pad)
      if (fitZoom < COMPACT_AUTO_MIN_ZOOM) {
        const focus = pickExecutionFocusNode(nodes, props.selectedNode)
        if (focus) {
          void setCenter(focus.x + focus.width / 2, focus.y + focus.height / 2, {
            zoom: COMPACT_FOCUS_ZOOM,
            duration,
          })
          return
        }
      }
    }
    void fitView({ padding: pad, maxZoom: 1, duration })
  }

  function fitToViewport(animated = true, forceFullFit = false) {
    if (flowGraph.value.nodes.length === 0) return
    manualViewport = false
    pendingFit = true
    void nextTick(() => {
      window.requestAnimationFrame(() => {
        applySmartViewport(animated, forceFullFit)
      })
    })
  }

  onNodesInitialized(() => {
    if (!pendingFit) return
    pendingFit = false
    applySmartViewport(true, false)
  })

  function onPaneReady() {
    syncFlow()
    fitToViewport(false)
  }

  function zoomIn() {
    manualViewport = true
    void vfZoomIn({ duration: 150 })
  }

  function zoomOut() {
    manualViewport = true
    void vfZoomOut({ duration: 150 })
  }

  function resetZoom() {
    manualViewport = true
    void vfZoomTo(1, { duration: 150 })
  }

  function toggleDirection() {
    layoutDirection.value = layoutDirection.value === 'LR' ? 'TB' : 'LR'
  }

  function toggleCriticalPath() {
    criticalPathEnabled.value = !criticalPathEnabled.value
  }

  watch(
    () => [flowGraph.value, props.selectedNode, props.statusText, criticalPath.value],
    () => {
      syncFlow()
    },
    { immediate: true },
  )

  watch(topologyKey, () => {
    fitToViewport(true)
  })

  onMounted(() => {
    if (typeof ResizeObserver !== 'undefined' && canvasRef.value) {
      resizeObserver = new ResizeObserver(() => {
        if (!manualViewport && flowGraph.value.nodes.length > 0) {
          fitToViewport(false)
        }
      })
      resizeObserver.observe(canvasRef.value)
    }
  })

  onBeforeUnmount(() => {
    resizeObserver?.disconnect()
    resizeObserver = null
  })
</script>

<template>
  <div
    class="exec-dag"
    :class="{ 'exec-dag--compact': props.compact }"
    :style="workflowRunVisualCssVars"
  >
    <div
      v-if="props.nodes.length > 0"
      ref="canvasRef"
      class="exec-dag__canvas mini-dag__graph"
      :style="{
        height: `${canvasHeight}px`,
        minHeight: props.minHeight ? `${props.minHeight}px` : undefined,
      }"
    >
      <VueFlow
        :id="flowId"
        class="exec-dag__flow"
        :node-types="nodeTypes"
        :edge-types="edgeTypes"
        :connection-mode="ConnectionMode.Loose"
        :nodes-draggable="false"
        :nodes-connectable="false"
        :elements-selectable="true"
        :min-zoom="0.2"
        :max-zoom="2"
        :delete-key-code="null"
        :fit-view-on-init="false"
        @pane-ready="onPaneReady"
      >
        <Background pattern-color="var(--color-border-strong)" :gap="20" :size="1.2" />
      </VueFlow>

      <!-- 右上角：关键路径透视摘要胶囊 -->
      <div
        v-if="criticalPathEnabled && criticalSummaryText"
        class="exec-dag__crit-pill"
        role="status"
      >
        <Route :size="14" class="exec-dag__crit-icon" aria-hidden="true" />
        <span>{{ criticalSummaryText }}</span>
        <button
          type="button"
          class="exec-dag__crit-close"
          :aria-label="t('workflowProgress.criticalPathExit')"
          @click="criticalPathEnabled = false"
        >
          <X :size="12" aria-hidden="true" />
        </button>
      </div>

      <!-- 左下角：与设计器一致的可折叠连线 + 节点状态图例 -->
      <div
        class="exec-dag__legend-dock"
        role="group"
        :aria-label="t('workflowDesignerMvp.edgeLegendAria')"
      >
        <div class="exec-dag__legend-trigger">
          <el-tooltip
            :content="t('workflowDesignerMvp.edgeLegendAria')"
            placement="top"
            :trigger-keys="[]"
          >
            <el-button
              text
              circle
              size="small"
              :icon="Info"
              :type="legendOpen ? 'primary' : undefined"
              :aria-expanded="legendOpen"
              :aria-label="t('workflowDesignerMvp.edgeLegendAria')"
              @click="legendOpen = !legendOpen"
            />
          </el-tooltip>
        </div>
        <div v-if="legendOpen" class="exec-dag__legend">
          <span class="exec-dag__legend-item">
            <i class="exec-dag__legend-line exec-dag__legend-line--success" />
            {{ t('enum.edgeType.SUCCESS') }}
          </span>
          <span class="exec-dag__legend-item">
            <i class="exec-dag__legend-line exec-dag__legend-line--failure" />
            {{ t('enum.edgeType.FAILURE') }}
          </span>
          <span class="exec-dag__legend-item">
            <i class="exec-dag__legend-line exec-dag__legend-line--condition" />
            {{ t('enum.edgeType.CONDITION') }}
          </span>
          <span class="exec-dag__legend-item">
            <i class="exec-dag__legend-line exec-dag__legend-line--always" />
            {{ t('enum.edgeType.ALWAYS') }}
          </span>
          <template v-if="props.mode !== 'definition'">
            <span class="exec-dag__legend-sep" aria-hidden="true" />
            <span class="exec-dag__legend-item">
              <i class="exec-dag__legend-dot is-success" />
              {{ t('workflowMermaidViewer.statusSuccess') }}
            </span>
            <span class="exec-dag__legend-item">
              <i class="exec-dag__legend-dot is-running" />
              {{ t('workflowMermaidViewer.statusRunning') }}
            </span>
            <span class="exec-dag__legend-item">
              <i class="exec-dag__legend-dot is-failed" />
              {{ t('workflowMermaidViewer.statusFailed') }}
            </span>
            <span class="exec-dag__legend-item">
              <i class="exec-dag__legend-dot is-waiting" />
              {{ t('workflowMermaidViewer.statusWaiting') }}
            </span>
            <span class="exec-dag__legend-item">
              <i class="exec-dag__legend-dot is-cancelled" />
              {{ t('workflowMermaidViewer.statusCancelled') }}
            </span>
          </template>
        </div>
      </div>

      <!-- 右下角：与设计器一致的悬浮缩放 / 布局方向 / 适配画布停靠条 -->
      <div
        class="exec-dag__dock"
        role="group"
        :aria-label="t('workflowDesignerSpike.canvasAriaLabel')"
      >
        <div class="exec-dag__zoom">
          <el-tooltip
            v-if="props.allowCriticalPath"
            :content="t('workflowProgress.criticalPathToggle')"
            placement="top"
            :trigger-keys="[]"
          >
            <el-button
              text
              circle
              size="small"
              :icon="Route"
              :type="criticalPathEnabled ? 'warning' : undefined"
              :aria-pressed="criticalPathEnabled"
              :aria-label="t('workflowProgress.criticalPathToggle')"
              @click="toggleCriticalPath"
            />
          </el-tooltip>
          <template v-if="props.allowDirectionToggle">
            <span v-if="props.allowCriticalPath" class="exec-dag__zoom-sep" aria-hidden="true" />
            <el-tooltip
              :content="t('workflowDesignerPolish.actionLayoutDirection', { dir: layoutDirection })"
              placement="top"
              :trigger-keys="[]"
            >
              <el-button
                text
                circle
                size="small"
                :icon="layoutDirection === 'LR' ? ArrowLeftRight : ArrowUpDown"
                :aria-label="
                  t('workflowDesignerPolish.actionLayoutDirection', { dir: layoutDirection })
                "
                @click="toggleDirection"
              />
            </el-tooltip>
          </template>
          <span
            v-if="props.allowCriticalPath || props.allowDirectionToggle"
            class="exec-dag__zoom-sep"
            aria-hidden="true"
          />
          <el-tooltip
            :content="t('workflowDesignerMvp.layout.zoomOut')"
            placement="top"
            :trigger-keys="[]"
          >
            <el-button
              text
              circle
              size="small"
              :icon="ZoomOut"
              :aria-label="t('workflowMermaidViewer.tipZoomOut')"
              @click="zoomOut"
            />
          </el-tooltip>
          <button
            type="button"
            class="exec-dag__zoom-pct"
            :title="t('workflowMermaidViewer.tipReset')"
            :aria-label="t('workflowMermaidViewer.tipReset')"
            @click="resetZoom"
          >
            {{ zoomPercent }}%
          </button>
          <el-tooltip
            :content="t('workflowDesignerMvp.layout.zoomIn')"
            placement="top"
            :trigger-keys="[]"
          >
            <el-button
              text
              circle
              size="small"
              :icon="ZoomIn"
              :aria-label="t('workflowMermaidViewer.tipZoomIn')"
              @click="zoomIn"
            />
          </el-tooltip>
          <span class="exec-dag__zoom-sep" aria-hidden="true" />
          <el-tooltip
            :content="t('workflowDesignerMvp.layout.fitCanvas')"
            placement="top"
            :trigger-keys="[]"
          >
            <el-button
              text
              circle
              size="small"
              :icon="Scan"
              :aria-label="t('workflowMermaidViewer.tipFit')"
              @click="fitToViewport(true, true)"
            />
          </el-tooltip>
        </div>
      </div>
    </div>

    <div v-else class="exec-dag__empty">
      {{ emptyText || t('workflowProgress.empty') }}
    </div>
  </div>
</template>

<style scoped>
  .exec-dag {
    width: 100%;
    margin-block: var(--space-sm);
  }

  .exec-dag__canvas {
    position: relative;
    width: 100%;
    min-height: 240px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-content);
    overflow: hidden;
    background: var(--color-bg-canvas);
  }

  .exec-dag__flow {
    width: 100%;
    height: 100%;
    background: var(--color-bg-canvas);
  }

  .exec-dag__empty {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 120px;
    padding: 16px;
    border: 1px dashed var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
  }

  /* 右上角关键路径透视摘要胶囊 */
  .exec-dag__crit-pill {
    position: absolute;
    top: 12px;
    right: 12px;
    z-index: 5;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px 5px 10px;
    border: 1px solid color-mix(in srgb, var(--color-warning) 36%, var(--color-border-light));
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-bg-card) 94%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: var(--shadow-sm);
    color: var(--color-text-primary);
    font-size: var(--font-size-xs);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  .exec-dag__crit-icon {
    color: var(--color-warning-text);
    flex-shrink: 0;
  }

  .exec-dag__crit-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: none;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
  }

  .exec-dag__crit-close:hover {
    background: var(--color-bg-hover);
    color: var(--color-text-primary);
  }

  .exec-dag__crit-close:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  /* 左下角图例停靠坞（复用设计器 DagCanvas.css 视觉规范） */
  .exec-dag__legend-dock {
    position: absolute;
    left: 12px;
    bottom: 12px;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: calc(100% - 210px);
  }

  .exec-dag__legend-trigger {
    display: inline-flex;
    align-items: center;
    padding: 3px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-bg-card) 94%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: var(--shadow-pop);
    flex-shrink: 0;
  }

  .exec-dag__legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    padding: 6px 12px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-bg-card) 94%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: var(--shadow-sm);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    line-height: 1;
  }

  .exec-dag__legend-item {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }

  .exec-dag__legend-line {
    display: inline-block;
    width: 16px;
    border-top: 2px solid;
  }

  .exec-dag__legend-line--success {
    border-color: var(--color-success);
  }

  .exec-dag__legend-line--failure {
    border-color: var(--color-danger);
    border-top-style: dashed;
  }

  .exec-dag__legend-line--condition {
    border-color: var(--color-warning);
    border-top-style: dotted;
  }

  .exec-dag__legend-line--always {
    border-color: var(--color-primary);
  }

  .exec-dag__legend-sep {
    width: 1px;
    height: 12px;
    background: var(--color-border-light);
    flex-shrink: 0;
  }

  .exec-dag__legend-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .exec-dag__legend-dot.is-success {
    background: var(--color-success);
  }

  .exec-dag__legend-dot.is-running {
    background: var(--color-primary);
  }

  .exec-dag__legend-dot.is-failed {
    background: var(--color-danger);
  }

  .exec-dag__legend-dot.is-waiting {
    background: var(--color-warning);
  }

  .exec-dag__legend-dot.is-cancelled {
    background: var(--color-text-tertiary);
  }

  /* 右下角缩放停靠坞（复用设计器 DagCanvas.css 视觉规范） */
  .exec-dag__dock {
    position: absolute;
    right: 12px;
    bottom: 12px;
    z-index: 5;
  }

  .exec-dag__zoom {
    display: flex;
    align-items: center;
    padding: 3px 6px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-bg-card) 94%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: var(--shadow-pop);
  }

  .exec-dag--compact .exec-dag__legend-dock {
    left: 8px;
    bottom: 8px;
    gap: 6px;
  }

  .exec-dag--compact .exec-dag__dock {
    right: 8px;
    bottom: 8px;
  }

  .exec-dag--compact .exec-dag__legend-trigger {
    box-sizing: border-box;
    width: 26px;
    height: 26px;
    padding: 0;
    justify-content: center;
  }

  .exec-dag--compact .exec-dag__legend {
    box-sizing: border-box;
    min-height: 26px;
    padding: 0 10px;
    gap: 4px 8px;
    font-size: 11px;
  }

  .exec-dag--compact .exec-dag__zoom {
    box-sizing: border-box;
    height: 26px;
    padding: 0 4px;
  }

  /* button-height-ok: 紧凑 DAG 画布缩放微控件 */
  .exec-dag--compact .exec-dag__legend-trigger :deep(.el-button),
  .exec-dag--compact .exec-dag__zoom :deep(.el-button) {
    width: 22px;
    height: 22px;
    min-width: 0;
    min-height: 0;
    padding: 0;
  }

  .exec-dag--compact .exec-dag__zoom-pct {
    height: 22px;
    line-height: 22px;
    font-size: 11px;
    min-width: 34px;
    padding: 0 3px;
  }

  .exec-dag__zoom :deep(.el-button) {
    margin: 0;
  }

  .exec-dag__zoom-pct {
    min-width: 44px;
    padding: 2px 4px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    text-align: center;
    transition:
      background-color 0.12s ease,
      color 0.12s ease;
  }

  .exec-dag__zoom-pct:hover {
    background: var(--color-bg-hover);
    color: var(--color-text-primary);
  }

  .exec-dag__zoom-sep {
    width: 1px;
    height: 14px;
    margin: 0 3px;
    background: var(--color-border-light);
  }

  @media (max-width: 900px) {
    .exec-dag__legend {
      border-radius: 12px;
    }
  }
</style>
