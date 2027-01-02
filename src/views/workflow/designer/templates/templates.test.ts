/**
 * 内置模板完整性 — 6 个模板均遵循 WF-END-0102 单入口、单出口与显式分叉汇聚规范。
 */
import { describe, it, expect } from 'vitest'
import { definitionToGraph } from '../codec/definitionToGraph'
import { validateDag } from '../validators/dagValidators'
import { BUILTIN_TEMPLATES, findTemplate } from './templates'

describe('templates / BUILTIN_TEMPLATES', () => {
  it('all 6 templates use uppercase START/END, zero non-CONDITION labels, and pass validateDag once jobCode is bound', () => {
    for (const tpl of BUILTIN_TEMPLATES) {
      const starts = tpl.definition.nodes.filter((n) => n.nodeType === 'START')
      const ends = tpl.definition.nodes.filter((n) => n.nodeType === 'END')
      expect(starts.map((n) => n.nodeCode)).toEqual(['START'])
      expect(ends.map((n) => n.nodeCode)).toEqual(['END'])

      for (const edge of tpl.definition.edges) {
        const edgeType = String(edge.edgeType ?? 'SUCCESS').toUpperCase()
        if (edgeType !== 'CONDITION') {
          expect(edge.label).toBeUndefined()
        }
      }

      const graph = definitionToGraph(tpl.definition)
      for (const node of graph.nodes) {
        if (node.nodeType === 'JOB') {
          node.attrs = { ...(node.attrs ?? {}), jobCode: `JOB_${node.nodeCode.toUpperCase()}` }
        }
      }
      expect(validateDag(graph), `template ${tpl.key} should pass validateDag`).toEqual([])
    }
  })

  it('linear3 has 5 nodes & 4 edges with single uppercase START/END', () => {
    const tpl = findTemplate('linear3')
    expect(tpl).toBeDefined()
    expect(tpl!.definition.nodes).toHaveLength(5)
    expect(tpl!.definition.edges).toHaveLength(4)
  })

  it('fanOut uses explicit FORK -> 3 JOBs -> JOIN(ALL) -> single END', () => {
    const tpl = findTemplate('fanOut')
    expect(tpl).toBeDefined()
    const forkNode = tpl!.definition.nodes.find((n) => n.nodeCode === 'fork')
    const joinNode = tpl!.definition.nodes.find((n) => n.nodeCode === 'join')
    expect(forkNode).toMatchObject({ nodeType: 'GATEWAY' })
    expect(forkNode?.joinMode).toBeUndefined()
    expect(joinNode).toMatchObject({ nodeType: 'GATEWAY', joinMode: 'ALL' })
    expect(tpl!.definition.edges.filter((e) => e.sourceNodeCode === 'fork')).toHaveLength(3)
    expect(tpl!.definition.edges.filter((e) => e.targetNodeCode === 'join')).toHaveLength(3)
    expect(tpl!.definition.edges.filter((e) => e.targetNodeCode === 'END')).toHaveLength(1)
  })

  it('fanIn uses explicit FORK -> 2 JOBs -> JOIN(ALL) -> single END', () => {
    const tpl = findTemplate('fanIn')
    expect(tpl).toBeDefined()
    const joinNode = tpl!.definition.nodes.find((n) => n.nodeCode === 'join')
    expect(joinNode).toMatchObject({ nodeType: 'GATEWAY', joinMode: 'ALL' })
    expect(tpl!.definition.edges.filter((e) => e.targetNodeCode === 'join')).toHaveLength(2)
    expect(tpl!.definition.edges.filter((e) => e.targetNodeCode === 'END')).toEqual([
      expect.objectContaining({
        sourceNodeCode: 'join',
        targetNodeCode: 'END',
        edgeType: 'SUCCESS',
      }),
    ])
  })

  it('conditionalBranch uses CONDITION expressions into explicit JOIN(ANY) -> END', () => {
    const tpl = findTemplate('conditionalBranch')
    expect(tpl).toBeDefined()
    const conditionEdges = tpl!.definition.edges.filter((e) => e.edgeType === 'CONDITION')
    expect(conditionEdges).toHaveLength(2)
    expect(conditionEdges.map((e) => e.label)).toEqual(['amount >= 10000', 'amount < 10000'])
    const joinNode = tpl!.definition.nodes.find((n) => n.nodeCode === 'join')
    expect(joinNode).toMatchObject({ nodeType: 'GATEWAY', joinMode: 'ANY' })
  })

  it('failureCompensation routes SUCCESS & FAILURE->FALLBACK(SUCCESS) into JOIN(ANY) -> END', () => {
    const tpl = findTemplate('failureCompensation')
    expect(tpl).toBeDefined()
    const joinNode = tpl!.definition.nodes.find((n) => n.nodeCode === 'join')
    expect(joinNode).toMatchObject({ nodeType: 'GATEWAY', joinMode: 'ANY' })
    expect(tpl!.definition.edges).toEqual([
      { sourceNodeCode: 'START', targetNodeCode: 'main_job', edgeType: 'SUCCESS' },
      { sourceNodeCode: 'main_job', targetNodeCode: 'join', edgeType: 'SUCCESS' },
      { sourceNodeCode: 'main_job', targetNodeCode: 'fallback_job', edgeType: 'FAILURE' },
      { sourceNodeCode: 'fallback_job', targetNodeCode: 'join', edgeType: 'SUCCESS' },
      { sourceNodeCode: 'join', targetNodeCode: 'END', edgeType: 'SUCCESS' },
    ])
  })

  it('nOfJoin converges 3 parallel branches through an N_OF(2) gateway -> summary -> END', () => {
    const tpl = findTemplate('nOfJoin')
    expect(tpl).toBeDefined()
    const joinNode = tpl!.definition.nodes.find((n) => n.nodeCode === 'join')
    expect(joinNode).toMatchObject({ nodeType: 'GATEWAY', joinMode: 'N_OF', joinThreshold: 2 })
  })
})

describe('templates / BUILTIN_TEMPLATES list', () => {
  it('exposes 6 builtin templates with unique keys covering all branching patterns', () => {
    expect(BUILTIN_TEMPLATES).toHaveLength(6)
    const keys = new Set(BUILTIN_TEMPLATES.map((t) => t.key))
    expect(keys.size).toBe(6)
    expect(findTemplate('approval')).toBeUndefined()
  })
})
