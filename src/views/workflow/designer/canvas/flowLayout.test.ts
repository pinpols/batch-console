import { describe, expect, it } from 'vitest'
import type { DesignerEdge } from '../types'
import { isTransitivelyRedundantEdge } from './flowLayout'

function edge(source: string, target: string, edgeType = 'SUCCESS'): DesignerEdge {
  return {
    id: `e_${source}_${target}`,
    source,
    target,
    attrs: { edgeType, enabled: true },
  }
}

describe('isTransitivelyRedundantEdge', () => {
  it('blocks a direct shortcut when source already reaches target', () => {
    const edges = [edge('start', 'a'), edge('a', 'b')]
    expect(isTransitivelyRedundantEdge(edges, 'start', 'b')).toBe(true)
  })

  it('blocks a new edge that turns an existing non-redundant edge redundant', () => {
    const edges = [edge('start', 'b'), edge('start', 'a')]
    expect(isTransitivelyRedundantEdge(edges, 'a', 'b')).toBe(true)
  })

  it('allows valid parallel branch to END even when unrelated legacy redundant edges exist', () => {
    const edges = [
      edge('start', 'a'),
      edge('a', 'b'),
      edge('start', 'b'), // 历史冗余边
      edge('a', 'end'), // 历史冗余边
      edge('b', 'end'),
      edge('start', 'c'),
    ]
    expect(isTransitivelyRedundantEdge(edges, 'c', 'end')).toBe(false)
  })
})
