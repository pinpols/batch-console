import type { DeepReadonly } from 'vue'
import { workflowRunStatusClass } from '@/constants/workflowStatusTheme'
import { executionNodeDisplayStatus } from '@/utils/workflowExecutionGraph'
import type { ExecutionProgressEdge, ExecutionProgressNode } from './executionFlowLayout'

export interface CriticalPathResult {
  /** 位于关键路径上的节点编码集合 */
  nodeCodes: ReadonlySet<string>
  /** 位于关键路径上的边键集合（`${from}->${to}`） */
  edgeKeys: ReadonlySet<string>
  /** 按拓扑顺序排列的关键路径节点编码 */
  orderedNodes: readonly string[]
  /** 关键路径总耗时（毫秒）；无耗时数据时为 0 */
  totalDurationMs: number
  /** 是否基于真实运行耗时计算（false 时回退为最长依赖跳数） */
  hasTimingData: boolean
  /** 各节点独立耗时（毫秒），供关键路径模式下展示单节点耗时徽章 */
  nodeDurationsMs: ReadonlyMap<string, number>
}

export function criticalEdgeKey(from: string, to: string): string {
  return `${from}->${to}`
}

function parseTimestamp(raw?: string | null): number | null {
  if (!raw) return null
  const ms = Date.parse(raw)
  return Number.isFinite(ms) ? ms : null
}

function resolveNodeDurationMs(
  node: DeepReadonly<ExecutionProgressNode>,
  nowMs: number,
): number | null {
  const startedMs = parseTimestamp(node.startedAt)
  if (startedMs === null) return null
  const finishedMs = parseTimestamp(node.finishedAt)
  if (finishedMs !== null) {
    return Math.max(0, finishedMs - startedMs)
  }
  const status = workflowRunStatusClass(executionNodeDisplayStatus(node))
  if (status === 'running') {
    return Math.max(0, nowMs - startedMs)
  }
  return null
}

/**
 * 基于 Kahn 拓扑排序 + DAG 最长路径动态规划计算工作流关键路径：
 * - 存在真实运行耗时（startedAt / finishedAt）时按耗时权重求瓶颈链，同耗时按跳数打破平局；
 * - 无运行耗时（静态定义预览或尚未执行）时按依赖链跳数求最长链路。
 * - 自动忽略自环并在异常环图下安全终止，永不死循环。
 */
export function computeWorkflowCriticalPath(
  rawNodes: readonly DeepReadonly<ExecutionProgressNode>[],
  rawEdges: readonly Readonly<ExecutionProgressEdge>[],
  nowMs: number = Date.now(),
): CriticalPathResult | null {
  if (rawNodes.length === 0) return null

  const codeSet = new Set(rawNodes.map((n) => n.nodeCode))
  const nodeDurationsMs = new Map<string, number>()
  let hasTimingData = false

  for (const node of rawNodes) {
    const duration = resolveNodeDurationMs(node, nowMs)
    if (duration !== null) {
      nodeDurationsMs.set(node.nodeCode, duration)
      hasTimingData = true
    }
  }

  const adj = new Map<string, string[]>()
  const inDegree = new Map<string, number>()
  for (const code of codeSet) {
    adj.set(code, [])
    inDegree.set(code, 0)
  }

  // 去重平行边并过滤自环与悬空端点
  const seenEdge = new Set<string>()
  for (const edge of rawEdges) {
    const { fromNodeCode: from, toNodeCode: to } = edge
    if (from === to || !codeSet.has(from) || !codeSet.has(to)) continue
    const key = criticalEdgeKey(from, to)
    if (seenEdge.has(key)) continue
    seenEdge.add(key)
    adj.get(from)?.push(to)
    inDegree.set(to, (inDegree.get(to) ?? 0) + 1)
  }

  // Kahn 拓扑排序
  const queue: string[] = []
  for (const [code, deg] of inDegree) {
    if (deg === 0) queue.push(code)
  }
  const topoOrder: string[] = []
  let head = 0
  while (head < queue.length) {
    const current = queue[head++]
    topoOrder.push(current)
    const nextList = adj.get(current) ?? []
    for (const next of nextList) {
      const nextDeg = (inDegree.get(next) ?? 0) - 1
      inDegree.set(next, nextDeg)
      if (nextDeg === 0) queue.push(next)
    }
  }

  if (topoOrder.length === 0) return null

  const nodeWeight = (code: string): number => {
    if (hasTimingData) return nodeDurationsMs.get(code) ?? 0
    return 1
  }

  const bestWeight = new Map<string, number>()
  const bestHops = new Map<string, number>()
  const prevNode = new Map<string, string | null>()

  for (const code of topoOrder) {
    bestWeight.set(code, nodeWeight(code))
    bestHops.set(code, 1)
    prevNode.set(code, null)
  }

  for (const u of topoOrder) {
    const uWeight = bestWeight.get(u) ?? 0
    const uHops = bestHops.get(u) ?? 1
    const nextList = adj.get(u) ?? []
    for (const v of nextList) {
      const candWeight = uWeight + nodeWeight(v)
      const candHops = uHops + 1
      const curWeight = bestWeight.get(v) ?? -1
      const curHops = bestHops.get(v) ?? 0
      if (candWeight > curWeight || (candWeight === curWeight && candHops > curHops)) {
        bestWeight.set(v, candWeight)
        bestHops.set(v, candHops)
        prevNode.set(v, u)
      }
    }
  }

  let endCode = topoOrder[0]
  let maxWeight = bestWeight.get(endCode) ?? 0
  let maxHops = bestHops.get(endCode) ?? 1
  for (const code of topoOrder) {
    const w = bestWeight.get(code) ?? 0
    const h = bestHops.get(code) ?? 1
    if (w > maxWeight || (w === maxWeight && h > maxHops)) {
      endCode = code
      maxWeight = w
      maxHops = h
    }
  }

  const reversed: string[] = []
  let cursor: string | null = endCode
  while (cursor !== null) {
    reversed.push(cursor)
    cursor = prevNode.get(cursor) ?? null
  }
  const orderedNodes = reversed.reverse()

  const nodeCodes = new Set(orderedNodes)
  const edgeKeys = new Set<string>()
  for (let i = 0; i < orderedNodes.length - 1; i++) {
    edgeKeys.add(criticalEdgeKey(orderedNodes[i], orderedNodes[i + 1]))
  }

  return {
    nodeCodes,
    edgeKeys,
    orderedNodes,
    totalDurationMs: hasTimingData ? maxWeight : 0,
    hasTimingData,
    nodeDurationsMs,
  }
}

/** 关键路径耗时紧凑格式化（ms / s / m s / h m） */
export function formatCriticalDuration(ms: number): string {
  const safe = Math.max(0, Math.round(ms))
  if (safe < 1000) return `${safe}ms`
  if (safe < 60_000) return `${(safe / 1000).toFixed(1)}s`
  const totalSec = Math.floor(safe / 1000)
  const hours = Math.floor(totalSec / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`
  return `${mins}m ${String(secs).padStart(2, '0')}s`
}
