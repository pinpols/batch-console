import dagre from 'dagre'
import type { InjectionKey } from 'vue'
import type { DesignerEdge, DesignerNode } from '../types'
import { designerNodeSize } from './nodePlacement'

export type FlowHandleSide = 'top' | 'right' | 'bottom' | 'left'

export interface FlowQuickActions {
  openNodeAppend: (nodeId: string, ev: MouseEvent) => void
  openEdgeInsert: (edgeId: string, ev: MouseEvent) => void
  deleteEdge: (edgeId: string, ev: MouseEvent) => void
  deleteNode: (nodeId: string, ev: MouseEvent) => void
  getLayoutDirection: () => 'LR' | 'TB'
}

export const FLOW_QUICK_ACTIONS_KEY: InjectionKey<FlowQuickActions> = Symbol('flowQuickActions')

/**
 * 按当前布局方向与源/目标节点相对位置选择最顺手的四向接口：
 * - TB 纵向布局：只要目标在下方就优先走 bottom -> top，不再绕到节点左右侧产生折返；
 * - LR 横向布局：只要目标在右侧就优先走 right -> left，垂直堆叠时自动切 bottom/top。
 */
export function smartEdgeHandles(
  src: Pick<DesignerNode, 'x' | 'y' | 'nodeType'>,
  tgt: Pick<DesignerNode, 'x' | 'y' | 'nodeType'>,
  direction: 'LR' | 'TB' = 'LR',
): { sourceHandle: FlowHandleSide; targetHandle: FlowHandleSide } {
  const sSize = designerNodeSize(src.nodeType)
  const tSize = designerNodeSize(tgt.nodeType)
  const dx = tgt.x + tSize.width / 2 - (src.x + sSize.width / 2)
  const dy = tgt.y + tSize.height / 2 - (src.y + sSize.height / 2)

  if (direction === 'TB') {
    if (dy > 24) return { sourceHandle: 'bottom', targetHandle: 'top' }
    if (dy < -24) return { sourceHandle: 'top', targetHandle: 'bottom' }
    if (dx >= 0) return { sourceHandle: 'right', targetHandle: 'left' }
    return {
      sourceHandle: src.nodeType === 'START' ? 'bottom' : 'left',
      targetHandle: tgt.nodeType === 'END' ? 'top' : 'right',
    }
  }

  if (dx > 24) return { sourceHandle: 'right', targetHandle: 'left' }
  if (dx < -24 && Math.abs(dx) >= Math.abs(dy)) {
    return {
      sourceHandle: src.nodeType === 'START' ? 'bottom' : 'left',
      targetHandle: tgt.nodeType === 'END' ? 'top' : 'right',
    }
  }
  if (dy >= 0) return { sourceHandle: 'bottom', targetHandle: 'top' }
  return { sourceHandle: 'top', targetHandle: 'bottom' }
}

/** 用 dagre 将任意凌乱的画布一键整理成层次清晰、无交叉的线性树坐标。 */
export function computeDagreTreeLayout(
  nodes: DesignerNode[],
  edges: DesignerEdge[],
  direction: 'LR' | 'TB',
): Array<{ id: string; x: number; y: number }> {
  const g = new dagre.graphlib.Graph()
  // 统一整理为层次清晰的线性树：留足同层节点间距与跨层连线通道(edgesep)，避免跨层边压过兄弟节点边框
  g.setGraph({
    rankdir: direction,
    nodesep: 76,
    edgesep: 64,
    ranksep: 104,
    marginx: 48,
    marginy: 48,
    ranker: 'network-simplex',
  })
  g.setDefaultEdgeLabel(() => ({}))
  for (const n of nodes) {
    const { width, height } = designerNodeSize(n.nodeType)
    g.setNode(n.id, { width, height })
  }
  for (const e of edges) {
    g.setEdge(e.source, e.target)
  }
  dagre.layout(g)
  return nodes
    .map((node) => {
      const layoutNode = g.node(node.id)
      if (!layoutNode) return null
      return {
        id: node.id,
        x: Math.round(layoutNode.x - layoutNode.width / 2),
        y: Math.round(layoutNode.y - layoutNode.height / 2),
      }
    })
    .filter((item): item is { id: string; x: number; y: number } => item !== null)
}

/**
 * 判断新增一条普通依赖 (source -> target) 后，是否构成传递冗余边：
 * 1) 已有其他路径可从 source 到达 target；或
 * 2) 新增后令某条已有直连边 (u -> v) 可经由 (source -> target) 绕行到达。
 * 仅用于连线时的轻量提醒，不阻断用户先连线再改 FAILURE/CONDITION 分支。
 */
export function isTransitivelyRedundantEdge(
  edges: DesignerEdge[],
  source: string,
  target: string,
): boolean {
  const isSuccessEdge = (e: DesignerEdge) =>
    e.attrs?.enabled !== false && String(e.attrs?.edgeType ?? 'SUCCESS').toUpperCase() === 'SUCCESS'
  const adj = new Map<string, string[]>()
  for (const e of edges) {
    if (!isSuccessEdge(e)) continue
    const list = adj.get(e.source) ?? []
    list.push(e.target)
    adj.set(e.source, list)
  }
  const canReach = (from: string, to: string, skip?: { s: string; t: string }): boolean => {
    const visited = new Set<string>()
    const stack = [from]
    while (stack.length > 0) {
      const cur = stack.pop()
      if (cur === undefined) break
      for (const next of adj.get(cur) ?? []) {
        if (skip && cur === skip.s && next === skip.t) continue
        if (next === to) return true
        if (!visited.has(next)) {
          visited.add(next)
          stack.push(next)
        }
      }
    }
    return false
  }
  // 情况 1：source 原本就能经由其他路径到达 target（新边本身就是冗余捷径）
  if (canReach(source, target)) return true
  // 情况 2：只检查“原本不冗余、但加入 source -> target 后才变成可绕行”的已有边，避免被图上历史冗余边误伤
  const canReachOrSame = (from: string, to: string, skip: { s: string; t: string }) =>
    from === to || canReach(from, to, skip)
  return edges.some((e) => {
    if (!isSuccessEdge(e)) return false
    const skip = { s: e.source, t: e.target }
    if (canReach(e.source, e.target, skip)) return false
    return canReachOrSame(e.source, source, skip) && canReachOrSame(target, e.target, skip)
  })
}
