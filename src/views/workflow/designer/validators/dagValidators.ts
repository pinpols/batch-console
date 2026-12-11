/**
 * 客户端 DAG 校验器(MVP 阶段)。
 *
 * 规则:
 *  R1 必须恰好 1 个 START
 *  R2 必须 ≥ 1 个 END
 *  R3 无孤立节点(每个节点必须从 START 可达,DFS 正向)
 *  R4 无环(DFS 三色 GRAY 命中即环)
 *  R5 GATEWAY 汇聚节点允许单出边;分支语义由出边类型决定
 *  R6 JOB.attrs.jobCode 必填
 *  R8 入度 ≥ 2 的 GATEWAY 必须配置 joinMode(ALL/ANY/N_OF)；其他有入边节点可省略，显式配置时须合法
 *     入度 ≥ 2 且模式为 N_OF 时，阈值须为 1 至入度之间的整数
 *  R9 START 入度 = 0(START 不应有入边)
 *  R10 END 出度 = 0(END 不应有出边)
 *  R11 非 END 节点出度 ≥ 1(除 END 外都要有出边,START 也要)
 *  R12 边引用异常:edge.source/target 指向不存在的节点 → 报错
 *  R14 CONDITION 边必须配置非空 conditionExpr(与 BE EDGE_CONDITION_MISSING_EXPR 一致)
 *  R15 CONDITION 表达式不接受 `${...}` 模板包裹(运行时 DSL 直接解析字段路径)
 *
 * 返回 `ValidationError[]`,每条含 `{ nodeId, field, messageKey, args }`,
 * UI 层 t(messageKey, args) 渲染中/英文。
 *
 * 与 BE ADR-025 的关系:BE validators 是兜底权威(更严格);FE 仅做即时反馈以减少
 * 网络往返,允许略宽松(BE 拒绝则保存接口报错)。BE/FE 规则交叉见
 * file-batch-system/docs/design/workflow-dag-designer.md §6。
 */

import type { DesignerSnapshot } from '../types'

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

export function usesConditionTemplateWrapper(expression: string): boolean {
  const normalizedExpression = expression.trim()
  return /^\$\{[\s\S]*\}$/.test(normalizedExpression)
}

export function validateDag(snapshot: DesignerSnapshot): ValidationError[] {
  const errors: ValidationError[] = []
  const { nodes, edges } = snapshot

  // 索引
  const idToNode = new Map(nodes.map((n) => [n.id, n] as const))
  const outAdj = new Map<string, string[]>()
  const inDegree = new Map<string, number>()
  const outDegree = new Map<string, number>()
  for (const n of nodes) {
    outAdj.set(n.id, [])
    inDegree.set(n.id, 0)
    outDegree.set(n.id, 0)
    if (typeof n.nodeName === 'string' && Array.from(n.nodeName).length > 256) {
      errors.push({ nodeId: n.id, field: 'nodeName', messageKey: NS + 'nodeNameTooLong' })
    }
  }
  for (const e of edges) {
    if (typeof e.label === 'string' && Array.from(e.label).length > 1024) {
      errors.push({ edgeId: e.id, field: 'conditionExpr', messageKey: NS + 'conditionExprTooLong' })
    }
    const srcExists = idToNode.has(e.source)
    const tgtExists = idToNode.has(e.target)
    // R12 边引用异常:source/target 指向不存在的节点 → 报错(不再静默过滤)
    if (!srcExists || !tgtExists) {
      errors.push({
        edgeId: e.id,
        messageKey: NS + 'danglingEdge',
        args: { source: e.source, target: e.target },
      })
      continue
    }
    const rawEdgeType = String(e.attrs?.edgeType ?? 'SUCCESS')
    const edgeType = rawEdgeType.toUpperCase()
    if (edgeType === 'CONDITION') {
      if (!e.label?.trim()) {
        errors.push({
          edgeId: e.id,
          field: 'conditionExpr',
          messageKey: NS + 'conditionExprRequired',
          args: { source: e.source, target: e.target },
        })
      } else if (usesConditionTemplateWrapper(e.label)) {
        errors.push({
          edgeId: e.id,
          field: 'conditionExpr',
          messageKey: NS + 'conditionExprTemplateWrapper',
        })
      }
    }
    outAdj.get(e.source)?.push(e.target)
    outDegree.set(e.source, (outDegree.get(e.source) ?? 0) + 1)
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1)
  }

  // R1 / R2 起点终点计数
  const starts = nodes.filter((n) => n.nodeType === 'START')
  const ends = nodes.filter((n) => n.nodeType === 'END')
  if (starts.length === 0) {
    errors.push({ messageKey: NS + 'missingStart' })
  } else if (starts.length > 1) {
    errors.push({ messageKey: NS + 'multipleStart', args: { count: starts.length } })
    // 把多余的 START 都标红
    for (const s of starts) errors.push({ nodeId: s.id, messageKey: NS + 'extraStart' })
  }
  if (ends.length === 0) {
    errors.push({ messageKey: NS + 'missingEnd' })
  }

  // R3 孤立节点:仅当 START 唯一时做可达性
  const soleStart = starts.length === 1 ? starts[0] : undefined
  if (soleStart && nodes.length > 1) {
    const root = soleStart.id
    const reachable = new Set<string>([root])
    const stack = [root]
    while (stack.length) {
      const cur = stack.pop()
      if (cur === undefined) break
      for (const next of outAdj.get(cur) ?? []) {
        if (!reachable.has(next)) {
          reachable.add(next)
          stack.push(next)
        }
      }
    }
    for (const n of nodes) {
      if (!reachable.has(n.id)) {
        errors.push({ nodeId: n.id, messageKey: NS + 'unreachable' })
      }
    }
  }

  // R4 环检测(DFS 三色:WHITE=0 / GRAY=1 / BLACK=2)
  const color = new Map<string, number>()
  for (const n of nodes) color.set(n.id, 0)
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
  for (const n of nodes) {
    if ((color.get(n.id) ?? 0) === 0) {
      if (dfs(n.id)) {
        hasCycle = true
      }
    }
  }
  if (hasCycle) {
    errors.push({ messageKey: NS + 'cycle' })
    for (const id of cycleNodes) {
      errors.push({ nodeId: id, messageKey: NS + 'cycleNode' })
    }
  }

  // R5/R6/R7/R8/R9/R10/R11/R13 节点字段与度数
  for (const n of nodes) {
    const attrs = (n.attrs ?? {}) as Record<string, unknown>
    const nIn = inDegree.get(n.id) ?? 0
    const nOut = outDegree.get(n.id) ?? 0
    // R9 START 入度 = 0
    if (n.nodeType === 'START' && nIn > 0) {
      errors.push({ nodeId: n.id, messageKey: NS + 'startInDegree', args: { count: nIn } })
    }
    // R10 END 出度 = 0
    if (n.nodeType === 'END' && nOut > 0) {
      errors.push({ nodeId: n.id, messageKey: NS + 'endOutDegree', args: { count: nOut } })
    }
    // R11 非 END 节点都必须有出边；汇聚 GATEWAY 的单出边是合法拓扑。
    if (n.nodeType !== 'END' && nOut < 1) {
      errors.push({ nodeId: n.id, messageKey: NS + 'noOutEdge' })
    }
    const incoming = inDegree.get(n.id) ?? 0
    if (incoming > 0) {
      const rawJoinMode = String(attrs.joinMode ?? '')
      const joinMode = rawJoinMode.trim().toUpperCase()
      const joinModeRequired = n.nodeType === 'GATEWAY' && incoming >= 2
      if ((joinModeRequired || joinMode) && !['ALL', 'ANY', 'N_OF'].includes(joinMode)) {
        errors.push({
          nodeId: n.id,
          field: 'joinMode',
          messageKey: NS + 'joinModeRequired',
        })
      }
      if (incoming >= 2 && joinMode === 'N_OF') {
        const rawThreshold = attrs.joinThreshold
        const validThresholdType =
          typeof rawThreshold === 'number' ||
          (n.nodeType !== 'GATEWAY' &&
            typeof rawThreshold === 'string' &&
            /^[+-]?\d+$/.test(rawThreshold))
        const threshold = Number(rawThreshold)
        if (
          !validThresholdType ||
          !Number.isInteger(threshold) ||
          threshold < 1 ||
          threshold > incoming
        ) {
          errors.push({
            nodeId: n.id,
            field: 'joinThreshold',
            messageKey: NS + 'joinThresholdRange',
            args: { count: incoming },
          })
        }
      }
    }
    if (n.nodeType === 'JOB') {
      const rawJobCode = attrs.jobCode ? String(attrs.jobCode) : ''
      const normalizedJobCode = rawJobCode.trim()
      if (!normalizedJobCode) {
        errors.push({ nodeId: n.id, field: 'jobCode', messageKey: NS + 'jobCodeRequired' })
      }
    }
  }

  return errors
}
