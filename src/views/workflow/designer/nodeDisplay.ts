import type { InjectionKey, Ref } from 'vue'
import type { DesignerEdge, DesignerNode } from './types'

export const designerJobNames: InjectionKey<Readonly<Ref<Map<string, string> | undefined>>> =
  Symbol('designerJobNames')

export function linkedJobCode(node: DesignerNode) {
  return node.nodeType === 'JOB' && typeof node.attrs?.jobCode === 'string'
    ? node.attrs.jobCode.trim()
    : ''
}

export function nodeDisplayName(node: DesignerNode) {
  const code = linkedJobCode(node)
  if (code) return `${node.nodeType} · ${code}`
  if (node.nodeName && node.nodeName !== node.nodeCode) return node.nodeName
  return node.nodeType
}

function resolveNodeReadableName(
  nodeId: string,
  nodes: readonly DesignerNode[],
  jobNames?: ReadonlyMap<string, string>,
): { label: string; code: string } {
  const node = nodes.find((n) => n.id === nodeId)
  if (!node) return { label: nodeId, code: '' }
  const jobCode = linkedJobCode(node)
  const mappedJobName = jobCode ? jobNames?.get(jobCode)?.trim() : ''
  if (mappedJobName) {
    return { label: mappedJobName, code: jobCode !== mappedJobName ? jobCode : '' }
  }
  const nodeName = node.nodeName?.trim()
  if (nodeName) {
    const subCode = jobCode || node.nodeCode
    return { label: nodeName, code: subCode && subCode !== nodeName ? subCode : '' }
  }
  const fallback = nodeDisplayName(node)
  return { label: fallback, code: node.nodeCode !== fallback ? node.nodeCode : '' }
}

/** 将校验错误的目标节点/连线解析为可读名称与辅助编码，便于与画布所见直接对应。 */
export function resolveValidationErrorTarget(
  error: { nodeId?: string; edgeId?: string },
  nodes: readonly DesignerNode[],
  edges: readonly DesignerEdge[],
  jobNames?: ReadonlyMap<string, string>,
): { label: string; code: string } | null {
  if (error.nodeId) {
    return resolveNodeReadableName(error.nodeId, nodes, jobNames)
  }
  if (error.edgeId) {
    const edge = edges.find((item) => item.id === error.edgeId)
    if (!edge) return { label: error.edgeId, code: '' }
    const src = resolveNodeReadableName(edge.source, nodes, jobNames).label
    const tgt = resolveNodeReadableName(edge.target, nodes, jobNames).label
    return { label: `${src} → ${tgt}`, code: '' }
  }
  return null
}
