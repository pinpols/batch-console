/**
 * 客户端 DAG 校验器（与 WF-END-0102 单入口、单出口与显式分叉汇聚契约对齐）。
 *
 * 规则:
 *  R1 必须恰好 1 个 START（enabled 必须为 true，有效入度=0，有效出度=1）
 *  R2 必须恰好 1 个 END（enabled 必须为 true，有效入度=1，有效出度=0）
 *  R3 至少包含 1 个启用的可执行节点（JOB / WAIT / 历史存量 TASK）
 *  R4 生效子图一致性：enabled 边禁止连接 disabled 节点；所有度数与可达性基于有效子图计算
 *  R5 节点编码唯一性、边端点引用（无悬空边）
 *  R6 无环（DFS 三色 GRAY 命中即环）
 *  R7 正反向双向可达性：所有启用节点必须从唯一 START 可达，且能反向到达唯一 END
 *  R8 业务节点（JOB / WAIT / TASK）有效入度=1、有效出度≥1，禁止隐式汇聚，禁止配置 joinMode/joinThreshold
 *  R9 GATEWAY 严格二选一：分叉（入=1, 出≥2，禁配 joinMode/joinThreshold）或汇聚（入≥2, 出=1，必填 joinMode=ALL/ANY/N_OF，N_OF 要求 1≤joinThreshold≤入度）；禁止混合网关（入≥2 且 出≥2）和空转网关（入=1 且 出=1）
 *  R10 JOB.attrs.jobCode 必填；START/END 禁止配置 joinMode/joinThreshold
 *  R11 CONDITION 边必须配置非空 conditionExpr 且禁止 `${...}` 模板包裹；非 CONDITION 边禁止携带非空 conditionExpr
 *
 * 返回 `ValidationError[]`,每条含 `{ nodeId, edgeId, field, messageKey, args }`,
 * UI 层 t(messageKey, args) 渲染中/英文。
 */

import type { DesignerEdge, DesignerNode, DesignerSnapshot } from '../types'

export interface ValidationError {
  /** 命中节点 id;若是图级错误(如缺 START)留空 */
  nodeId?: string
  /** 命中连线 id;用于画布高亮和定位 */
  edgeId?: string
  /** 命中字段(JOB 表单的 jobCode 等);图级错误留空 */
  field?: string
  /** i18n key,如 `workflowDesignerMvp.validation.missingStart` */
  messageKey: string
  /** vue-i18n 参数,如 { count: 2 } */
  args?: Record<string, unknown>
}

const NS = 'workflowDesignerMvp.validation.'
const EXECUTABLE_NODE_TYPES = new Set(['JOB', 'WAIT', 'TASK'])
const VALID_JOIN_MODES = new Set(['ALL', 'ANY', 'N_OF'])

export function usesConditionTemplateWrapper(expression: string): boolean {
  const normalizedExpression = expression.trim()
  return /^\$\{[\s\S]*\}$/.test(normalizedExpression)
}

function isNodeEnabled(node: DesignerNode): boolean {
  return node.attrs?.enabled !== false
}

function isEdgeEnabled(edge: DesignerEdge): boolean {
  return edge.attrs?.enabled !== false
}

function hasExplicitJoinConfig(attrs: Record<string, unknown>): {
  hasJoinMode: boolean
  hasJoinThreshold: boolean
} {
  const rawMode = attrs.joinMode
  const hasJoinMode = rawMode !== undefined && rawMode !== null && String(rawMode).trim() !== ''
  const rawThreshold = attrs.joinThreshold
  const hasJoinThreshold =
    rawThreshold !== undefined && rawThreshold !== null && String(rawThreshold).trim() !== ''
  return { hasJoinMode, hasJoinThreshold }
}

function collectReachable(startIds: string[], adj: Map<string, string[]>): Set<string> {
  const reachable = new Set<string>(startIds)
  const stack = [...startIds]
  while (stack.length > 0) {
    const cur = stack.pop()
    if (cur === undefined) break
    for (const next of adj.get(cur) ?? []) {
      if (!reachable.has(next)) {
        reachable.add(next)
        stack.push(next)
      }
    }
  }
  return reachable
}

function validateEdges(
  edges: DesignerEdge[],
  idToNode: Map<string, DesignerNode>,
  outAdj: Map<string, string[]>,
  inAdj: Map<string, string[]>,
  inDegree: Map<string, number>,
  outDegree: Map<string, number>,
  errors: ValidationError[],
) {
  for (const e of edges) {
    if (typeof e.label === 'string' && Array.from(e.label).length > 1024) {
      errors.push({ edgeId: e.id, field: 'conditionExpr', messageKey: NS + 'conditionExprTooLong' })
    }
    const srcNode = idToNode.get(e.source)
    const tgtNode = idToNode.get(e.target)
    // 边端点引用校验:source/target 指向不存在的节点 → 报错
    if (!srcNode || !tgtNode) {
      errors.push({
        edgeId: e.id,
        messageKey: NS + 'danglingEdge',
        args: { source: e.source, target: e.target },
      })
      continue
    }
    const rawEdgeType = String(e.attrs?.edgeType ?? 'SUCCESS')
    const edgeType = rawEdgeType.toUpperCase()
    const trimmedLabel = e.label?.trim() ?? ''
    if (edgeType === 'CONDITION') {
      if (!trimmedLabel) {
        errors.push({
          edgeId: e.id,
          field: 'conditionExpr',
          messageKey: NS + 'conditionExprRequired',
          args: { source: e.source, target: e.target },
        })
      } else if (usesConditionTemplateWrapper(trimmedLabel)) {
        errors.push({
          edgeId: e.id,
          field: 'conditionExpr',
          messageKey: NS + 'conditionExprTemplateWrapper',
        })
      }
    } else if (trimmedLabel !== '') {
      errors.push({
        edgeId: e.id,
        field: 'conditionExpr',
        messageKey: NS + 'nonConditionEdgeExprForbidden',
        args: { source: e.source, target: e.target, edgeType },
      })
    }

    if (!isEdgeEnabled(e)) continue

    if (!isNodeEnabled(srcNode) || !isNodeEnabled(tgtNode)) {
      errors.push({
        edgeId: e.id,
        messageKey: NS + 'enabledEdgeDisabledNode',
        args: { source: e.source, target: e.target },
      })
      continue
    }

    outAdj.get(e.source)?.push(e.target)
    inAdj.get(e.target)?.push(e.source)
    outDegree.set(e.source, (outDegree.get(e.source) ?? 0) + 1)
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1)
  }
}

function detectCycles(
  enabledNodes: DesignerNode[],
  outAdj: Map<string, string[]>,
  errors: ValidationError[],
) {
  const color = new Map<string, number>()
  for (const n of enabledNodes) color.set(n.id, 0)
  const cycleNodes = new Set<string>()
  function dfs(u: string): boolean {
    color.set(u, 1)
    for (const v of outAdj.get(u) ?? []) {
      const c = color.get(v) ?? 0
      if (c === 1) {
        cycleNodes.add(u)
        cycleNodes.add(v)
        return true
      }
      if (c === 0 && dfs(v)) {
        cycleNodes.add(u)
        return true
      }
    }
    color.set(u, 2)
    return false
  }
  let hasCycle = false
  for (const n of enabledNodes) {
    if ((color.get(n.id) ?? 0) === 0 && dfs(n.id)) {
      hasCycle = true
    }
  }
  if (hasCycle) {
    errors.push({ messageKey: NS + 'cycle' })
    for (const id of cycleNodes) {
      errors.push({ nodeId: id, messageKey: NS + 'cycleNode' })
    }
  }
}

function validateGatewayNode(
  node: DesignerNode,
  attrs: Record<string, unknown>,
  nIn: number,
  nOut: number,
  errors: ValidationError[],
) {
  const { hasJoinMode, hasJoinThreshold } = hasExplicitJoinConfig(attrs)
  const isFork = nIn === 1 && nOut >= 2
  const isJoin = nIn >= 2 && nOut === 1
  const isHybrid = nIn >= 2 && nOut >= 2
  const isPassThrough = nIn === 1 && nOut === 1

  if (isHybrid) {
    errors.push({
      nodeId: node.id,
      messageKey: NS + 'gatewayHybridNotAllowed',
      args: { inCount: nIn, outCount: nOut },
    })
  } else if (isPassThrough) {
    errors.push({
      nodeId: node.id,
      messageKey: NS + 'gatewayPassThroughNotAllowed',
    })
  } else if (!isFork && !isJoin) {
    if (nOut === 0) {
      errors.push({ nodeId: node.id, messageKey: NS + 'noOutEdge' })
    }
    if (nIn === 0) {
      errors.push({
        nodeId: node.id,
        messageKey: NS + 'gatewayInvalidDegree',
        args: { inCount: nIn, outCount: nOut },
      })
    }
  }

  if (isFork) {
    if (hasJoinMode || hasJoinThreshold) {
      errors.push({
        nodeId: node.id,
        field: hasJoinMode ? 'joinMode' : 'joinThreshold',
        messageKey: NS + 'forkGatewayJoinModeForbidden',
      })
    }
    return
  }

  if (isJoin) {
    const rawJoinMode = String(attrs.joinMode ?? '')
    const joinMode = rawJoinMode.trim().toUpperCase()
    if (!VALID_JOIN_MODES.has(joinMode)) {
      errors.push({
        nodeId: node.id,
        field: 'joinMode',
        messageKey: NS + 'joinModeRequired',
      })
      return
    }
    if (joinMode === 'N_OF') {
      const rawThreshold = attrs.joinThreshold
      const threshold = typeof rawThreshold === 'number' ? rawThreshold : Number.NaN
      if (!Number.isInteger(threshold) || threshold < 1 || threshold > nIn) {
        errors.push({
          nodeId: node.id,
          field: 'joinThreshold',
          messageKey: NS + 'joinThresholdRange',
          args: { count: nIn },
        })
      }
    }
  }
}

export function validateDag(snapshot: DesignerSnapshot): ValidationError[] {
  const errors: ValidationError[] = []
  const { nodes, edges } = snapshot

  const idToNode = new Map<string, DesignerNode>()
  const seenCodes = new Set<string>()
  const outAdj = new Map<string, string[]>()
  const inAdj = new Map<string, string[]>()
  const inDegree = new Map<string, number>()
  const outDegree = new Map<string, number>()

  for (const n of nodes) {
    if (seenCodes.has(n.nodeCode)) {
      errors.push({
        nodeId: n.id,
        messageKey: NS + 'duplicateNodeCode',
        args: { code: n.nodeCode },
      })
    } else {
      seenCodes.add(n.nodeCode)
    }
    idToNode.set(n.id, n)
    outAdj.set(n.id, [])
    inAdj.set(n.id, [])
    inDegree.set(n.id, 0)
    outDegree.set(n.id, 0)
    if (typeof n.nodeName === 'string' && Array.from(n.nodeName).length > 256) {
      errors.push({ nodeId: n.id, field: 'nodeName', messageKey: NS + 'nodeNameTooLong' })
    }
  }

  validateEdges(edges, idToNode, outAdj, inAdj, inDegree, outDegree, errors)

  // R1 / R2 起止边界数量与启用校验（禁用多余边界不能绕过数量检查）
  const starts = nodes.filter((n) => n.nodeType === 'START')
  const ends = nodes.filter((n) => n.nodeType === 'END')
  if (starts.length === 0) {
    errors.push({ messageKey: NS + 'missingStart' })
  } else if (starts.length > 1) {
    errors.push({ messageKey: NS + 'multipleStart', args: { count: starts.length } })
    for (const s of starts) errors.push({ nodeId: s.id, messageKey: NS + 'extraStart' })
  }
  if (ends.length === 0) {
    errors.push({ messageKey: NS + 'missingEnd' })
  } else if (ends.length > 1) {
    errors.push({ messageKey: NS + 'multipleEnd', args: { count: ends.length } })
    for (const endNode of ends) errors.push({ nodeId: endNode.id, messageKey: NS + 'extraEnd' })
  }

  for (const boundary of [...starts, ...ends]) {
    if (!isNodeEnabled(boundary)) {
      errors.push({
        nodeId: boundary.id,
        messageKey: NS + 'boundaryNodeDisabled',
        args: { type: boundary.nodeType },
      })
    }
  }

  const enabledNodes = nodes.filter(isNodeEnabled)

  // R3 至少包含 1 个启用的可执行业务节点
  const enabledExecutableCount = enabledNodes.filter((n) =>
    EXECUTABLE_NODE_TYPES.has(n.nodeType),
  ).length
  if (enabledExecutableCount < 1) {
    errors.push({ messageKey: NS + 'missingExecutableNode' })
  }

  // R6 环检测
  detectCycles(enabledNodes, outAdj, errors)

  // R7 正反向双向可达性：正向从唯一启用 START 遍历；反向从全部启用 END 遍历（存量多 END 图亦高亮死路）
  const soleEnabledStart = starts.length === 1 && isNodeEnabled(starts[0]) ? starts[0] : undefined
  if (soleEnabledStart && enabledNodes.length > 1) {
    const reachable = collectReachable([soleEnabledStart.id], outAdj)
    for (const n of enabledNodes) {
      if (!reachable.has(n.id)) {
        errors.push({ nodeId: n.id, messageKey: NS + 'unreachable' })
      }
    }
  }

  const enabledEndIds = ends.filter(isNodeEnabled).map((endNode) => endNode.id)
  if (enabledEndIds.length > 0 && enabledNodes.length > 1) {
    const canReachEnd = collectReachable(enabledEndIds, inAdj)
    for (const n of enabledNodes) {
      if (!canReachEnd.has(n.id)) {
        errors.push({ nodeId: n.id, messageKey: NS + 'cannotReachEnd' })
      }
    }
  }

  // R8 / R9 / R10 启用节点的度数、角色与字段校验
  for (const n of enabledNodes) {
    const attrs = (n.attrs ?? {}) as Record<string, unknown>
    const nIn = inDegree.get(n.id) ?? 0
    const nOut = outDegree.get(n.id) ?? 0

    if (n.nodeType === 'START') {
      if (nIn > 0) {
        errors.push({ nodeId: n.id, messageKey: NS + 'startInDegree', args: { count: nIn } })
      }
      if (nOut === 0) {
        errors.push({ nodeId: n.id, messageKey: NS + 'noOutEdge' })
      } else if (nOut > 1) {
        errors.push({ nodeId: n.id, messageKey: NS + 'startOutDegree', args: { count: nOut } })
      }
      const { hasJoinMode, hasJoinThreshold } = hasExplicitJoinConfig(attrs)
      if (hasJoinMode || hasJoinThreshold) {
        errors.push({
          nodeId: n.id,
          field: hasJoinMode ? 'joinMode' : 'joinThreshold',
          messageKey: NS + 'joinModeNotAllowed',
        })
      }
      continue
    }

    if (n.nodeType === 'END') {
      if (nOut > 0) {
        errors.push({ nodeId: n.id, messageKey: NS + 'endOutDegree', args: { count: nOut } })
      }
      if (nIn !== 1) {
        errors.push({ nodeId: n.id, messageKey: NS + 'endInDegree', args: { count: nIn } })
      }
      const { hasJoinMode, hasJoinThreshold } = hasExplicitJoinConfig(attrs)
      if (hasJoinMode || hasJoinThreshold) {
        errors.push({
          nodeId: n.id,
          field: hasJoinMode ? 'joinMode' : 'joinThreshold',
          messageKey: NS + 'joinModeNotAllowed',
        })
      }
      continue
    }

    if (n.nodeType === 'GATEWAY') {
      validateGatewayNode(n, attrs, nIn, nOut, errors)
      continue
    }

    // 业务节点：JOB / WAIT / 历史 TASK
    if (nIn === 0) {
      errors.push({
        nodeId: n.id,
        messageKey: NS + 'nodeInDegree',
        args: { count: nIn },
      })
    } else if (nIn > 1) {
      errors.push({
        nodeId: n.id,
        messageKey: NS + 'implicitJoinNotAllowed',
        args: { count: nIn },
      })
    }
    if (nOut < 1) {
      errors.push({ nodeId: n.id, messageKey: NS + 'noOutEdge' })
    }
    const { hasJoinMode, hasJoinThreshold } = hasExplicitJoinConfig(attrs)
    if (hasJoinMode || hasJoinThreshold) {
      errors.push({
        nodeId: n.id,
        field: hasJoinMode ? 'joinMode' : 'joinThreshold',
        messageKey: NS + 'joinModeNotAllowed',
      })
    }
    if (n.nodeType === 'JOB') {
      const rawJobCode = attrs.jobCode ? String(attrs.jobCode) : ''
      if (!rawJobCode.trim()) {
        errors.push({ nodeId: n.id, field: 'jobCode', messageKey: NS + 'jobCodeRequired' })
      }
    }
  }

  return errors
}
