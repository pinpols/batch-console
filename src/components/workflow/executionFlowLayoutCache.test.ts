import dagre from 'dagre'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildExecutionFlowGraph, createExecutionLayoutCache } from './executionFlowLayout'

function makeGraph() {
  const nodes = ['A', 'B', 'C'].map((nodeCode) => ({
    nodeCode,
    nodeName: nodeCode,
    nodeType: 'JOB',
    nodeStatus: 'WAITING',
    activeSteps: [] as string[],
  }))
  const edges = ['B', 'C'].map((toNodeCode) => ({
    fromNodeCode: 'A',
    toNodeCode,
    edgeType: 'SUCCESS',
  }))
  return { nodes, edges }
}

describe('运行图按画布复用布局', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('相同拓扑仅布局一次，仍使用最新节点、关联作业状态和连线样式', () => {
    const layout = vi.spyOn(dagre, 'layout')
    const { nodes, edges } = makeGraph()
    const layoutCache = createExecutionLayoutCache()
    const initial = buildExecutionFlowGraph(nodes, edges, 'LR', { layoutCache })
    const updated = nodes.map((node) => ({
      ...node,
      nodeStatus: 'READY',
      jobInstanceStatus: 'RUNNING',
      nodeName: 'updated',
    }))
    const changed = edges.map((edge) => ({ ...edge, edgeType: 'FAILURE' }))
    const next = buildExecutionFlowGraph(updated, changed, 'LR', { layoutCache })
    expect(layout).toHaveBeenCalledTimes(1)
    expect(next.nodes[1].node).toBe(updated[1])
    expect(next.nodes[1].displayStatus).toBe('RUNNING')
    expect(next.edges[0]).toMatchObject({ animated: true, edgeType: 'FAILURE' })
    expect(initial.nodes[1].displayStatus).toBe('WAITING')
    expect(next).toEqual(buildExecutionFlowGraph(updated, changed))
  })

  it('隔离画布，按有序节点及边、尺寸、方向失效，切回旧图也重新布局', () => {
    const layout = vi.spyOn(dagre, 'layout')
    const { nodes, edges } = makeGraph()
    const layoutCache = createExecutionLayoutCache()
    buildExecutionFlowGraph(nodes, edges, 'LR', { layoutCache })
    buildExecutionFlowGraph(nodes, edges, 'LR', { layoutCache: createExecutionLayoutCache() })
    expect(layout).toHaveBeenCalledTimes(2)
    buildExecutionFlowGraph(nodes, edges, 'TB', { layoutCache })
    buildExecutionFlowGraph(nodes, edges, 'TB', { layoutCache, compact: true })
    buildExecutionFlowGraph(nodes, edges, 'TB', { layoutCache })
    nodes[0].nodeType = 'GATEWAY'
    buildExecutionFlowGraph(nodes, edges, 'TB', { layoutCache })
    nodes.reverse()
    buildExecutionFlowGraph(nodes, edges, 'TB', { layoutCache })
    edges.reverse()
    buildExecutionFlowGraph(nodes, edges, 'TB', { layoutCache })
    edges[0].fromNodeCode = 'B'
    const result = buildExecutionFlowGraph(nodes, edges, 'TB', { layoutCache })
    expect(layout).toHaveBeenCalledTimes(9)
    expect(result).toEqual(buildExecutionFlowGraph(nodes, edges, 'TB'))
  })
})
