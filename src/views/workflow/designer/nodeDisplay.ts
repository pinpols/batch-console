import type { InjectionKey, Ref } from 'vue'
import type { DesignerNode } from './types'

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
