/**
 * 设计器图模型到 WorkflowDefinitionSaveRequest 的无损映射。
 *
 * 后端 full update 会在一个事务中删除并重写所有节点与边；因此这里必须显式回传
 * 所有持久化语义字段，不能只保留画布当前展示的 job/pipeline/条件信息。
 */

import { parseJsonSafe } from '@/utils/safeJson'
import type { WorkflowDefinitionJson } from '../types'

type WorkflowNode = WorkflowDefinitionJson['nodes'][number]
type WorkflowEdge = WorkflowDefinitionJson['edges'][number]

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

function optionalInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined
}

function optionalBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function parseNodeParamsObject(rawNodeParams: unknown): Record<string, unknown> {
  if (typeof rawNodeParams !== 'string' || rawNodeParams.trim() === '') return {}
  try {
    const parsed = parseJsonSafe(rawNodeParams)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    // 非 JSON 文本忽略解析，由顶层字段保底
  }
  return {}
}

function countEnabledIncoming(edges: WorkflowEdge[] | undefined): Map<string, number> {
  const counts = new Map<string, number>()
  if (!edges) return counts
  for (const edge of edges) {
    const raw = edge as Record<string, unknown>
    if (raw.enabled === false) continue
    counts.set(edge.targetNodeCode, (counts.get(edge.targetNodeCode) ?? 0) + 1)
  }
  return counts
}

export function toWorkflowSaveNodes(nodes: WorkflowNode[], edges?: WorkflowEdge[]) {
  const incomingCounts = countEnabledIncoming(edges)
  return nodes.map((node) => {
    const raw = node as Record<string, unknown>
    const nestedParams = parseNodeParamsObject(raw.nodeParams)
    const entries = Object.entries(raw).filter(
      ([key, value]) =>
        key !== 'pipelineCode' &&
        key !== 'relatedPipelineCode' &&
        key !== 'nodeParams' &&
        value !== undefined,
    )
    const params: Record<string, unknown> = {
      ...nestedParams,
      ...Object.fromEntries(entries),
    }
    const normalizedType = String(node.nodeType ?? '').toUpperCase()
    const rawJoinMode = optionalString(params.joinMode)
    const activeIncoming = incomingCounts.get(node.nodeCode) ?? 0
    const isNonJoinNode =
      normalizedType !== 'GATEWAY' || (edges !== undefined && activeIncoming < 2)
    if (isNonJoinNode) {
      delete params.joinMode
      delete params.joinThreshold
    } else if (rawJoinMode) {
      params.joinMode = rawJoinMode.trim().toUpperCase()
      if (params.joinMode !== 'N_OF') {
        delete params.joinThreshold
      }
    } else if (activeIncoming >= 2) {
      // 汇聚网关缺失 joinMode 时显式序列化默认 ALL，避免后端校验器拒绝
      params.joinMode = 'ALL'
      delete params.joinThreshold
    }
    const nodeParams = JSON.stringify(params)
    return {
      nodeCode: node.nodeCode,
      nodeName: node.nodeName ?? node.nodeCode,
      nodeType: node.nodeType,
      relatedJobCode: optionalString(raw.jobCode) ?? optionalString(raw.relatedJobCode),
      workerGroup: optionalString(raw.workerGroup),
      windowCode: optionalString(raw.windowCode),
      nodeOrder: optionalInteger(raw.nodeOrder),
      retryPolicy: optionalString(raw.retryPolicy),
      retryMaxCount: optionalInteger(raw.maxRetries) ?? optionalInteger(raw.retryMaxCount),
      timeoutSeconds: optionalInteger(raw.timeoutSeconds),
      nodeParams,
      crossDayDependencies: optionalString(raw.crossDayDependencies),
      crossDayDependencyTimeoutSeconds: optionalInteger(raw.crossDayDependencyTimeoutSeconds),
      enabled: optionalBoolean(raw.enabled),
    }
  })
}

export function toWorkflowSaveEdges(edges: WorkflowEdge[]) {
  return edges.map((edge) => {
    const raw = edge as Record<string, unknown>
    const edgeType = (optionalString(raw.edgeType) ?? 'SUCCESS').toUpperCase()
    const conditionExpr =
      edgeType === 'CONDITION' && typeof edge.label === 'string' && edge.label.trim() !== ''
        ? edge.label
        : undefined
    return {
      fromNodeCode: edge.sourceNodeCode,
      toNodeCode: edge.targetNodeCode,
      edgeType,
      conditionExpr,
      enabled: optionalBoolean(raw.enabled),
    }
  })
}
