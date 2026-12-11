/**
 * 工作流 DAG（设计器与运行态执行图）共享视觉常量：
 * - 连线语义色与虚实线型保持单一事实源，确保设计器与运行 DAG 视觉一致、不漂移。
 */
export type WorkflowEdgeType = 'SUCCESS' | 'FAILURE' | 'CONDITION' | 'ALWAYS'

const KNOWN_EDGE_TYPES = new Set<WorkflowEdgeType>(['SUCCESS', 'FAILURE', 'CONDITION', 'ALWAYS'])

export const WORKFLOW_EDGE_TONES: Record<WorkflowEdgeType, string> = {
  SUCCESS: 'var(--color-success, #16a34a)',
  FAILURE: 'var(--color-danger, #dc2626)',
  CONDITION: 'var(--color-warning, #d97706)',
  ALWAYS: 'var(--color-primary, #4a73b8)',
}

export function normalizeWorkflowEdgeType(raw?: string | null): WorkflowEdgeType {
  const normalized = String(raw ?? 'SUCCESS').toUpperCase() as WorkflowEdgeType
  return KNOWN_EDGE_TYPES.has(normalized) ? normalized : 'SUCCESS'
}

export function workflowEdgeStrokeDasharray(edgeType: WorkflowEdgeType, enabled = true): string {
  if (!enabled || edgeType === 'FAILURE') return '6 4'
  if (edgeType === 'CONDITION') return '3 3'
  return ''
}

export interface WorkflowEdgeLineStyle {
  stroke: string
  strokeWidth: number
  strokeDasharray: string
  opacity: number
}

export function workflowEdgeLineStyle(
  edgeType: WorkflowEdgeType,
  opts: { enabled?: boolean; hasError?: boolean; selected?: boolean } = {},
): WorkflowEdgeLineStyle {
  const enabled = opts.enabled !== false
  const hasError = Boolean(opts.hasError)
  const selected = Boolean(opts.selected)
  const stroke = hasError
    ? 'var(--color-danger, #dc2626)'
    : enabled
      ? WORKFLOW_EDGE_TONES[edgeType]
      : 'var(--color-text-placeholder, #a8abb2)'
  return {
    stroke,
    strokeWidth: hasError || selected ? 2.4 : 1.6,
    strokeDasharray: workflowEdgeStrokeDasharray(edgeType, enabled),
    opacity: selected ? 1 : enabled ? 0.9 : 0.6,
  }
}
