import { describe, expect, it } from 'vitest'
import {
  computeWorkflowCriticalPath,
  criticalEdgeKey,
  formatCriticalDuration,
} from './criticalPath'
import type { ExecutionProgressEdge, ExecutionProgressNode } from './executionFlowLayout'

function makeNode(
  nodeCode: string,
  overrides: Partial<ExecutionProgressNode> = {},
): ExecutionProgressNode {
  return {
    nodeCode,
    nodeName: nodeCode,
    nodeType: 'JOB',
    nodeStatus: 'SUCCEEDED',
    activeSteps: [],
    ...overrides,
  }
}

function makeEdge(fromNodeCode: string, toNodeCode: string): ExecutionProgressEdge {
  return { fromNodeCode, toNodeCode, edgeType: 'SUCCESS' }
}

describe('computeWorkflowCriticalPath', () => {
  it('空图返回 null', () => {
    expect(computeWorkflowCriticalPath([], [])).toBeNull()
  })

  it('按真实节点耗时选出菱形分支中的瓶颈链', () => {
    const nodes = [
      makeNode('START', { nodeType: 'START', startedAt: null, finishedAt: null }),
      makeNode('FAST', {
        startedAt: '2026-12-24T00:00:00.000Z',
        finishedAt: '2026-12-24T00:00:02.000Z',
      }),
      makeNode('SLOW_A', {
        startedAt: '2026-12-24T00:00:00.000Z',
        finishedAt: '2026-12-24T00:00:10.000Z',
      }),
      makeNode('SLOW_B', {
        startedAt: '2026-12-24T00:00:10.000Z',
        finishedAt: '2026-12-24T00:00:18.000Z',
      }),
      makeNode('END', { nodeType: 'END', startedAt: null, finishedAt: null }),
    ]
    const edges = [
      makeEdge('START', 'FAST'),
      makeEdge('FAST', 'END'),
      makeEdge('START', 'SLOW_A'),
      makeEdge('SLOW_A', 'SLOW_B'),
      makeEdge('SLOW_B', 'END'),
    ]

    const result = computeWorkflowCriticalPath(nodes, edges)
    expect(result).not.toBeNull()
    expect(result?.hasTimingData).toBe(true)
    expect(result?.orderedNodes).toEqual(['START', 'SLOW_A', 'SLOW_B', 'END'])
    expect(result?.totalDurationMs).toBe(18_000)
    expect(result?.edgeKeys.has(criticalEdgeKey('SLOW_A', 'SLOW_B'))).toBe(true)
    expect(result?.nodeCodes.has('FAST')).toBe(false)
  })

  it('运行中节点按当前时间估算已耗时参与瓶颈判定', () => {
    const nowMs = Date.parse('2026-12-24T00:01:00.000Z')
    const nodes = [
      makeNode('DONE_SHORT', {
        nodeStatus: 'SUCCEEDED',
        startedAt: '2026-12-24T00:00:00.000Z',
        finishedAt: '2026-12-24T00:00:05.000Z',
      }),
      makeNode('RUNNING_LONG', {
        nodeStatus: 'RUNNING',
        startedAt: '2026-12-24T00:00:15.000Z',
        finishedAt: null,
      }),
    ]

    const result = computeWorkflowCriticalPath(nodes, [], nowMs)
    expect(result?.orderedNodes).toEqual(['RUNNING_LONG'])
    expect(result?.totalDurationMs).toBe(45_000)
  })

  it('无耗时数据时回退为最长依赖跳数链路', () => {
    const nodes = [
      makeNode('A', { nodeStatus: '' }),
      makeNode('B', { nodeStatus: '' }),
      makeNode('C', { nodeStatus: '' }),
      makeNode('D', { nodeStatus: '' }),
    ]
    const edges = [makeEdge('A', 'D'), makeEdge('A', 'B'), makeEdge('B', 'C'), makeEdge('C', 'D')]

    const result = computeWorkflowCriticalPath(nodes, edges)
    expect(result?.hasTimingData).toBe(false)
    expect(result?.orderedNodes).toEqual(['A', 'B', 'C', 'D'])
    expect(result?.totalDurationMs).toBe(0)
  })

  it('异常纯环图不会死循环并安全返回 null', () => {
    const nodes = [makeNode('X'), makeNode('Y')]
    const edges = [makeEdge('X', 'Y'), makeEdge('Y', 'X')]
    expect(computeWorkflowCriticalPath(nodes, edges)).toBeNull()
  })
})

describe('formatCriticalDuration', () => {
  it('按量级输出紧凑耗时文本', () => {
    expect(formatCriticalDuration(320)).toBe('320ms')
    expect(formatCriticalDuration(12_400)).toBe('12.4s')
    expect(formatCriticalDuration(135_000)).toBe('2m 15s')
    expect(formatCriticalDuration(3_900_000)).toBe('1h 05m')
  })
})
