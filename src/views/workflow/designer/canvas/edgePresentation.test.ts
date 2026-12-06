import { describe, expect, it } from 'vitest'
import { edgeCanvasAttrs, edgeCanvasLabel, edgeTypeOf, isEdgeEnabled } from './edgePresentation'
import type { DesignerEdge } from '../types'

function edge(attrs: Record<string, unknown> = {}, label?: string): DesignerEdge {
  return { id: 'edge-1', source: 'upstream', target: 'downstream', attrs, label }
}

describe('edgePresentation', () => {
  it('defaults legacy edges to enabled SUCCESS semantics', () => {
    const value = edge()
    expect(edgeTypeOf(value)).toBe('SUCCESS')
    expect(isEdgeEnabled(value)).toBe(true)
    expect(edgeCanvasLabel(value)).toBe('')
  })

  it('keeps CONDITION expressions and FAILURE types off the canvas line', () => {
    expect(
      edgeCanvasLabel(
        edge(
          { edgeType: 'CONDITION', enabled: true },
          'amount >= 10000   && currency == "CNY" && customer.status == "ACTIVE"',
        ),
      ),
    ).toBe('')
    expect(edgeCanvasLabel(edge({ edgeType: 'FAILURE', enabled: true }))).toBe('')
    expect(
      edgeCanvasAttrs(edge({ edgeType: 'CONDITION', enabled: true }, 'amount > 1000')).line
        .strokeDasharray,
    ).toBe('3 3')
  })

  it('marks disabled dependencies with dashed styling and no canvas text', () => {
    const value = edge({ edgeType: 'FAILURE', enabled: false })
    expect(edgeCanvasLabel(value)).toBe('')
    expect(edgeCanvasAttrs(value).line).toMatchObject({ strokeDasharray: '6 4', opacity: 0.6 })
  })

  it('uses error styling without inventing a type label', () => {
    const value = edge({ edgeType: 'CONDITION', enabled: true })
    const presentation = edgeCanvasAttrs(value, true)
    expect(presentation.label.text.text).toBe('')
    expect(presentation.line.stroke).toContain('--color-danger')
  })

  it('uses a stronger stroke for the selected dependency without changing semantics', () => {
    const value = edge({ edgeType: 'SUCCESS', enabled: true })
    expect(edgeCanvasAttrs(value, false, true).line).toMatchObject({
      strokeWidth: 2.4,
      opacity: 1,
    })
    expect(edgeTypeOf(value)).toBe('SUCCESS')
  })
})
