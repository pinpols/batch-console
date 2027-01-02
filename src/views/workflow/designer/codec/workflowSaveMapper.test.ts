import { describe, expect, it } from 'vitest'
import { definitionToGraph } from './definitionToGraph'
import { graphToDefinition } from './graphToDefinition'
import { toWorkflowSaveEdges, toWorkflowSaveNodes } from './workflowSaveMapper'

describe('workflowSaveMapper', () => {
  it('preserves every persisted node execution field during full save', () => {
    const [node] = toWorkflowSaveNodes([
      {
        nodeCode: 'load_orders',
        nodeName: 'Load orders',
        nodeType: 'JOB',
        x: 120,
        y: 240,
        jobCode: 'LOAD_ORDERS',
        workerGroup: 'import-workers',
        windowCode: 'NIGHT',
        nodeOrder: 20,
        retryPolicy: 'EXPONENTIAL',
        maxRetries: 3,
        timeoutSeconds: 90,
        crossDayDependencies: '[{"alias":"previous_day","jobCode":"LOAD_SOURCE"}]',
        crossDayDependencyTimeoutSeconds: 7200,
        enabled: false,
      },
    ])

    expect(node).toMatchObject({
      nodeCode: 'load_orders',
      relatedJobCode: 'LOAD_ORDERS',
      workerGroup: 'import-workers',
      windowCode: 'NIGHT',
      nodeOrder: 20,
      retryPolicy: 'EXPONENTIAL',
      retryMaxCount: 3,
      timeoutSeconds: 90,
      crossDayDependencies: '[{"alias":"previous_day","jobCode":"LOAD_SOURCE"}]',
      crossDayDependencyTimeoutSeconds: 7200,
      enabled: false,
    })
    expect(JSON.parse(node.nodeParams)).toMatchObject({ x: 120, y: 240 })
  })

  it('explicitly serializes nodeParams.joinMode, defaults missing joinMode to ALL for join gateways, and strips residual join fields on non-join nodes', () => {
    const nodes = toWorkflowSaveNodes(
      [
        { nodeCode: 'join_explicit', nodeType: 'GATEWAY', joinMode: 'any', joinThreshold: 2 },
        { nodeCode: 'join_default', nodeType: 'GATEWAY' },
        { nodeCode: 'fork', nodeType: 'GATEWAY', joinMode: 'ALL', joinThreshold: 2 },
        { nodeCode: 'job_a', nodeType: 'JOB', jobCode: 'J1', joinMode: 'ALL', joinThreshold: 1 },
      ],
      [
        { sourceNodeCode: 'a', targetNodeCode: 'join_explicit', edgeType: 'SUCCESS' },
        { sourceNodeCode: 'b', targetNodeCode: 'join_explicit', edgeType: 'SUCCESS' },
        { sourceNodeCode: 'a', targetNodeCode: 'join_default', edgeType: 'SUCCESS' },
        { sourceNodeCode: 'b', targetNodeCode: 'join_default', edgeType: 'SUCCESS' },
        { sourceNodeCode: 'START', targetNodeCode: 'fork', edgeType: 'SUCCESS' },
        { sourceNodeCode: 'fork', targetNodeCode: 'job_a', edgeType: 'SUCCESS' },
      ],
    )

    expect(JSON.parse(nodes[0]!.nodeParams).joinMode).toBe('ANY')
    expect(JSON.parse(nodes[0]!.nodeParams).joinThreshold).toBeUndefined()
    expect(JSON.parse(nodes[1]!.nodeParams).joinMode).toBe('ALL')
    expect(JSON.parse(nodes[2]!.nodeParams).joinMode).toBeUndefined()
    expect(JSON.parse(nodes[2]!.nodeParams).joinThreshold).toBeUndefined()
    expect(JSON.parse(nodes[3]!.nodeParams).joinMode).toBeUndefined()
    expect(JSON.parse(nodes[3]!.nodeParams).joinThreshold).toBeUndefined()
  })

  it('maps conditionExpr ONLY when edgeType === CONDITION and strips label on non-CONDITION edges', () => {
    expect(
      toWorkflowSaveEdges([
        {
          sourceNodeCode: 'gateway',
          targetNodeCode: 'fallback',
          label: 'onFailure',
          edgeType: 'FAILURE',
          enabled: false,
        },
        {
          sourceNodeCode: 'fork',
          targetNodeCode: 'job_a',
          label: 'branch_a',
          edgeType: 'SUCCESS',
        },
        {
          sourceNodeCode: 'router',
          targetNodeCode: 'high_amount',
          label: 'amount >= 10000',
          edgeType: 'CONDITION',
          enabled: true,
        },
      ]),
    ).toEqual([
      {
        fromNodeCode: 'gateway',
        toNodeCode: 'fallback',
        edgeType: 'FAILURE',
        conditionExpr: undefined,
        enabled: false,
      },
      {
        fromNodeCode: 'fork',
        toNodeCode: 'job_a',
        edgeType: 'SUCCESS',
        conditionExpr: undefined,
        enabled: undefined,
      },
      {
        fromNodeCode: 'router',
        toNodeCode: 'high_amount',
        edgeType: 'CONDITION',
        conditionExpr: 'amount >= 10000',
        enabled: true,
      },
    ])
  })

  it('preserves WAIT and legacy TASK fields losslessly across definitionToGraph -> graphToDefinition -> toWorkflowSaveNodes', () => {
    const graph = definitionToGraph({
      nodes: [
        {
          nodeCode: 'wait_file',
          nodeName: 'Wait file arrival',
          nodeType: 'WAIT',
          timeoutSeconds: 1800,
          workerGroup: 'sensor-pool',
          nodeParams: JSON.stringify({ sensorType: 'FILE', pollIntervalSeconds: 30 }),
          enabled: true,
        },
        {
          nodeCode: 'legacy_task',
          nodeName: 'Legacy task',
          nodeType: 'TASK',
          timeoutSeconds: 600,
          retryPolicy: 'FIXED',
          retryMaxCount: 2,
          customLegacyKey: 'preserve-me',
        },
      ],
      edges: [],
    })
    const def = graphToDefinition(graph)
    const saved = toWorkflowSaveNodes(def.nodes, def.edges)

    expect(saved[0]).toMatchObject({
      nodeCode: 'wait_file',
      nodeType: 'WAIT',
      timeoutSeconds: 1800,
      workerGroup: 'sensor-pool',
      enabled: true,
    })
    expect(JSON.parse(saved[0]!.nodeParams)).toMatchObject({
      sensorType: 'FILE',
      pollIntervalSeconds: 30,
      timeoutSeconds: 1800,
    })

    expect(saved[1]).toMatchObject({
      nodeCode: 'legacy_task',
      nodeType: 'TASK',
      timeoutSeconds: 600,
      retryPolicy: 'FIXED',
      retryMaxCount: 2,
    })
    expect(JSON.parse(saved[1]!.nodeParams)).toMatchObject({
      customLegacyKey: 'preserve-me',
      timeoutSeconds: 600,
    })
  })

  it('uses the persisted edge default when an old graph has no edge type', () => {
    expect(
      toWorkflowSaveEdges([
        {
          sourceNodeCode: 'START',
          targetNodeCode: 'load_orders',
        },
      ]),
    ).toEqual([
      {
        fromNodeCode: 'START',
        toNodeCode: 'load_orders',
        edgeType: 'SUCCESS',
        conditionExpr: undefined,
        enabled: undefined,
      },
    ])
  })

  it('preserves ALWAYS edges used by existing start and end paths', () => {
    expect(
      toWorkflowSaveEdges([
        {
          sourceNodeCode: 'START',
          targetNodeCode: 'load_orders',
          edgeType: 'ALWAYS',
        },
      ]),
    ).toMatchObject([{ edgeType: 'ALWAYS', conditionExpr: undefined }])
  })
})
