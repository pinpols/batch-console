import dagre from 'dagre'
import type { DeepReadonly } from 'vue'
import type { components } from '@/types/api.generated'
import {
  normalizeWorkflowEdgeType,
  workflowEdgeLineStyle,
  type WorkflowEdgeType,
} from '@/constants/workflowDagVisual'
import {
  workflowRunStatusClass,
  type WorkflowRunVisualClass,
} from '@/constants/workflowStatusTheme'
import { executionNodeDisplayStatus } from '@/utils/workflowExecutionGraph'

export type ExecutionProgressNode = components['schemas']['WorkflowExecutionNodeProgress']
export type ExecutionProgressEdge = components['schemas']['WorkflowExecutionEdge']
export type WorkflowDefinitionGraphInput = Pick<
  components['schemas']['WorkflowDefinitionDetailResponse'],
  'nodes' | 'edges'
>

/** 将静态工作流定义转换为只读 Vue Flow 所需的节点/边模型（与设计器共用布局与渲染）。 */
export function workflowDefinitionToFlowGraph(
  detail: WorkflowDefinitionGraphInput | null | undefined,
): { nodes: ExecutionProgressNode[]; edges: ExecutionProgressEdge[] } {
  if (!detail?.nodes?.length) return { nodes: [], edges: [] }
  const nodes: ExecutionProgressNode[] = detail.nodes
    .filter((n): n is typeof n & { nodeCode: string } => Boolean(n.nodeCode))
    .map((n) => ({
      nodeCode: n.nodeCode,
      nodeName: n.nodeName ?? n.nodeCode,
      nodeType: n.nodeType ?? 'JOB',
      relatedJobCode: n.relatedJobCode,
      nodeStatus: '',
      jobInstanceStatus: null,
      activeSteps: [],
    }))
  const edges: ExecutionProgressEdge[] = (detail.edges ?? [])
    .filter((e): e is typeof e & { fromNodeCode: string; toNodeCode: string } =>
      Boolean(e.fromNodeCode && e.toNodeCode),
    )
    .map((e) => ({
      fromNodeCode: e.fromNodeCode,
      toNodeCode: e.toNodeCode,
      edgeType: e.edgeType ?? 'SUCCESS',
    }))
  return { nodes, edges }
}
export type ExecutionFlowDirection = 'LR' | 'TB'
export type ExecutionHandleSide = 'top' | 'right' | 'bottom' | 'left'
export type ExecutionNormalizedNodeType = 'START' | 'END' | 'GATEWAY' | 'JOB'

export interface ExecutionFlowNodeModel {
  code: string
  node: DeepReadonly<ExecutionProgressNode>
  normalizedType: ExecutionNormalizedNodeType
  displayStatus: string
  statusClass: WorkflowRunVisualClass | null
  gatewayLabel: string
  x: number
  y: number
  width: number
  height: number
}

export interface ExecutionFlowEdgeModel {
  id: string
  source: string
  target: string
  edgeType: WorkflowEdgeType
  sourceHandle: ExecutionHandleSide
  targetHandle: ExecutionHandleSide
  srcSlotDelta: number
  tgtSlotDelta: number
  srcPillArcInset: number
  tgtPillArcInset: number
  stroke: string
  strokeWidth: number
  strokeDasharray: string
  opacity: number
  animated: boolean
}

export function normalizeExecutionNodeType(raw?: string | null): ExecutionNormalizedNodeType {
  const upper = String(raw ?? 'JOB').toUpperCase()
  if (upper === 'START' || upper === 'END' || upper === 'GATEWAY') return upper
  return 'JOB'
}

/** 保持与设计器一致的形状比例（胶囊 / 网关 / 卡片）；compact 紧凑运行态大幅收紧尺寸与间距提升同屏节点容量 */
export function executionNodeSize(
  type: ExecutionNormalizedNodeType,
  compact = false,
): {
  width: number
  height: number
} {
  if (compact) {
    if (type === 'START' || type === 'END') return { width: 126, height: 38 }
    if (type === 'GATEWAY') return { width: 164, height: 54 }
    return { width: 184, height: 58 }
  }
  if (type === 'START' || type === 'END') return { width: 152, height: 46 }
  if (type === 'GATEWAY') return { width: 196, height: 66 }
  return { width: 224, height: 74 }
}

/** 估算把全部节点装进指定画布所需的缩放系数，用于识别超大工作流并启用可读缩放下限 */
export function estimateExecutionFitZoom(
  nodes: ReadonlyArray<Pick<ExecutionFlowNodeModel, 'x' | 'y' | 'width' | 'height'>>,
  canvasWidth: number,
  canvasHeight: number,
  padding = 0.12,
): number {
  if (nodes.length === 0 || canvasWidth <= 0 || canvasHeight <= 0) return 1
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const n of nodes) {
    if (n.x < minX) minX = n.x
    if (n.x + n.width > maxX) maxX = n.x + n.width
    if (n.y < minY) minY = n.y
    if (n.y + n.height > maxY) maxY = n.y + n.height
  }
  const graphW = Math.max(1, maxX - minX)
  const graphH = Math.max(1, maxY - minY)
  const usableW = Math.max(1, canvasWidth * (1 - padding * 2))
  const usableH = Math.max(1, canvasHeight * (1 - padding * 2))
  return Math.min(1, usableW / graphW, usableH / graphH)
}

/** 超大工作流进入聚焦模式时挑选最值得先看的焦点节点：已选中 → 失败 → 运行中 → 等待 → 首个作业节点 */
export function pickExecutionFocusNode(
  nodes: readonly ExecutionFlowNodeModel[],
  selectedCode?: string | null,
): ExecutionFlowNodeModel | null {
  if (nodes.length === 0) return null
  if (selectedCode) {
    const selected = nodes.find((n) => n.code === selectedCode)
    if (selected) return selected
  }
  const byPriority: Array<WorkflowRunVisualClass> = ['failed', 'running', 'waiting']
  for (const statusClass of byPriority) {
    const hit = nodes.find((n) => n.statusClass === statusClass)
    if (hit) return hit
  }
  return nodes.find((n) => n.normalizedType === 'JOB') ?? nodes[0]
}

function smartHandles(
  src: Pick<ExecutionFlowNodeModel, 'x' | 'y' | 'width' | 'height' | 'normalizedType'>,
  tgt: Pick<ExecutionFlowNodeModel, 'x' | 'y' | 'width' | 'height' | 'normalizedType'>,
  direction: ExecutionFlowDirection,
): { sourceHandle: ExecutionHandleSide; targetHandle: ExecutionHandleSide } {
  const dx = tgt.x + tgt.width / 2 - (src.x + src.width / 2)
  const dy = tgt.y + tgt.height / 2 - (src.y + src.height / 2)

  if (direction === 'TB') {
    if (dy > 24) return { sourceHandle: 'bottom', targetHandle: 'top' }
    if (dy < -24) return { sourceHandle: 'top', targetHandle: 'bottom' }
    if (dx >= 0) return { sourceHandle: 'right', targetHandle: 'left' }
    return {
      sourceHandle: src.normalizedType === 'START' ? 'bottom' : 'left',
      targetHandle: tgt.normalizedType === 'END' ? 'top' : 'right',
    }
  }

  if (dx > 24) return { sourceHandle: 'right', targetHandle: 'left' }
  if (dx < -24 && Math.abs(dx) >= Math.abs(dy)) {
    return {
      sourceHandle: src.normalizedType === 'START' ? 'bottom' : 'left',
      targetHandle: tgt.normalizedType === 'END' ? 'top' : 'right',
    }
  }
  if (dy >= 0) return { sourceHandle: 'bottom', targetHandle: 'top' }
  return { sourceHandle: 'top', targetHandle: 'bottom' }
}

/** START/END 胶囊在多线分槽偏移 delta 时的圆弧内缩，保持连线贴紧弧边 */
function pillArcInset(
  node: ExecutionFlowNodeModel,
  delta: number,
  side: ExecutionHandleSide,
): number {
  const isVerticalEdge = side === 'left' || side === 'right'
  if (!isVerticalEdge || delta === 0) return 0
  if (node.normalizedType !== 'START' && node.normalizedType !== 'END') return 0
  const r = node.height / 2
  const clamped = Math.min(Math.abs(delta), r - 2)
  return r - Math.sqrt(Math.max(0, r * r - clamped * clamped)) + 1.5
}

interface ExecutionLayout {
  node: (code: string) => { x: number; y: number } | undefined
}

interface ExecutionLayoutOptions {
  compact?: boolean
  layoutCache?: ReturnType<typeof createExecutionLayoutCache>
}

/** 每个画布只保留最近一次几何布局，不持有运行快照或 Dagre 图。 */
export function createExecutionLayoutCache() {
  let last: { key: string; layout: ExecutionLayout } | undefined
  return (key: string, compute: () => ExecutionLayout) => {
    if (last?.key !== key) last = { key, layout: compute() }
    return last.layout
  }
}

export function buildExecutionFlowGraph(
  rawNodes: readonly DeepReadonly<ExecutionProgressNode>[],
  rawEdges: readonly Readonly<ExecutionProgressEdge>[],
  direction?: ExecutionFlowDirection,
  options?: ExecutionLayoutOptions,
): { nodes: ExecutionFlowNodeModel[]; edges: ExecutionFlowEdgeModel[] }
export function buildExecutionFlowGraph(
  rawNodes: readonly DeepReadonly<ExecutionProgressNode>[],
  rawEdges: readonly Readonly<ExecutionProgressEdge>[],
  direction: ExecutionFlowDirection = 'LR',
  options: { compact?: boolean } = {},
): { nodes: ExecutionFlowNodeModel[]; edges: ExecutionFlowEdgeModel[] } {
  const compact = Boolean(options.compact)
  const codeSet = new Set(rawNodes.map((n) => n.nodeCode))
  const validEdges = rawEdges.filter(
    (edge) => codeSet.has(edge.fromNodeCode) && codeSet.has(edge.toNodeCode),
  )

  const inDegree = new Map<string, number>()
  const outDegree = new Map<string, number>()
  for (const edge of validEdges) {
    outDegree.set(edge.fromNodeCode, (outDegree.get(edge.fromNodeCode) ?? 0) + 1)
    inDegree.set(edge.toNodeCode, (inDegree.get(edge.toNodeCode) ?? 0) + 1)
  }

  const { layoutCache }: ExecutionLayoutOptions = options
  const compute = () => computeExecutionLayout(rawNodes, validEdges, direction, compact)
  let layout: ExecutionLayout
  if (layoutCache) {
    // 有序元组避免分隔符碰撞，原地编辑也能失效。边类型只影响绘制，不参与布局。
    const nodeKeys = rawNodes.map((node) => [node.nodeCode, node.nodeType])
    const edgeKeys = validEdges.map((edge) => [edge.fromNodeCode, edge.toNodeCode])
    const key = JSON.stringify([direction, compact, nodeKeys, edgeKeys])
    layout = layoutCache(key, compute)
  } else {
    layout = compute()
  }
  return projectExecutionGraph(rawNodes, validEdges, {
    direction,
    compact,
    g: layout,
    inDegree,
    outDegree,
  })
}

function computeExecutionLayout(
  rawNodes: readonly DeepReadonly<ExecutionProgressNode>[],
  validEdges: readonly Readonly<ExecutionProgressEdge>[],
  direction: ExecutionFlowDirection,
  compact: boolean,
): ExecutionLayout {
  const g = new dagre.graphlib.Graph()
  g.setGraph({
    rankdir: direction,
    nodesep: compact ? 34 : 68,
    edgesep: compact ? 28 : 56,
    ranksep: compact ? 56 : 96,
    marginx: compact ? 20 : 40,
    marginy: compact ? 20 : 40,
    ranker: 'network-simplex',
  })
  g.setDefaultEdgeLabel(() => ({}))

  for (const node of rawNodes) {
    const normalizedType = normalizeExecutionNodeType(node.nodeType)
    const size = executionNodeSize(normalizedType, compact)
    g.setNode(node.nodeCode, { width: size.width, height: size.height })
  }
  for (const edge of validEdges) {
    g.setEdge(edge.fromNodeCode, edge.toNodeCode)
  }
  dagre.layout(g)

  const positions = new Map<string, { x: number; y: number }>()
  for (const node of rawNodes) {
    const pos = g.node(node.nodeCode)
    if (pos) positions.set(node.nodeCode, { x: pos.x, y: pos.y })
  }
  return { node: (code) => positions.get(code) }
}

function projectExecutionGraph(
  rawNodes: readonly DeepReadonly<ExecutionProgressNode>[],
  validEdges: readonly Readonly<ExecutionProgressEdge>[],
  context: {
    direction: ExecutionFlowDirection
    compact: boolean
    g: ExecutionLayout
    inDegree: ReadonlyMap<string, number>
    outDegree: ReadonlyMap<string, number>
  },
) {
  const { direction, compact, g, inDegree, outDegree } = context
  const positionedNodes: ExecutionFlowNodeModel[] = rawNodes.map((node) => {
    const normalizedType = normalizeExecutionNodeType(node.nodeType)
    const size = executionNodeSize(normalizedType, compact)
    const pos = g.node(node.nodeCode)
    const displayStatus = executionNodeDisplayStatus(node)
    const incoming = inDegree.get(node.nodeCode) ?? 0
    const outgoing = outDegree.get(node.nodeCode) ?? 0
    const gatewayLabel =
      incoming >= 2 ? `JOIN ${incoming}` : outgoing >= 2 ? `FORK ${outgoing}` : 'GATEWAY'

    return {
      code: node.nodeCode,
      node,
      normalizedType,
      displayStatus,
      statusClass: workflowRunStatusClass(displayStatus),
      gatewayLabel,
      x: pos ? Math.round(pos.x - size.width / 2) : 0,
      y: pos ? Math.round(pos.y - size.height / 2) : 0,
      width: size.width,
      height: size.height,
    }
  })

  const nodeMap = new Map(positionedNodes.map((n) => [n.code, n]))

  interface DraftEdge {
    id: string
    source: string
    target: string
    edgeType: WorkflowEdgeType
    sourceHandle: ExecutionHandleSide
    targetHandle: ExecutionHandleSide
  }

  const draftEdges: DraftEdge[] = validEdges.flatMap((edge, idx) => {
    const src = nodeMap.get(edge.fromNodeCode)
    const tgt = nodeMap.get(edge.toNodeCode)
    if (!src || !tgt) return []
    const handles = smartHandles(src, tgt, direction)
    return [
      {
        id: `${edge.fromNodeCode}->${edge.toNodeCode}#${idx}`,
        source: edge.fromNodeCode,
        target: edge.toNodeCode,
        edgeType: normalizeWorkflowEdgeType(edge.edgeType),
        sourceHandle: handles.sourceHandle,
        targetHandle: handles.targetHandle,
      },
    ]
  })

  function slotDeltaFor(edge: DraftEdge, kind: 'source' | 'target'): number {
    const hostId = kind === 'source' ? edge.source : edge.target
    const host = nodeMap.get(hostId)
    if (!host) return 0
    const side = kind === 'source' ? edge.sourceHandle : edge.targetHandle
    const isVerticalEdge = side === 'left' || side === 'right'
    const availableSpan = Math.max((isVerticalEdge ? host.height : host.width) - 24, 14)

    const siblings = draftEdges
      .filter((candidate) => {
        const candidateHost = kind === 'source' ? candidate.source : candidate.target
        const candidateSide = kind === 'source' ? candidate.sourceHandle : candidate.targetHandle
        return candidateHost === hostId && candidateSide === side
      })
      .map((candidate) => {
        const peer = nodeMap.get(kind === 'source' ? candidate.target : candidate.source)
        const sortKey = peer
          ? isVerticalEdge
            ? peer.y + peer.height / 2
            : peer.x + peer.width / 2
          : 0
        return { id: candidate.id, sortKey }
      })
      .sort((a, b) => a.sortKey - b.sortKey || a.id.localeCompare(b.id))

    if (siblings.length <= 1) return 0
    const idx = siblings.findIndex((s) => s.id === edge.id)
    if (idx < 0) return 0
    const step = Math.min(14, availableSpan / (siblings.length - 1))
    return Math.round((idx - (siblings.length - 1) / 2) * step)
  }

  const edges: ExecutionFlowEdgeModel[] = draftEdges.flatMap((edge) => {
    const src = nodeMap.get(edge.source)
    const tgt = nodeMap.get(edge.target)
    if (!src || !tgt) return []
    const srcSlotDelta = slotDeltaFor(edge, 'source')
    const tgtSlotDelta = slotDeltaFor(edge, 'target')
    const touchesUnexecuted =
      src.displayStatus === 'NOT_EXECUTED' || tgt.displayStatus === 'NOT_EXECUTED'
    const line = workflowEdgeLineStyle(edge.edgeType)
    return [
      {
        ...edge,
        srcSlotDelta,
        tgtSlotDelta,
        srcPillArcInset: pillArcInset(src, srcSlotDelta, edge.sourceHandle),
        tgtPillArcInset: pillArcInset(tgt, tgtSlotDelta, edge.targetHandle),
        stroke: touchesUnexecuted ? 'var(--color-border-strong)' : line.stroke,
        strokeWidth: touchesUnexecuted ? 1.4 : line.strokeWidth,
        strokeDasharray: touchesUnexecuted ? '4 4' : line.strokeDasharray,
        opacity: touchesUnexecuted ? 0.6 : line.opacity,
        animated: tgt.statusClass === 'running',
      },
    ]
  })

  return { nodes: positionedNodes, edges }
}

/** 依内容纵向跨度给出克制的画布高度：单行线性图紧凑呈现，多分支图自动舒展 */
export function executionCanvasHeight(
  nodes: ReadonlyArray<{ y: number; height: number }>,
  compact = false,
): number {
  const baseMin = compact ? 148 : 240
  if (nodes.length === 0) return baseMin
  let minY = Infinity
  let maxY = -Infinity
  for (const node of nodes) {
    if (node.y < minY) minY = node.y
    if (node.y + node.height > maxY) maxY = node.y + node.height
  }
  const span = Math.max(0, maxY - minY)
  const idealHeight = Math.round(span + (compact ? 92 : 132))
  const cappedHeight = Math.min(460, idealHeight)
  return Math.max(baseMin, cappedHeight)
}
