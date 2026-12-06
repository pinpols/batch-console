<script setup lang="ts">
  /**
   * 基于 Vue Flow (@vue-flow/core) 的现代工作流 DAG 画布：
   * - 原生 Vue 3 节点与自定义平滑贝塞尔连线（零 Teleport 幽灵 DOM、零 Snapline 残影）
   * - 四向连接桩（上/右/下/左）+ 拖拽实时拓扑校验（禁成环/重边/连入 START/从 END 连出）
   * - 支持左侧节点库直接拖放、节点右侧 + 快捷追加、拖线到空白处建节点、连线中点 + 插入 / 删除
   * - 内置官方矢量缩略图（MiniMap）、点阵背景（Background）与一键 dagre 线性树整理
   */
  import { computed, markRaw, nextTick, provide, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import {
    Ban,
    Cpu,
    GitFork,
    Info,
    Map as MapIcon,
    Maximize2,
    Square,
    ZoomIn,
    ZoomOut,
  } from '@lucide/vue'
  import {
    ConnectionLineType,
    ConnectionMode,
    getSmoothStepPath,
    MarkerType,
    VueFlow,
    useVueFlow,
    type Connection,
    type Edge,
    type EdgeMouseEvent,
    type Node,
    type NodeDragEvent,
    type NodeMouseEvent,
    type OnConnectStartParams,
  } from '@vue-flow/core'
  import { Background } from '@vue-flow/background'
  import '@vue-flow/core/dist/style.css'
  import '@vue-flow/core/dist/theme-default.css'
  import type { DesignerEdge, DesignerNode, DesignerNodeType } from '../types'
  import { useDesignerStore } from '../store/useDesignerStore'
  import { automaticNodeCenter, createUniqueNodeCode } from './automaticConnection'
  import { edgeCanvasAttrs } from './edgePresentation'
  import {
    computeDagreTreeLayout,
    FLOW_QUICK_ACTIONS_KEY,
    isTransitivelyRedundantEdge,
    smartEdgeHandles,
    type FlowHandleSide,
  } from './flowLayout'
  import { designerNodeSize, findVacantNodePosition } from './nodePlacement'
  import StartNode from './nodes/StartNode.vue'
  import EndNode from './nodes/EndNode.vue'
  import JobNode from './nodes/JobNode.vue'
  import GatewayNode from './nodes/GatewayNode.vue'
  import DesignerEdgeComponent from './DesignerEdge.vue'
  import FlowMinimap from './FlowMinimap.vue'

  const props = withDefaults(
    defineProps<{ layoutDirection?: 'LR' | 'TB'; focusMode?: boolean }>(),
    {
      layoutDirection: 'LR',
    },
  )

  const { t } = useI18n()
  const store = useDesignerStore()
  const canvasRootRef = ref<HTMLDivElement | null>(null)
  const normalLegendOpen = ref(true)
  const normalMinimapOpen = ref(true)
  const focusedLegendOpen = ref(false)
  const focusedMinimapOpen = ref(false)
  watch(
    () => props.focusMode,
    () => {
      focusedLegendOpen.value = false
      focusedMinimapOpen.value = false
    },
  )
  const legendOpen = computed(() =>
    props.focusMode ? focusedLegendOpen.value : normalLegendOpen.value,
  )
  const minimapOpen = computed(() =>
    props.focusMode ? focusedMinimapOpen.value : normalMinimapOpen.value,
  )
  const isDragOver = ref(false)
  /** 当前正在拖线的源节点 ID，用于拖线过程中高亮所有合法目标节点的连接桩 */
  const connectingFromNodeId = ref<string | null>(null)

  const nodeTypes = {
    'designer-start': markRaw(StartNode),
    'designer-end': markRaw(EndNode),
    'designer-job': markRaw(JobNode),
    'designer-gateway': markRaw(GatewayNode),
  }

  const edgeTypes = {
    'designer-edge': markRaw(DesignerEdgeComponent),
  }

  const {
    setNodes,
    setEdges,
    fitView,
    zoomIn: vfZoomIn,
    zoomOut: vfZoomOut,
    zoomTo: vfZoomTo,
    viewport,
    setCenter,
    screenToFlowCoordinate,
    onNodesInitialized,
  } = useVueFlow('batch-workflow-designer')

  const zoomPercent = computed(() => Math.round((viewport.value.zoom || 1) * 100))

  function resetZoom() {
    void vfZoomTo(1, { duration: 150 })
  }

  /** 记录用户手动拖线时指定的上下左右端点；拖移节点或自动布局后自动回退为智能就近端点 */
  const manualHandleOverrides = new Map<
    string,
    { sourceHandle: FlowHandleSide; targetHandle: FlowHandleSide }
  >()

  function nodeTypeToFlowType(type: DesignerNodeType): string {
    switch (type) {
      case 'START':
        return 'designer-start'
      case 'END':
        return 'designer-end'
      case 'GATEWAY':
        return 'designer-gateway'
      default:
        return 'designer-job'
    }
  }

  function canDragConnect(sourceId: string, targetId: string): boolean {
    if (!store.validateDependency(sourceId, targetId).ok) return false
    const src = store.nodes.find((n) => n.id === sourceId)
    const tgt = store.nodes.find((n) => n.id === targetId)
    // 手动拖线禁止 START 直接连 END（空跑无业务意义）
    if (src?.nodeType === 'START' && tgt?.nodeType === 'END') return false
    // 实时阻止传递冗余依赖，从源头避免画布出现多余跨层边
    if (isTransitivelyRedundantEdge(store.edges, sourceId, targetId)) return false
    return true
  }

  function buildFlowNodes(): Node<DesignerNode>[] {
    const srcId = connectingFromNodeId.value
    return store.nodes.map((n) => {
      const isConnectTarget = srcId !== null && srcId !== n.id && canDragConnect(srcId, n.id)
      return {
        id: n.id,
        type: nodeTypeToFlowType(n.nodeType),
        position: { x: n.x, y: n.y },
        data: n,
        class: isConnectTarget ? 'wf-node--connect-target' : undefined,
        selected: store.selectedIds.has(n.id),
        draggable: store.editable,
      }
    })
  }

  function buildFlowEdges(): Edge<DesignerEdge>[] {
    const nodeById = new Map(store.nodes.map((n) => [n.id, n]))
    return store.edges.map((e) => {
      const override = manualHandleOverrides.get(`${e.source}->${e.target}`)
      const src = nodeById.get(e.source)
      const tgt = nodeById.get(e.target)
      const handles =
        override ??
        (src && tgt
          ? smartEdgeHandles(src, tgt, props.layoutDirection)
          : props.layoutDirection === 'TB'
            ? { sourceHandle: 'bottom' as FlowHandleSide, targetHandle: 'top' as FlowHandleSide }
            : { sourceHandle: 'right' as FlowHandleSide, targetHandle: 'left' as FlowHandleSide })
      const line = edgeCanvasAttrs(
        e,
        store.errorEdgeIds.has(e.id),
        store.selectedIds.has(e.id),
      ).line
      return {
        id: e.id,
        type: 'designer-edge',
        source: e.source,
        target: e.target,
        sourceHandle: handles.sourceHandle,
        targetHandle: handles.targetHandle,
        selected: store.selectedIds.has(e.id),
        data: { ...e, attrs: { ...(e.attrs ?? {}), __layoutDirection: props.layoutDirection } },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 15,
          height: 15,
          color: line.stroke,
        },
      }
    })
  }

  /** 先写入节点再写入边，确保 Vue Flow 创建边时 source/target 节点已注册，不会丢边。 */
  function syncToVueFlow() {
    setNodes(buildFlowNodes())
    setEdges(buildFlowEdges())
  }

  watch(
    () => [
      store.nodes,
      store.edges,
      store.selectedIds,
      store.errorNodeIds,
      store.errorEdgeIds,
      store.editable,
      props.layoutDirection,
      connectingFromNodeId.value,
    ],
    () => {
      syncToVueFlow()
    },
    { deep: true, immediate: true },
  )

  function onPaneReady() {
    syncToVueFlow()
    fitToViewport()
  }

  // ── 快捷建节点浮层（节点 + / 连线 + / 拖线到空白处 共用） ──────────────
  interface QuickAddMenuState {
    mode: 'blank-drop' | 'append' | 'insert'
    x: number
    y: number
    sourceId?: string
    edgeId?: string
    localX?: number
    localY?: number
  }
  const quickAddMenu = ref<QuickAddMenuState | null>(null)

  function clampMenuCoords(clientX: number, clientY: number) {
    const root = canvasRootRef.value
    if (!root) return { x: 120, y: 120 }
    const rect = root.getBoundingClientRect()
    return {
      x: Math.max(12, Math.min(clientX - rect.left, rect.width - 196)),
      y: Math.max(12, Math.min(clientY - rect.top, rect.height - 168)),
    }
  }

  function openNodeAppend(nodeId: string, ev: MouseEvent) {
    if (!store.editable) return
    const pos = clampMenuCoords(ev.clientX + 10, ev.clientY - 12)
    quickAddMenu.value = { mode: 'append', x: pos.x, y: pos.y, sourceId: nodeId }
  }

  function openEdgeInsert(edgeId: string, ev: MouseEvent) {
    if (!store.editable) return
    const pos = clampMenuCoords(ev.clientX + 10, ev.clientY - 12)
    quickAddMenu.value = { mode: 'insert', x: pos.x, y: pos.y, edgeId }
  }

  function deleteEdgeQuick(edgeId: string, ev: MouseEvent) {
    ev.stopPropagation()
    if (!store.editable) return
    quickAddMenu.value = null
    store.deleteEdge(edgeId)
    ElMessage.success(t('workflowDesignerMvp.dependency.deleted'))
  }

  function deleteNodeQuick(nodeId: string, ev: MouseEvent) {
    ev.stopPropagation()
    if (!store.editable) return
    quickAddMenu.value = null
    const count = store.edges.filter((e) => e.source === nodeId || e.target === nodeId).length
    store.deleteNode(nodeId)
    store.setSelection([])
    ElMessage.success(t('workflowDesignerMvp.nodeDeleted', { count }))
  }

  provide(FLOW_QUICK_ACTIONS_KEY, {
    openNodeAppend,
    openEdgeInsert,
    deleteEdge: deleteEdgeQuick,
    deleteNode: deleteNodeQuick,
    getLayoutDirection: () => props.layoutDirection,
  })

  const canQuickAddEnd = computed(() => {
    const menu = quickAddMenu.value
    if (!menu || menu.mode === 'insert') return false
    const src = menu.sourceId ? store.nodes.find((n) => n.id === menu.sourceId) : undefined
    return src?.nodeType !== 'START'
  })

  function onQuickAddSelect(type: DesignerNodeType) {
    const menu = quickAddMenu.value
    quickAddMenu.value = null
    if (!menu || !store.editable) return
    const code = createUniqueNodeCode(type, store.nodes)
    const size = designerNodeSize(type)
    if (menu.mode === 'insert' && menu.edgeId) {
      const center = automaticNodeCenter(
        { kind: 'insert', edgeId: menu.edgeId },
        store.nodes,
        store.edges,
        getViewportCenter(),
        props.layoutDirection,
      )
      const pos = findVacantNodePosition(type, center, store.nodes)
      store.addConnectedNode(
        { nodeCode: code, nodeName: code, nodeType: type, x: pos.x, y: pos.y },
        { kind: 'insert', edgeId: menu.edgeId },
      )
      ElMessage.success(t('workflowDesignerMvp.autoConnect.connected'))
      return
    }
    if (!menu.sourceId) return
    const pos =
      menu.mode === 'blank-drop' && menu.localX !== undefined && menu.localY !== undefined
        ? {
            x: Math.round(menu.localX - size.width / 2),
            y: Math.round(menu.localY - size.height / 2),
          }
        : findVacantNodePosition(
            type,
            automaticNodeCenter(
              { kind: 'append', sourceId: menu.sourceId },
              store.nodes,
              store.edges,
              getViewportCenter(),
              props.layoutDirection,
            ),
            store.nodes,
          )
    store.addConnectedNode(
      { nodeCode: code, nodeName: code, nodeType: type, x: pos.x, y: pos.y },
      { kind: 'append', sourceId: menu.sourceId },
    )
    ElMessage.success(t('workflowDesignerMvp.autoConnect.connected'))
  }

  // ── Vue Flow 交互事件桥接 store ──────────────────────────────────────────
  let activeConnectSourceId: string | null = null
  let connectedDuringDrag = false

  function isValidConnection(connection: Connection): boolean {
    if (!connection.source || !connection.target) return false
    const existingEdgeId = (connection as Partial<Edge>).id
    // Vue Flow 在 setEdges 时也会调用 isValidConnection；已有边需忽略自身 ID 并在只读态保持可见
    if (existingEdgeId) {
      return store.validateDependency(connection.source, connection.target, existingEdgeId).ok
    }
    if (!store.editable) return false
    return canDragConnect(connection.source, connection.target)
  }

  function onConnectStart(params: OnConnectStartParams) {
    if (!store.editable || !params.nodeId) return
    const node = store.nodes.find((n) => n.id === params.nodeId)
    if (!node || node.nodeType === 'END') return
    activeConnectSourceId = params.nodeId
    connectingFromNodeId.value = params.nodeId
    connectedDuringDrag = false
  }

  function onConnect(connection: Connection) {
    connectedDuringDrag = true
    connectingFromNodeId.value = null
    if (!store.editable) {
      ElMessage.warning(t('workflowDesignerMvp.lock.readonlyGuard'))
      return
    }
    if (!connection.source || !connection.target) return
    const srcHandle = (connection.sourceHandle ?? 'right') as FlowHandleSide
    const tgtHandle = (connection.targetHandle ?? 'left') as FlowHandleSide
    manualHandleOverrides.set(`${connection.source}->${connection.target}`, {
      sourceHandle: srcHandle,
      targetHandle: tgtHandle,
    })
    if (isTransitivelyRedundantEdge(store.edges, connection.source, connection.target)) {
      ElMessage.warning(t('workflowDesignerMvp.dependency.redundantHint'))
      return
    }
    const result = store.addDependency({ source: connection.source, target: connection.target })
    if (!result.ok) {
      manualHandleOverrides.delete(`${connection.source}->${connection.target}`)
      ElMessage.warning(t(`workflowDesignerMvp.dependency.${result.reason}`))
    }
  }

  function onConnectEnd(ev?: MouseEvent | TouchEvent) {
    const sourceId = activeConnectSourceId
    activeConnectSourceId = null
    connectingFromNodeId.value = null
    if (connectedDuringDrag || !sourceId || !store.editable || !ev) return
    const target = ev.target as HTMLElement | null
    // 只有松手落在画布空白处（.vue-flow__pane）时才弹出快捷建节点菜单
    if (!target?.classList.contains('vue-flow__pane')) return
    const point = 'changedTouches' in ev ? ev.changedTouches[0] : ev
    if (!point) return
    const local = screenToFlowCoordinate({ x: point.clientX, y: point.clientY })
    const menuPos = clampMenuCoords(point.clientX, point.clientY)
    quickAddMenu.value = {
      mode: 'blank-drop',
      x: menuPos.x,
      y: menuPos.y,
      sourceId,
      localX: local.x,
      localY: local.y,
    }
  }

  function onNodeDragStop({ node }: NodeDragEvent) {
    if (!store.editable) {
      ElMessage.warning(t('workflowDesignerMvp.lock.readonlyGuard'))
      return
    }
    const existing = store.nodes.find((n) => n.id === node.id)
    const nextX = Math.round(node.position.x)
    const nextY = Math.round(node.position.y)
    if (!existing || (existing.x === nextX && existing.y === nextY)) return
    // 节点移动后清除关联边的手动端点锁定，让曲线自动切换到上下左右最顺手的就近接口
    for (const key of Array.from(manualHandleOverrides.keys())) {
      if (key.startsWith(`${node.id}->`) || key.endsWith(`->${node.id}`)) {
        manualHandleOverrides.delete(key)
      }
    }
    store.pushUndo()
    store.moveNode(node.id, nextX, nextY)
  }

  function onNodeClick({ node }: NodeMouseEvent) {
    quickAddMenu.value = null
    store.setSelection([node.id])
  }

  function onEdgeClick({ edge }: EdgeMouseEvent) {
    quickAddMenu.value = null
    store.setSelection([edge.id])
  }

  function onPaneClick() {
    quickAddMenu.value = null
    store.setSelection([])
  }

  // ── 左侧节点库 HTML5 拖拽落点 ────────────────────────────────────────────
  const VALID_DROP_TYPES = new Set<DesignerNodeType>(['START', 'END', 'JOB', 'GATEWAY'])

  function onDragOver(ev: DragEvent) {
    if (!store.editable) return
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy'
    isDragOver.value = true
  }

  function onDragLeave(ev: DragEvent) {
    const related = ev.relatedTarget as globalThis.Node | null
    if (!related || !canvasRootRef.value?.contains(related)) {
      isDragOver.value = false
    }
  }

  function onDrop(ev: DragEvent) {
    isDragOver.value = false
    if (!store.editable) {
      ElMessage.warning(t('workflowDesignerMvp.lock.readonlyGuard'))
      return
    }
    const rawType = (ev.dataTransfer?.getData('application/x-batch-designer-node') ||
      ev.dataTransfer?.getData('text/plain') ||
      '') as DesignerNodeType
    if (!VALID_DROP_TYPES.has(rawType)) return
    if (rawType === 'START' && store.nodes.some((n) => n.nodeType === 'START')) {
      ElMessage.warning(t('workflowDesignerMvp.autoConnect.duplicateStart'))
      return
    }
    const local = screenToFlowCoordinate({ x: ev.clientX, y: ev.clientY })
    const size = designerNodeSize(rawType)
    const code = createUniqueNodeCode(rawType, store.nodes)
    store.addNode({
      nodeCode: code,
      nodeName: code,
      nodeType: rawType,
      x: Math.round(local.x - size.width / 2),
      y: Math.round(local.y - size.height / 2),
    })
    ElMessage.success(t('workflowDesignerMvp.quickAdd.dropped'))
  }

  // ── 暴露给 WorkflowDesigner 的画布控制方法 ───────────────────────────────
  function getViewportCenter(): { x: number; y: number } {
    const root = canvasRootRef.value
    if (!root) return { x: 320, y: 200 }
    const rect = root.getBoundingClientRect()
    const pt = screenToFlowCoordinate({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    })
    if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) return pt
    return { x: 320, y: 200 }
  }

  let pendingInitialFit = false

  function fitToViewport() {
    if (store.nodes.length === 0) return
    pendingInitialFit = true
    void nextTick(() => {
      window.requestAnimationFrame(() => {
        void fitView({ padding: 0.18, maxZoom: 1, duration: 180 })
      })
    })
  }

  // Vue Flow 在节点首次测量完真实宽高后触发；此时再执行 fitView 确保整张多分支图完整落入视口
  onNodesInitialized(() => {
    if (!pendingInitialFit) return
    pendingInitialFit = false
    void fitView({ padding: 0.18, maxZoom: 1, duration: 150 })
  })

  function autoLayout(direction: 'TB' | 'LR' = 'LR', recordUndo = true) {
    if (recordUndo && !store.editable) {
      ElMessage.warning(t('workflowDesignerMvp.lock.readonlyGuard'))
      return
    }
    const nextPositions = computeDagreTreeLayout(store.nodes, store.edges, direction)
    manualHandleOverrides.clear()
    const hasChanges = nextPositions.some((pos) => {
      const current = store.nodes.find((n) => n.id === pos.id)
      return current !== undefined && (current.x !== pos.x || current.y !== pos.y)
    })
    if (!hasChanges) {
      fitToViewport()
      return
    }
    if (recordUndo) store.pushUndo()
    for (const pos of nextPositions) {
      store.moveNode(pos.id, pos.x, pos.y)
    }
    fitToViewport()
  }

  function focusNode(nodeId: string) {
    const node = store.nodes.find((n) => n.id === nodeId)
    if (!node) return
    const size = designerNodeSize(node.nodeType)
    store.setSelection([nodeId])
    void setCenter(node.x + size.width / 2, node.y + size.height / 2, { zoom: 1, duration: 200 })
  }

  function focusEdge(edgeId: string) {
    const edge = store.edges.find((e) => e.id === edgeId)
    if (!edge) return
    const src = store.nodes.find((n) => n.id === edge.source)
    const tgt = store.nodes.find((n) => n.id === edge.target)
    store.setSelection([edgeId])
    if (src && tgt) {
      const sSize = designerNodeSize(src.nodeType)
      const tSize = designerNodeSize(tgt.nodeType)
      void setCenter(
        (src.x + sSize.width / 2 + tgt.x + tSize.width / 2) / 2,
        (src.y + sSize.height / 2 + tgt.y + tSize.height / 2) / 2,
        { zoom: 1, duration: 200 },
      )
    }
  }

  function zoomIn() {
    void vfZoomIn({ duration: 150 })
  }

  function zoomOut() {
    void vfZoomOut({ duration: 150 })
  }

  defineExpose({
    autoLayout,
    fitToViewport,
    zoomIn,
    zoomOut,
    focusNode,
    focusEdge,
    getViewportCenter,
  })

  // ── 画布键盘快捷键（Delete / Undo / Redo / Esc） ─────────────────────────
  function onKeyDown(ev: KeyboardEvent) {
    if (ev.key === 'Escape' && quickAddMenu.value) {
      quickAddMenu.value = null
      return
    }
    if (!store.editable) {
      if (ev.key === 'Delete' || ev.key === 'Backspace') {
        ElMessage.warning(t('workflowDesignerMvp.lock.readonlyGuard'))
      }
      return
    }
    if (ev.key === 'Delete' || ev.key === 'Backspace') {
      const ids = Array.from(store.selectedIds)
      for (const id of ids) {
        const wasNode = store.nodes.some((n) => n.id === id)
        if (wasNode) store.deleteNode(id)
        else store.deleteEdge(id)
      }
      return
    }
    const isMod = ev.ctrlKey || ev.metaKey
    const keyLower = ev.key.toLowerCase()
    if (isMod && keyLower === 'z' && ev.shiftKey) {
      ev.preventDefault()
      store.redo()
      return
    }
    if (isMod && keyLower === 'z') {
      ev.preventDefault()
      store.undo()
      return
    }
    if (isMod && keyLower === 'y') {
      ev.preventDefault()
      store.redo()
    }
  }
</script>

<template>
  <div
    ref="canvasRootRef"
    class="dag-canvas"
    :class="{
      'dag-canvas--drag-over': isDragOver,
      'dag-canvas--connecting': connectingFromNodeId !== null,
      'dag-canvas--readonly': !store.editable,
    }"
    tabindex="0"
    :aria-label="t('workflowDesignerSpike.canvasAriaLabel')"
    @keydown="onKeyDown"
    @dragover.prevent="onDragOver"
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
  >
    <VueFlow
      id="batch-workflow-designer"
      class="dag-canvas__graph"
      :node-types="nodeTypes"
      :edge-types="edgeTypes"
      :connection-mode="ConnectionMode.Loose"
      :connection-line-type="ConnectionLineType.SmoothStep"
      :is-valid-connection="isValidConnection"
      :nodes-draggable="store.editable"
      :nodes-connectable="store.editable"
      :elements-selectable="true"
      :snap-to-grid="true"
      :snap-grid="[16, 16]"
      :min-zoom="0.2"
      :max-zoom="2"
      :delete-key-code="null"
      :fit-view-on-init="false"
      @pane-ready="onPaneReady"
      @connect-start="onConnectStart"
      @connect="onConnect"
      @connect-end="onConnectEnd"
      @node-drag-stop="onNodeDragStop"
      @node-click="onNodeClick"
      @edge-click="onEdgeClick"
      @pane-click="onPaneClick"
    >
      <Background pattern-color="var(--color-border-strong)" :gap="20" :size="1.2" />
      <!-- 拖线预览：主色虚线 + 明确方向箭头，避免误看成反向连线 -->
      <template #connection-line="conn">
        <g>
          <defs>
            <marker
              id="wf-drag-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-primary, #1668e3)" />
            </marker>
          </defs>
          <path
            :d="
              getSmoothStepPath({
                sourceX: conn.sourceX,
                sourceY: conn.sourceY,
                sourcePosition: conn.sourcePosition,
                targetX: conn.targetX,
                targetY: conn.targetY,
                targetPosition: conn.targetPosition,
                borderRadius: 12,
                offset: 22,
              })[0]
            "
            fill="none"
            stroke="var(--color-primary, #1668e3)"
            stroke-width="2"
            stroke-dasharray="5 4"
            marker-end="url(#wf-drag-arrow)"
          />
        </g>
      </template>
    </VueFlow>

    <!-- 拖线到空白处 / 点击节点 + / 点击连线 + 共用的轻量快捷建节点浮层 -->
    <div
      v-if="quickAddMenu"
      class="dag-canvas__quick-menu"
      :style="{ left: `${quickAddMenu.x}px`, top: `${quickAddMenu.y}px` }"
      role="menu"
    >
      <div class="dag-canvas__quick-menu-title">
        {{
          quickAddMenu.mode === 'insert'
            ? t('workflowDesignerMvp.quickAdd.insertTitle')
            : t('workflowDesignerMvp.quickAdd.title')
        }}
      </div>
      <button
        type="button"
        class="dag-canvas__quick-menu-item"
        role="menuitem"
        @click="onQuickAddSelect('JOB')"
      >
        <Cpu :size="15" class="dag-canvas__quick-icon--job" aria-hidden="true" />
        <span>{{ t('workflowDesignerSpike.nodeJob') }}</span>
      </button>
      <button
        type="button"
        class="dag-canvas__quick-menu-item"
        role="menuitem"
        @click="onQuickAddSelect('GATEWAY')"
      >
        <GitFork :size="15" class="dag-canvas__quick-icon--gateway" aria-hidden="true" />
        <span>{{ t('workflowDesignerMvp.nodeGateway') }}</span>
      </button>
      <button
        v-if="canQuickAddEnd"
        type="button"
        class="dag-canvas__quick-menu-item"
        role="menuitem"
        @click="onQuickAddSelect('END')"
      >
        <Square
          :size="12"
          fill="currentColor"
          class="dag-canvas__quick-icon--end"
          aria-hidden="true"
        />
        <span>{{ t('workflowDesignerSpike.nodeEnd') }}</span>
      </button>
    </div>

    <!-- 左下角：连线类型图例开关与展开胶囊 -->
    <div
      class="dag-canvas__legend-dock"
      role="group"
      :aria-label="t('workflowDesignerMvp.edgeLegendAria')"
    >
      <div class="dag-canvas__legend-trigger">
        <el-tooltip :content="t('workflowDesignerMvp.edgeLegendAria')" placement="top">
          <el-button
            text
            circle
            size="small"
            :icon="Info"
            :type="legendOpen ? 'primary' : undefined"
            :aria-expanded="legendOpen"
            :aria-label="t('workflowDesignerMvp.edgeLegendAria')"
            @click="
              props.focusMode ? (focusedLegendOpen = !legendOpen) : (normalLegendOpen = !legendOpen)
            "
          />
        </el-tooltip>
      </div>
      <div
        v-if="legendOpen"
        class="dag-canvas__legend"
        :aria-label="t('workflowDesignerMvp.edgeLegendAria')"
      >
        <span class="dag-canvas__legend-item">
          <i class="dag-canvas__legend-line dag-canvas__legend-line--success" />
          {{ t('enum.edgeType.SUCCESS') }}
        </span>
        <span class="dag-canvas__legend-item">
          <i class="dag-canvas__legend-line dag-canvas__legend-line--failure" />
          {{ t('enum.edgeType.FAILURE') }}
        </span>
        <span class="dag-canvas__legend-item">
          <i class="dag-canvas__legend-line dag-canvas__legend-line--condition" />
          {{ t('enum.edgeType.CONDITION') }}
        </span>
        <span class="dag-canvas__legend-item">
          <i class="dag-canvas__legend-line dag-canvas__legend-line--always" />
          {{ t('enum.edgeType.ALWAYS') }}
        </span>
        <span class="dag-canvas__legend-item">
          <Ban class="dag-canvas__legend-ban" :size="14" aria-hidden="true" />
          {{ t('common.disabled') }}
        </span>
      </div>
    </div>

    <!-- 右下角一体化停靠坞：缩略图（紧贴上方可折叠）+ 视口控制条（缩略图/缩放百分比/适配） -->
    <div
      class="dag-canvas__dock"
      role="group"
      :aria-label="t('workflowDesignerSpike.canvasAriaLabel')"
    >
      <div
        v-show="minimapOpen"
        class="dag-canvas__minimap"
        :aria-label="t('workflowDesignerSpike.minimapAriaLabel')"
      >
        <FlowMinimap :layout-direction="props.layoutDirection" @fit="fitToViewport" />
      </div>
      <div class="dag-canvas__dock-bar">
        <div class="dag-canvas__zoom">
          <el-tooltip :content="t('workflowDesignerSpike.minimapAriaLabel')" placement="top">
            <el-button
              text
              circle
              size="small"
              :icon="MapIcon"
              :type="minimapOpen ? 'primary' : undefined"
              :aria-expanded="minimapOpen"
              :aria-label="t('workflowDesignerSpike.minimapAriaLabel')"
              @click="
                props.focusMode
                  ? (focusedMinimapOpen = !minimapOpen)
                  : (normalMinimapOpen = !minimapOpen)
              "
            />
          </el-tooltip>
          <template v-if="!props.focusMode || minimapOpen">
            <span class="dag-canvas__zoom-sep" aria-hidden="true" />
            <el-tooltip :content="t('workflowDesignerMvp.layout.zoomOut')" placement="top">
              <el-button
                text
                circle
                size="small"
                :icon="ZoomOut"
                :aria-label="t('workflowDesignerMvp.layout.zoomOut')"
                @click="zoomOut"
              />
            </el-tooltip>
            <button
              type="button"
              class="dag-canvas__zoom-pct"
              title="100%"
              aria-label="100%"
              @click="resetZoom"
            >
              {{ zoomPercent }}%
            </button>
            <el-tooltip :content="t('workflowDesignerMvp.layout.zoomIn')" placement="top">
              <el-button
                text
                circle
                size="small"
                :icon="ZoomIn"
                :aria-label="t('workflowDesignerMvp.layout.zoomIn')"
                @click="zoomIn"
              />
            </el-tooltip>
            <span class="dag-canvas__zoom-sep" aria-hidden="true" />
            <el-tooltip :content="t('workflowDesignerMvp.layout.fitCanvas')" placement="top">
              <el-button
                text
                circle
                size="small"
                :icon="Maximize2"
                :aria-label="t('workflowDesignerMvp.layout.fitCanvas')"
                @click="fitToViewport"
              />
            </el-tooltip>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
  .dag-canvas {
    position: relative;
    flex: 1 1 auto;
    width: 100%;
    height: 100%;
    outline: none;
    transition: box-shadow 0.16s ease;
  }
  .dag-canvas--drag-over {
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--color-primary) 55%, transparent);
  }
  .dag-canvas__graph {
    width: 100%;
    height: 100%;
    background: var(--color-bg-canvas);
  }

  /* Vue Flow 四向连接桩：常态完全隐藏；用独立 scale 属性保留 Vue Flow 的 translate 贴边居中对齐 */
  .dag-canvas :deep(.wf-handle) {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 2px solid var(--color-primary);
    background: var(--color-bg-card);
    opacity: 0;
    scale: 0.75;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition:
      opacity 0.14s ease,
      scale 0.14s ease,
      width 0.14s ease,
      height 0.14s ease,
      background-color 0.14s ease,
      border-color 0.14s ease;
  }
  .dag-canvas :deep(.wf-handle::after) {
    content: '';
    position: absolute;
    inset: -8px;
    border-radius: 50%;
  }
  .dag-canvas :deep(.wf-handle__plus) {
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.12s ease;
  }
  .dag-canvas:not(.dag-canvas--connecting):not(.dag-canvas--readonly)
    :deep(.vue-flow__node:hover .wf-handle),
  .dag-canvas:not(.dag-canvas--connecting):not(.dag-canvas--readonly)
    :deep(.vue-flow__node.selected .wf-handle),
  .dag-canvas :deep(.wf-handle.connectingfrom),
  .dag-canvas :deep(.wf-handle.connectingto) {
    opacity: 1;
    scale: 1;
  }
  .dag-canvas:not(.dag-canvas--connecting):not(.dag-canvas--readonly)
    :deep(.vue-flow__node:hover .wf-handle--plus),
  .dag-canvas:not(.dag-canvas--connecting):not(.dag-canvas--readonly)
    :deep(.vue-flow__node.selected .wf-handle--plus) {
    width: 18px;
    height: 18px;
    border: 2px solid var(--color-bg-card);
    background: var(--color-primary);
    color: #ffffff;
    box-shadow: 0 2px 6px color-mix(in srgb, var(--color-primary) 35%, transparent);
    cursor: pointer;
  }
  .dag-canvas:not(.dag-canvas--connecting):not(.dag-canvas--readonly)
    :deep(.vue-flow__node:hover .wf-handle--plus .wf-handle__plus),
  .dag-canvas:not(.dag-canvas--connecting):not(.dag-canvas--readonly)
    :deep(.vue-flow__node.selected .wf-handle--plus .wf-handle__plus) {
    opacity: 1;
  }
  .dag-canvas:not(.dag-canvas--connecting):not(.dag-canvas--readonly)
    :deep(.wf-handle--plus:hover) {
    scale: 1.16;
  }
  /* 拖线过程中：全局亮起所有合法可连接目标节点的绿色圆点，非法节点保持隐藏 */
  .dag-canvas--connecting :deep(.vue-flow__node.wf-node--connect-target .wf-handle) {
    opacity: 1;
    width: 10px;
    height: 10px;
    border: 2px solid var(--color-success);
    background: var(--color-bg-card);
    scale: 1.05;
  }
  .dag-canvas--readonly :deep(.wf-handle) {
    opacity: 0 !important;
    pointer-events: none;
  }
  .dag-canvas :deep(.wf-handle:not(.wf-handle--plus):hover) {
    background: var(--color-primary);
    scale: 1.25;
  }
  .dag-canvas--connecting :deep(.vue-flow__node.wf-node--connect-target .wf-handle:hover),
  .dag-canvas :deep(.wf-handle.valid) {
    border-color: var(--color-success);
    background: var(--color-success);
    opacity: 1;
    scale: 1.25;
  }

  /* 节点选中态悬浮删除胶囊：悬空在卡片正上方右对齐（Dify 风格），不压住卡片边框 */
  .dag-canvas :deep(.wf-node-delete) {
    position: absolute;
    top: -30px;
    right: 0;
    z-index: 6;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-bg-card) 96%, transparent);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    color: var(--color-text-secondary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow: var(--shadow-pop);
    transition:
      background-color 0.14s ease,
      color 0.14s ease,
      border-color 0.14s ease,
      transform 0.14s ease;
  }
  .dag-canvas :deep(.wf-node-delete:hover) {
    border-color: color-mix(in srgb, var(--color-danger) 45%, transparent);
    background: var(--color-danger-soft);
    color: var(--color-danger);
    transform: scale(1.08);
  }

  .dag-canvas__legend-dock {
    position: absolute;
    left: 14px;
    bottom: 14px;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .dag-canvas__legend-trigger {
    display: inline-flex;
    align-items: center;
    padding: 3px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-bg-card) 94%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: var(--shadow-pop);
  }
  .dag-canvas__dock {
    position: absolute;
    right: calc(var(--designer-right-inset, 0px) + 14px);
    bottom: 14px;
    z-index: 5;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
    transition: right 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .dag-canvas__dock-bar {
    display: flex;
    flex-direction: row-reverse;
    align-items: center;
    gap: 8px;
  }
  .dag-canvas__minimap {
    width: 204px;
    height: 128px;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: 12px;
    background: color-mix(in srgb, var(--color-bg-card) 92%, transparent);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    box-shadow: var(--shadow-pop);
  }

  /* 快捷建节点浮层 */
  .dag-canvas__quick-menu {
    position: absolute;
    z-index: 8;
    min-width: 176px;
    padding: 6px;
    border: 1px solid var(--color-border);
    border-radius: 12px;
    background: color-mix(in srgb, var(--color-bg-card) 96%, transparent);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    box-shadow: var(--shadow-pop);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .dag-canvas__quick-menu-title {
    padding: 4px 8px 6px;
    font-size: 11px;
    font-weight: 600;
    color: var(--color-text-tertiary);
    border-bottom: 1px solid var(--color-border-light);
    margin-bottom: 2px;
  }
  .dag-canvas__quick-menu-item {
    width: 100%;
    padding: 7px 10px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--color-text-primary);
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    text-align: left;
    transition: background-color 0.12s ease;
  }
  .dag-canvas__quick-menu-item:hover {
    background: var(--color-bg-hover);
  }
  .dag-canvas__quick-icon--job {
    color: var(--color-primary);
  }
  .dag-canvas__quick-icon--gateway {
    color: var(--color-warning);
  }
  .dag-canvas__quick-icon--end {
    color: var(--color-danger);
  }

  .dag-canvas__zoom {
    display: flex;
    flex-direction: row;
    align-items: center;
    padding: 3px 6px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-bg-card) 94%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: var(--shadow-pop);
  }
  .dag-canvas__zoom :deep(.el-button) {
    margin: 0;
  }
  .dag-canvas__zoom-pct {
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
  .dag-canvas__zoom-pct:hover {
    background: var(--color-bg-hover);
    color: var(--color-text-primary);
  }
  .dag-canvas__zoom-sep {
    width: 1px;
    height: 14px;
    margin: 0 3px;
    background: var(--color-border-light);
  }
  .dag-canvas__legend {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 11px;
    border: 1px solid var(--color-border-light);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-bg-card) 96%, transparent);
    box-shadow: var(--shadow-sm);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    line-height: 1;
  }
  .dag-canvas__legend-item {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }
  .dag-canvas__legend-line {
    display: inline-block;
    width: 18px;
    border-top: 2px solid;
  }
  .dag-canvas__legend-line--success {
    border-color: var(--color-success);
  }
  .dag-canvas__legend-line--failure {
    border-color: var(--color-danger);
    border-top-style: dashed;
  }
  .dag-canvas__legend-line--condition {
    border-color: var(--color-warning);
    border-top-style: dotted;
  }
  .dag-canvas__legend-line--always {
    border-color: var(--color-primary);
  }
  .dag-canvas__legend-ban {
    color: var(--color-text-placeholder);
    flex: none;
  }
</style>
