import { Clock, Cpu, Flag, GitFork, Layers, Play } from '@lucide/vue'
import type { Component } from 'vue'

export {
  PIPELINE_STAGE_ICONS,
  WORKER_TYPE_ICONS,
  resolveExecutionStepIcon,
  resolveWorkerTypeIcon,
  type WorkerDomainKind,
} from './semanticIcons'

/**
 * 工作流 DAG（设计器、定义只读画布与运行态执行图）共享视觉常量：
 * - 节点图标与连线语义色/虚实线型保持单一事实源，确保设计器与只读/运行 DAG 视觉一致、不漂移。
 */
export type WorkflowNodeKind = 'START' | 'END' | 'GATEWAY' | 'JOB' | 'WAIT' | 'TASK'

export const WORKFLOW_NODE_ICONS: Record<WorkflowNodeKind, Component> = {
  START: Play,
  END: Flag,
  GATEWAY: GitFork,
  JOB: Cpu,
  WAIT: Clock,
  TASK: Layers,
}

/** 将工作流当前节点编码转换为用户可读标签：END/START 走自然语义文案，业务节点保持原编码。 */
export function formatWorkflowCurrentNodeLabel(
  code: string | null | undefined,
  t: (key: string) => string,
): string {
  const raw = String(code ?? '').trim()
  if (!raw) return ''
  const upper = raw.toUpperCase()
  if (upper === 'END') return t('runs.nodeEnded')
  if (upper === 'START') return t('runs.nodeStarted')
  return raw
}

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
