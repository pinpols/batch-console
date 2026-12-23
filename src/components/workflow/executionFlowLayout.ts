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

/** 保持与设计器一致的形状比例（胶囊 / 网关 / 卡片），为运行态状态与分区摘要留足呼吸空间 */
export function executionNodeSize(type: ExecutionNormalizedNodeType): {
  width: number
  height: number
} {
  if (type === 'START' || type === 'END') return { width: 152, height: 46 }
  if (type === 'GATEWAY') return { width: 196, height: 66 }
  return { width: 224, height: 74 }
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

export function buildExecutionFlowGraph(
  rawNodes: readonly DeepReadonly<ExecutionProgressNode>[],
  rawEdges: readonly Readonly<ExecutionProgressEdge>[],
  direction: ExecutionFlowDirection = 'LR',
): { nodes: ExecutionFlowNodeModel[]; edges: ExecutionFlowEdgeModel[] } {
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

  const g = new dagre.graphlib.Graph()
  g.setGraph({
    rankdir: direction,
    nodesep: 68,
    edgesep: 56,
    ranksep: 96,
    marginx: 40,
    marginy: 40,
    ranker: 'network-simplex',
  })
  g.setDefaultEdgeLabel(() => ({}))

  for (const node of rawNodes) {
    const normalizedType = normalizeExecutionNodeType(node.nodeType)
    const size = executionNodeSize(normalizedType)
    g.setNode(node.nodeCode, { width: size.width, height: size.height })
  }
  for (const edge of validEdges) {
    g.setEdge(edge.fromNodeCode, edge.toNodeCode)
  }
  dagre.layout(g)

  const positionedNodes: ExecutionFlowNodeModel[] = rawNodes.map((node) => {
    const normalizedType = normalizeExecutionNodeType(node.nodeType)
    const size = executionNodeSize(normalizedType)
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
    const line = workflowEdgeLineStyle(edge.edgeType)
    return [
      {
        ...edge,
        srcSlotDelta,
        tgtSlotDelta,
        srcPillArcInset: pillArcInset(src, srcSlotDelta, edge.sourceHandle),
        tgtPillArcInset: pillArcInset(tgt, tgtSlotDelta, edge.targetHandle),
        stroke: line.stroke,
        strokeWidth: line.strokeWidth,
        strokeDasharray: line.strokeDasharray,
        opacity: line.opacity,
        animated: tgt.statusClass === 'running',
      },
    ]
  })

  return { nodes: positionedNodes, edges }
}

/** 依内容纵向跨度给出克制的画布高度：单行线性图紧凑呈现，多分支图自动舒展 */
export function executionCanvasHeight(nodes: ReadonlyArray<{ y: number; height: number }>): number {
  if (nodes.length === 0) return 240
  let minY = Infinity
  let maxY = -Infinity
  for (const node of nodes) {
    if (node.y < minY) minY = node.y
    if (node.y + node.height > maxY) maxY = node.y + node.height
  }
  const span = Math.max(0, maxY - minY)
  const idealHeight = Math.round(span + 132)
  const cappedHeight = Math.min(460, idealHeight)
  return Math.max(240, cappedHeight)
}
