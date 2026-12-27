import { describe, expect, it } from 'vitest'
import {
  normalizeWorkflowEdgeType,
  WORKFLOW_EDGE_TONES,
  workflowEdgeLineStyle,
} from '@/constants/workflowDagVisual'
import {
  buildExecutionFlowGraph,
  estimateExecutionFitZoom,
  executionCanvasHeight,
  executionNodeSize,
  pickExecutionFocusNode,
} from './executionFlowLayout'

const makeNode = (
  nodeCode: string,
  nodeType: string,
  nodeStatus: string,
  extra: Record<string, unknown> = {},
) => ({
  nodeCode,
  nodeName: nodeCode,
  nodeType,
  nodeStatus,
  activeSteps: [] as string[],
  ...extra,
})

describe('workflowDagVisual 共享连线语义', () => {
  it('与设计器保持一致的 4 类连线色与虚实线样式', () => {
    expect(normalizeWorkflowEdgeType('success')).toBe('SUCCESS')
    expect(normalizeWorkflowEdgeType('FAILURE')).toBe('FAILURE')
    expect(normalizeWorkflowEdgeType('condition')).toBe('CONDITION')
    expect(normalizeWorkflowEdgeType('always')).toBe('ALWAYS')
    expect(normalizeWorkflowEdgeType(null)).toBe('SUCCESS')

    expect(workflowEdgeLineStyle('SUCCESS')).toMatchObject({
      stroke: WORKFLOW_EDGE_TONES.SUCCESS,
      strokeDasharray: '',
    })
    expect(workflowEdgeLineStyle('FAILURE')).toMatchObject({
      stroke: WORKFLOW_EDGE_TONES.FAILURE,
      strokeDasharray: '6 4',
    })
    expect(workflowEdgeLineStyle('CONDITION')).toMatchObject({
      stroke: WORKFLOW_EDGE_TONES.CONDITION,
      strokeDasharray: '3 3',
    })
    expect(workflowEdgeLineStyle('ALWAYS')).toMatchObject({
      stroke: WORKFLOW_EDGE_TONES.ALWAYS,
      strokeDasharray: '',
    })
  })
})

describe('buildExecutionFlowGraph 运行图布局与映射', () => {
  it('按设计器节点类型与尺寸计算 LR/TB dagre 坐标，并保留合成运行状态', () => {
    const nodes = [
      makeNode('START', 'START', 'SUCCESS', { nodeName: '开始' }),
      makeNode('IMPORT', 'JOB', 'READY', {
        nodeName: '导入客户',
        jobInstanceStatus: 'RUNNING',
        expectedPartitions: 4,
        completedPartitions: 1,
      }),
      makeNode('EXPORT', 'JOB', 'NOT_EXECUTED', { nodeName: '导出报表' }),
      makeNode('END', 'END', 'NOT_EXECUTED', { nodeName: '结束' }),
    ]
    const edges = [
      { fromNodeCode: 'START', toNodeCode: 'IMPORT', edgeType: 'SUCCESS' },
      { fromNodeCode: 'IMPORT', toNodeCode: 'EXPORT', edgeType: 'CONDITION' },
      { fromNodeCode: 'EXPORT', toNodeCode: 'END', edgeType: 'FAILURE' },
    ]

    const lr = buildExecutionFlowGraph(nodes, edges, 'LR')
    expect(lr.nodes).toHaveLength(4)
    expect(lr.edges).toHaveLength(3)
    expect(lr.nodes.map((n) => n.normalizedType)).toEqual(['START', 'JOB', 'JOB', 'END'])
    expect(lr.nodes[0].x).toBeLessThan(lr.nodes[1].x)
    expect(lr.nodes[1].x).toBeLessThan(lr.nodes[2].x)
    expect(lr.nodes[2].x).toBeLessThan(lr.nodes[3].x)
    // JOB 节点 READY + 关联作业 RUNNING 时显示层合成为 RUNNING
    expect(lr.nodes[1].displayStatus).toBe('RUNNING')
    expect(lr.nodes[1].statusClass).toBe('running')
    expect(lr.nodes[2].statusClass).toBe('cancelled')

    // 指向 RUNNING 节点的边开启动画，边线色型与设计器一致
    expect(lr.edges[0].animated).toBe(true)
    expect(lr.edges[0].edgeType).toBe('SUCCESS')
    expect(lr.edges[1].edgeType).toBe('CONDITION')
    expect(lr.edges[2].edgeType).toBe('FAILURE')

    const tb = buildExecutionFlowGraph(nodes, edges, 'TB')
    expect(tb.nodes[0].y).toBeLessThan(tb.nodes[1].y)
    expect(tb.edges[0].sourceHandle).toBe('bottom')
    expect(tb.edges[0].targetHandle).toBe('top')
  })

  it('网关分支按入/出度推导 FORK/JOIN 标签并为平行边均匀分配端点偏移', () => {
    const nodes = [
      makeNode('START', 'START', 'SUCCESS'),
      makeNode('GW_FORK', 'GATEWAY', 'SUCCESS'),
      makeNode('JOB_A', 'JOB', 'SUCCESS'),
      makeNode('JOB_B', 'JOB', 'FAILED'),
      makeNode('GW_JOIN', 'GATEWAY', 'WAITING'),
      makeNode('END', 'END', 'PENDING'),
    ]
    const edges = [
      { fromNodeCode: 'START', toNodeCode: 'GW_FORK', edgeType: 'SUCCESS' },
      { fromNodeCode: 'GW_FORK', toNodeCode: 'JOB_A', edgeType: 'SUCCESS' },
      { fromNodeCode: 'GW_FORK', toNodeCode: 'JOB_B', edgeType: 'SUCCESS' },
      { fromNodeCode: 'JOB_A', toNodeCode: 'GW_JOIN', edgeType: 'SUCCESS' },
      { fromNodeCode: 'JOB_B', toNodeCode: 'GW_JOIN', edgeType: 'FAILURE' },
      { fromNodeCode: 'GW_JOIN', toNodeCode: 'END', edgeType: 'ALWAYS' },
    ]

    const graph = buildExecutionFlowGraph(nodes, edges, 'LR')
    expect(graph.nodes.find((n) => n.code === 'GW_FORK')?.gatewayLabel).toBe('FORK 2')
    expect(graph.nodes.find((n) => n.code === 'GW_JOIN')?.gatewayLabel).toBe('JOIN 2')

    const forkEdges = graph.edges.filter((e) => e.source === 'GW_FORK')
    expect(forkEdges).toHaveLength(2)
    expect(forkEdges[0].srcSlotDelta).not.toBe(forkEdges[1].srcSlotDelta)

    const joinEdges = graph.edges.filter((e) => e.target === 'GW_JOIN')
    expect(joinEdges).toHaveLength(2)
    expect(joinEdges[0].tgtSlotDelta).not.toBe(joinEdges[1].tgtSlotDelta)
  })

  it('画布高度按内容自适应并收敛在合理区间内', () => {
    expect(executionNodeSize('START')).toEqual({ width: 152, height: 46 })
    expect(executionNodeSize('JOB')).toEqual({ width: 224, height: 74 })
    expect(executionNodeSize('START', true)).toEqual({ width: 126, height: 38 })
    expect(executionNodeSize('JOB', true)).toEqual({ width: 184, height: 58 })
    expect(executionCanvasHeight([])).toBe(240)
    expect(executionCanvasHeight([], true)).toBe(148)
    expect(executionCanvasHeight([{ y: 48, height: 74 }])).toBe(240)
    expect(
      executionCanvasHeight([
        { y: 48, height: 74 },
        { y: 520, height: 74 },
      ]),
    ).toBe(460)
  })

  it('紧凑运行态收紧节点与间距，并在超大工作流中优先聚焦失败/运行节点', () => {
    const nodes = Array.from({ length: 12 }, (_, idx) =>
      makeNode(`J_${idx}`, 'JOB', idx === 7 ? 'FAILED' : idx === 8 ? 'RUNNING' : 'SUCCESS'),
    )
    const edges = nodes.slice(1).map((n, i) => ({
      fromNodeCode: nodes[i].nodeCode,
      toNodeCode: n.nodeCode,
      edgeType: 'SUCCESS',
    }))
    const normal = buildExecutionFlowGraph(nodes, edges, 'LR')
    const compact = buildExecutionFlowGraph(nodes, edges, 'LR', { compact: true })
    const normalSpan = normal.nodes[11].x - normal.nodes[0].x
    const compactSpan = compact.nodes[11].x - compact.nodes[0].x
    expect(compactSpan).toBeLessThan(normalSpan * 0.8)

    expect(estimateExecutionFitZoom(compact.nodes, 1100, 180, 0.12)).toBeLessThan(0.55)
    expect(pickExecutionFocusNode(compact.nodes)?.code).toBe('J_7')
    expect(pickExecutionFocusNode(compact.nodes, 'J_2')?.code).toBe('J_2')
  })
})
