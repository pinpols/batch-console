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
  import { Ban, Info, Map as MapIcon, Scan, ZoomIn, ZoomOut } from '@lucide/vue'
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
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { useDesignerStore } from '../store/useDesignerStore'
  import DagCanvasQuickMenu from './DagCanvasQuickMenu.vue'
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
  import PassthroughNode from './nodes/PassthroughNode.vue'
  import DesignerEdgeComponent from './DesignerEdge.vue'
  import FlowMinimap from './FlowMinimap.vue'

  const props = withDefaults(
    defineProps<{ layoutDirection?: 'LR' | 'TB'; focusMode?: boolean }>(),
    {
      layoutDirection: 'LR',
    },
  )

  const emit = defineEmits<{
    (e: 'doubleClickElement'): void
  }>()

  const { t } = useI18n()
  const store = useDesignerStore()
  const canvasRootRef = ref<HTMLDivElement | null>(null)
  const AUTO_MINIMAP_NODE_THRESHOLD = 8

  function readMinimapPref(): boolean | null {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.designerMinimapOpen)
      if (raw === 'true') return true
      if (raw === 'false') return false
      return null
    } catch {
      return null
    }
  }

  function writeMinimapPref(open: boolean) {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return
    try {
      localStorage.setItem(STORAGE_KEYS.designerMinimapOpen, String(open))
    } catch {
      // 存储受限时忽略持久化
    }
  }

  const storedMinimapPref = readMinimapPref()
  const userToggledMinimap = ref(storedMinimapPref !== null)
  /** 图例与小地图默认收缩，避免在空画布/小图上抢占视野；大图（≥8 节点）未手动关闭时自动展开小地图 */
  const normalLegendOpen = ref(false)
  const normalMinimapOpen = ref(storedMinimapPref ?? false)
  const focusedLegendOpen = ref(false)
  const focusedMinimapOpen = ref(false)
  const isDraggingNode = ref(false)
  watch(
    () => props.focusMode,
    () => {
      focusedLegendOpen.value = false
      focusedMinimapOpen.value = false
    },
  )
  watch(
    () => store.nodes.length,
    (count) => {
      if (userToggledMinimap.value) return
      normalMinimapOpen.value = count >= AUTO_MINIMAP_NODE_THRESHOLD
    },
    { immediate: true },
  )
  const legendOpen = computed(() =>
    props.focusMode ? focusedLegendOpen.value : normalLegendOpen.value,
  )
  const minimapOpen = computed(() =>
    props.focusMode ? focusedMinimapOpen.value : normalMinimapOpen.value,
  )

  function toggleMinimap() {
    if (props.focusMode) {
      focusedMinimapOpen.value = !focusedMinimapOpen.value
      return
    }
    userToggledMinimap.value = true
    normalMinimapOpen.value = !normalMinimapOpen.value
    writeMinimapPref(normalMinimapOpen.value)
  }
  const isDragOver = ref(false)
  /** 当前正在拖线的源节点 ID，用于拖线过程中高亮所有合法目标节点的连接桩 */
  const connectingFromNodeId = ref<string | null>(null)

  const nodeTypes = {
    'designer-start': markRaw(StartNode),
    'designer-end': markRaw(EndNode),
    'designer-job': markRaw(JobNode),
    'designer-gateway': markRaw(GatewayNode),
    'designer-passthrough': markRaw(PassthroughNode),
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
      case 'WAIT':
      case 'TASK':
        return 'designer-passthrough'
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

  function isUniqueBoundaryNode(nodeId: string): DesignerNode | null {
    const node = store.nodes.find((item) => item.id === nodeId)
    if (!node || (node.nodeType !== 'START' && node.nodeType !== 'END')) return null
    const sameTypeCount = store.nodes.filter((item) => item.nodeType === node.nodeType).length
    return sameTypeCount <= 1 ? node : null
  }

  function deleteNodeQuick(nodeId: string, ev: MouseEvent) {
    ev.stopPropagation()
    if (!store.editable) return
    quickAddMenu.value = null
    const boundary = isUniqueBoundaryNode(nodeId)
    if (boundary) {
      ElMessage.warning(
        t('workflowDesignerMvp.autoConnect.cannotDeleteUniqueBoundary', {
          type: boundary.nodeType,
        }),
      )
      return
    }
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
    if (store.nodes.some((n) => n.nodeType === 'END')) return false
    const src = menu.sourceId ? store.nodes.find((n) => n.id === menu.sourceId) : undefined
    return src?.nodeType !== 'START'
  })

  function onQuickAddSelect(type: DesignerNodeType) {
    const menu = quickAddMenu.value
    quickAddMenu.value = null
    if (!menu || !store.editable) return
    if (type === 'END' && store.nodes.some((n) => n.nodeType === 'END')) {
      ElMessage.warning(t('workflowDesignerMvp.autoConnect.duplicateEnd'))
      return
    }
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

  function onNodeDragStart() {
    isDraggingNode.value = true
  }

  function onNodeDragStop({ node }: NodeDragEvent) {
    isDraggingNode.value = false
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

  function onNodeDoubleClick({ node }: NodeMouseEvent) {
    quickAddMenu.value = null
    store.setSelection([node.id])
    emit('doubleClickElement')
  }

  function onEdgeClick({ edge }: EdgeMouseEvent) {
    quickAddMenu.value = null
    store.setSelection([edge.id])
  }

  function onEdgeDoubleClick({ edge }: EdgeMouseEvent) {
    quickAddMenu.value = null
    store.setSelection([edge.id])
    emit('doubleClickElement')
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
    if (rawType === 'END' && store.nodes.some((n) => n.nodeType === 'END')) {
      ElMessage.warning(t('workflowDesignerMvp.autoConnect.duplicateEnd'))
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

  // ── 画布键盘快捷键（Delete / Undo / Redo / M / Esc） ─────────────────────
  function onKeyDown(ev: KeyboardEvent) {
    if (ev.key === 'Escape' && quickAddMenu.value) {
      quickAddMenu.value = null
      return
    }
    const isMod = ev.ctrlKey || ev.metaKey
    const keyLower = ev.key.toLowerCase()
    const target = ev.target as HTMLElement | null
    const inEditableField =
      target?.tagName === 'INPUT' ||
      target?.tagName === 'TEXTAREA' ||
      target?.isContentEditable === true
    if (!inEditableField && !isMod && !ev.altKey && keyLower === 'm') {
      ev.preventDefault()
      toggleMinimap()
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
      let blockedBoundaryType: DesignerNodeType | null = null
      for (const id of ids) {
        const wasNode = store.nodes.some((n) => n.id === id)
        if (wasNode) {
          const boundary = isUniqueBoundaryNode(id)
          if (boundary) {
            blockedBoundaryType ??= boundary.nodeType
            continue
          }
          store.deleteNode(id)
        } else {
          store.deleteEdge(id)
        }
      }
      if (blockedBoundaryType) {
        ElMessage.warning(
          t('workflowDesignerMvp.autoConnect.cannotDeleteUniqueBoundary', {
            type: blockedBoundaryType,
          }),
        )
      }
      return
    }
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
      'dag-canvas--interacting': isDraggingNode || connectingFromNodeId !== null,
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
      @node-drag-start="onNodeDragStart"
      @node-drag-stop="onNodeDragStop"
      @node-click="onNodeClick"
      @node-double-click="onNodeDoubleClick"
      @edge-click="onEdgeClick"
      @edge-double-click="onEdgeDoubleClick"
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
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--color-primary, #4a73b8)" />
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
            stroke="var(--color-primary, #4a73b8)"
            stroke-width="2"
            stroke-dasharray="5 4"
            marker-end="url(#wf-drag-arrow)"
          />
        </g>
      </template>
    </VueFlow>

    <!-- 拖线到空白处 / 点击节点 + / 点击连线 + 共用的轻量快捷建节点浮层 -->
    <DagCanvasQuickMenu
      v-if="quickAddMenu"
      :x="quickAddMenu.x"
      :y="quickAddMenu.y"
      :mode="quickAddMenu.mode"
      :can-add-end="canQuickAddEnd"
      @select="onQuickAddSelect"
    />

    <!-- 左下角：连线类型图例开关与展开胶囊 -->
    <div
      class="dag-canvas__legend-dock"
      role="group"
      :aria-label="t('workflowDesignerMvp.edgeLegendAria')"
    >
      <div class="dag-canvas__legend-trigger">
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
          <el-tooltip
            :content="t('workflowDesignerSpike.minimapAriaLabel')"
            placement="top"
            :trigger-keys="[]"
          >
            <el-button
              text
              circle
              size="small"
              :icon="MapIcon"
              :type="minimapOpen ? 'primary' : undefined"
              :aria-expanded="minimapOpen"
              :aria-label="t('workflowDesignerSpike.minimapAriaLabel')"
              @click="toggleMinimap"
            />
          </el-tooltip>
          <template v-if="!props.focusMode || minimapOpen">
            <span class="dag-canvas__zoom-sep" aria-hidden="true" />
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
                :aria-label="t('workflowDesignerMvp.layout.zoomIn')"
                @click="zoomIn"
              />
            </el-tooltip>
            <span class="dag-canvas__zoom-sep" aria-hidden="true" />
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

<style scoped src="./DagCanvas.css"></style>
