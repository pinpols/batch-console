import type { DesignerEdge } from '../types'
import {
  normalizeWorkflowEdgeType,
  workflowEdgeLineStyle,
  type WorkflowEdgeType,
} from '@/constants/workflowDagVisual'

export type DesignerEdgeType = WorkflowEdgeType

export function edgeTypeOf(edge: DesignerEdge): DesignerEdgeType {
  return normalizeWorkflowEdgeType(
    edge.attrs?.edgeType != null ? String(edge.attrs.edgeType) : 'SUCCESS',
  )
}

export function isEdgeEnabled(edge: DesignerEdge): boolean {
  return edge.attrs?.enabled !== false
}

/** 画布连线不放文字：类型由图例和线型表达，表达式在右侧检查器查看。 */
export function edgeCanvasLabel(_edge: DesignerEdge): string {
  return ''
}

export function edgeCanvasAttrs(edge: DesignerEdge, hasError = false, selected = false) {
  const enabled = isEdgeEnabled(edge)
  const edgeType = edgeTypeOf(edge)
  const baseLine = workflowEdgeLineStyle(edgeType, { enabled, hasError, selected })

  return {
    line: {
      ...baseLine,
      vectorEffect: 'non-scaling-stroke',
      targetMarker: { name: 'block', size: 8, fill: baseLine.stroke, stroke: baseLine.stroke },
    },
    label: {
      text: {
        text: edgeCanvasLabel(edge),
        fill: baseLine.stroke,
        fontSize: 11,
        fontWeight: 600,
      },
      rect: {
        fill: 'var(--color-bg-card, #fff)',
        stroke: baseLine.stroke,
        strokeWidth: 1,
        rx: 3,
        ry: 3,
        refWidth: 1.18,
        refHeight: 1.5,
        refX: -0.09,
        refY: -0.25,
        opacity: enabled ? 0.96 : 0.82,
      },
    },
  }
}
