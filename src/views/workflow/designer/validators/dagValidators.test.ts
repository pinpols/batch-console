import { describe, it, expect } from 'vitest'
import { validateDag } from './dagValidators'
import type { DesignerSnapshot } from '../types'

function snap(
  nodes: Array<{ id: string; type: string; attrs?: Record<string, unknown> }>,
  edges: Array<
    [string, string] | [string, string, { edgeType?: string; label?: string; enabled?: boolean }]
  >,
): DesignerSnapshot {
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      nodeCode: n.id,
      nodeName: n.id,
      nodeType: n.type as never,
      x: 0,
      y: 0,
      attrs: n.attrs ?? {},
    })),
    edges: edges.map(([s, t, config], i) => ({
      id: `e${i}`,
      source: s,
      target: t,
      label: config?.label,
      attrs: config ? { edgeType: config.edgeType, enabled: config.enabled } : undefined,
    })),
  }
}

describe('validateDag', () => {
  it.each(['a', '中', '😀'])('按字符数校验节点名称，不截断 %s', (character) => {
    const graph = snap(
      [
        { id: 'START', type: 'START' },
        { id: 'job', type: 'JOB', attrs: { jobCode: 'J1' } },
        { id: 'END', type: 'END' },
      ],
      [
        ['START', 'job'],
        ['job', 'END'],
      ],
    )
    graph.nodes[0].nodeName = character.repeat(256)
    expect(validateDag(graph).some((error) => error.field === 'nodeName')).toBe(false)
    graph.nodes[0].nodeName = character.repeat(257)
    expect(validateDag(graph)).toContainEqual(
      expect.objectContaining({
        nodeId: 'START',
        field: 'nodeName',
        messageKey: 'workflowDesignerMvp.validation.nodeNameTooLong',
      }),
    )
  })

  it.each(['a', '中', '😀'])('检查 CONDITION 边的完整表达式长度并保留合法 %s', (character) => {
    const graph = snap(
      [
        { id: 'START', type: 'START' },
        { id: 'job', type: 'JOB', attrs: { jobCode: 'J1' } },
        { id: 'END', type: 'END' },
      ],
      [
        ['START', 'job', { edgeType: 'CONDITION', label: character.repeat(1024) }],
        ['job', 'END'],
      ],
    )
    expect(validateDag(graph).some((error) => error.field === 'conditionExpr')).toBe(false)
    graph.edges[0].label = character.repeat(1025)
    expect(validateDag(graph)).toContainEqual(
      expect.objectContaining({
        edgeId: 'e0',
        field: 'conditionExpr',
        messageKey: 'workflowDesignerMvp.validation.conditionExprTooLong',
      }),
    )
  })

  it('0/1/2 个 START 与 END 边界数量校验（禁用多余边界不可绕过）', () => {
    const noStart = validateDag(snap([{ id: 'END', type: 'END' }], []))
    expect(noStart.some((e) => e.messageKey.endsWith('.missingStart'))).toBe(true)

    const twoStarts = validateDag(
      snap(
        [
          { id: 's1', type: 'START' },
          { id: 's2', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'J' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['s1', 'j'],
          ['s2', 'j'],
          ['j', 'END'],
        ],
      ),
    )
    expect(twoStarts.some((e) => e.messageKey.endsWith('.multipleStart'))).toBe(true)
    expect(twoStarts.filter((e) => e.messageKey.endsWith('.extraStart'))).toHaveLength(2)

    const noEnd = validateDag(snap([{ id: 'START', type: 'START' }], []))
    expect(noEnd.some((e) => e.messageKey.endsWith('.missingEnd'))).toBe(true)

    const twoEndsWithOneDisabled = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'J' } },
          { id: 'e1', type: 'END' },
          { id: 'e2', type: 'END', attrs: { enabled: false } },
        ],
        [
          ['START', 'j'],
          ['j', 'e1'],
        ],
      ),
    )
    expect(twoEndsWithOneDisabled.some((e) => e.messageKey.endsWith('.multipleEnd'))).toBe(true)
    expect(twoEndsWithOneDisabled.filter((e) => e.messageKey.endsWith('.extraEnd'))).toHaveLength(2)
    expect(
      twoEndsWithOneDisabled.some(
        (e) => e.nodeId === 'e2' && e.messageKey.endsWith('.boundaryNodeDisabled'),
      ),
    ).toBe(true)
  })

  it('空白 START → END 骨架缺少启用可执行节点 → missingExecutableNode', () => {
    const errs = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'END', type: 'END' },
        ],
        [['START', 'END']],
      ),
    )
    expect(errs.some((e) => e.messageKey.endsWith('.missingExecutableNode'))).toBe(true)
  })

  it('小写或自定义编码的合法单起止串行图通过校验', () => {
    const errs = validateDag(
      snap(
        [
          { id: 'entry_custom', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'X' } },
          { id: 'exit_custom', type: 'END' },
        ],
        [
          ['entry_custom', 'j'],
          ['j', 'exit_custom'],
        ],
      ),
    )
    expect(errs).toEqual([])
  })

  it('WAIT 与历史 TASK 节点纳入可执行计数、度数与可达性校验且无需 jobCode', () => {
    const waitGraph = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'w1', type: 'WAIT', attrs: { timeoutSeconds: 300, sensorType: 'FILE' } },
          { id: 't1', type: 'TASK', attrs: { taskType: 'LEGACY' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'w1'],
          ['w1', 't1'],
          ['t1', 'END'],
        ],
      ),
    )
    expect(waitGraph).toEqual([])

    const waitImplicitJoin = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'fork', type: 'GATEWAY' },
          { id: 'a', type: 'JOB', attrs: { jobCode: 'A' } },
          { id: 'b', type: 'JOB', attrs: { jobCode: 'B' } },
          { id: 'w1', type: 'WAIT' },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'fork'],
          ['fork', 'a'],
          ['fork', 'b'],
          ['a', 'w1'],
          ['b', 'w1'],
          ['w1', 'END'],
        ],
      ),
    )
    expect(
      waitImplicitJoin.some(
        (e) => e.nodeId === 'w1' && e.messageKey.endsWith('.implicitJoinNotAllowed'),
      ),
    ).toBe(true)
  })

  it('有效边连接已禁用节点 → enabledEdgeDisabledNode', () => {
    const errs = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'J' } },
          { id: 'disabled_job', type: 'JOB', attrs: { jobCode: 'D', enabled: false } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'j'],
          ['j', 'END'],
          ['j', 'disabled_job', { enabled: true }],
        ],
      ),
    )
    expect(
      errs.some((e) => e.edgeId === 'e2' && e.messageKey.endsWith('.enabledEdgeDisabledNode')),
    ).toBe(true)
  })

  it('禁用边连接已禁用节点不计入有效子图', () => {
    const errs = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'J' } },
          { id: 'disabled_job', type: 'JOB', attrs: { jobCode: 'D', enabled: false } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'j'],
          ['j', 'END'],
          ['j', 'disabled_job', { enabled: false }],
        ],
      ),
    )
    expect(errs).toEqual([])
  })

  it('正向不可达（unreachable）与反向不可达唯一 END（cannotReachEnd）', () => {
    const orphanErrs = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'J' } },
          { id: 'orphan', type: 'JOB', attrs: { jobCode: 'X' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'j'],
          ['j', 'END'],
        ],
      ),
    )
    expect(
      orphanErrs.some((er) => er.nodeId === 'orphan' && er.messageKey.endsWith('.unreachable')),
    ).toBe(true)
    expect(
      orphanErrs.some((er) => er.nodeId === 'orphan' && er.messageKey.endsWith('.cannotReachEnd')),
    ).toBe(true)

    const deadEndErrs = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'fork', type: 'GATEWAY' },
          { id: 'j1', type: 'JOB', attrs: { jobCode: 'J1' } },
          { id: 'dead', type: 'JOB', attrs: { jobCode: 'DEAD' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'fork'],
          ['fork', 'j1'],
          ['fork', 'dead'],
          ['j1', 'END'],
        ],
      ),
    )
    expect(
      deadEndErrs.some((er) => er.nodeId === 'dead' && er.messageKey.endsWith('.cannotReachEnd')),
    ).toBe(true)
    expect(
      deadEndErrs.some((er) => er.nodeId === 'dead' && er.messageKey.endsWith('.noOutEdge')),
    ).toBe(true)
  })

  it('检测到环 → cycle + 标红参与节点', () => {
    const errs = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'a', type: 'JOB', attrs: { jobCode: 'A' } },
          { id: 'b', type: 'JOB', attrs: { jobCode: 'B' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'a'],
          ['a', 'b'],
          ['b', 'a'],
          ['a', 'END'],
        ],
      ),
    )
    expect(errs.some((e) => e.messageKey.endsWith('.cycle'))).toBe(true)
    const flagged = errs.filter((e) => e.messageKey.endsWith('.cycleNode')).map((e) => e.nodeId)
    expect(flagged).toContain('a')
    expect(flagged).toContain('b')
  })

  it('合法显式分叉 + 汇聚 GATEWAY 图通过校验', () => {
    const errs = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'fork', type: 'GATEWAY' },
          { id: 'a', type: 'JOB', attrs: { jobCode: 'A' } },
          { id: 'b', type: 'JOB', attrs: { jobCode: 'B' } },
          { id: 'join', type: 'GATEWAY', attrs: { joinMode: 'ALL' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'fork'],
          ['fork', 'a'],
          ['fork', 'b'],
          ['a', 'join'],
          ['b', 'join'],
          ['join', 'END'],
        ],
      ),
    )
    expect(errs).toEqual([])
  })

  it('START 多出边 → startOutDegree；END 多入边 → endInDegree', () => {
    const startMultiOut = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'a', type: 'JOB', attrs: { jobCode: 'A' } },
          { id: 'b', type: 'JOB', attrs: { jobCode: 'B' } },
          { id: 'join', type: 'GATEWAY', attrs: { joinMode: 'ALL' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'a'],
          ['START', 'b'],
          ['a', 'join'],
          ['b', 'join'],
          ['join', 'END'],
        ],
      ),
    )
    expect(
      startMultiOut.some((e) => e.nodeId === 'START' && e.messageKey.endsWith('.startOutDegree')),
    ).toBe(true)

    const endMultiIn = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'fork', type: 'GATEWAY' },
          { id: 'a', type: 'JOB', attrs: { jobCode: 'A' } },
          { id: 'b', type: 'JOB', attrs: { jobCode: 'B' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'fork'],
          ['fork', 'a'],
          ['fork', 'b'],
          ['a', 'END'],
          ['b', 'END'],
        ],
      ),
    )
    expect(
      endMultiIn.some((e) => e.nodeId === 'END' && e.messageKey.endsWith('.endInDegree')),
    ).toBe(true)
  })

  it('禁止混合网关（入≥2 且 出≥2）与空转网关（入=1 且 出=1）', () => {
    const hybrid = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'fork', type: 'GATEWAY' },
          { id: 'a', type: 'JOB', attrs: { jobCode: 'A' } },
          { id: 'b', type: 'JOB', attrs: { jobCode: 'B' } },
          { id: 'mid', type: 'GATEWAY', attrs: { joinMode: 'ALL' } },
          { id: 'c', type: 'JOB', attrs: { jobCode: 'C' } },
          { id: 'd', type: 'JOB', attrs: { jobCode: 'D' } },
          { id: 'join', type: 'GATEWAY', attrs: { joinMode: 'ALL' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'fork'],
          ['fork', 'a'],
          ['fork', 'b'],
          ['a', 'mid'],
          ['b', 'mid'],
          ['mid', 'c'],
          ['mid', 'd'],
          ['c', 'join'],
          ['d', 'join'],
          ['join', 'END'],
        ],
      ),
    )
    expect(
      hybrid.some((e) => e.nodeId === 'mid' && e.messageKey.endsWith('.gatewayHybridNotAllowed')),
    ).toBe(true)

    const passThrough = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'g', type: 'GATEWAY' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'J' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'g'],
          ['g', 'j'],
          ['j', 'END'],
        ],
      ),
    )
    expect(
      passThrough.some(
        (e) => e.nodeId === 'g' && e.messageKey.endsWith('.gatewayPassThroughNotAllowed'),
      ),
    ).toBe(true)
  })

  it('分叉网关与非汇聚节点禁止配置 joinMode / joinThreshold', () => {
    const forkWithJoinMode = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'fork', type: 'GATEWAY', attrs: { joinMode: 'ALL' } },
          { id: 'a', type: 'JOB', attrs: { jobCode: 'A' } },
          { id: 'b', type: 'JOB', attrs: { jobCode: 'B' } },
          { id: 'join', type: 'GATEWAY', attrs: { joinMode: 'ALL' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'fork'],
          ['fork', 'a'],
          ['fork', 'b'],
          ['a', 'join'],
          ['b', 'join'],
          ['join', 'END'],
        ],
      ),
    )
    expect(
      forkWithJoinMode.some(
        (e) => e.nodeId === 'fork' && e.messageKey.endsWith('.forkGatewayJoinModeForbidden'),
      ),
    ).toBe(true)

    const jobWithJoinMode = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'J', joinMode: 'ALL' } },
          { id: 'END', type: 'END', attrs: { joinThreshold: 1 } },
        ],
        [
          ['START', 'j'],
          ['j', 'END'],
        ],
      ),
    )
    expect(
      jobWithJoinMode.some((e) => e.nodeId === 'j' && e.messageKey.endsWith('.joinModeNotAllowed')),
    ).toBe(true)
    expect(
      jobWithJoinMode.some(
        (e) => e.nodeId === 'END' && e.messageKey.endsWith('.joinModeNotAllowed'),
      ),
    ).toBe(true)
  })

  it('汇聚 GATEWAY joinMode 必填且 N_OF 阈值必须在 1..入度之间', () => {
    const base = (attrs: Record<string, unknown>) =>
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'fork', type: 'GATEWAY' },
          { id: 'a', type: 'JOB', attrs: { jobCode: 'A' } },
          { id: 'b', type: 'JOB', attrs: { jobCode: 'B' } },
          { id: 'g', type: 'GATEWAY', attrs },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'fork'],
          ['fork', 'a'],
          ['fork', 'b'],
          ['a', 'g'],
          ['b', 'g'],
          ['g', 'END'],
        ],
      )

    expect(
      validateDag(base({})).some(
        (e) =>
          e.nodeId === 'g' && e.field === 'joinMode' && e.messageKey.endsWith('.joinModeRequired'),
      ),
    ).toBe(true)
    expect(
      validateDag(base({ joinMode: 'BOGUS' })).some(
        (e) =>
          e.nodeId === 'g' && e.field === 'joinMode' && e.messageKey.endsWith('.joinModeRequired'),
      ),
    ).toBe(true)
    expect(validateDag(base({ joinMode: 'N_OF', joinThreshold: 3 }))).toContainEqual({
      nodeId: 'g',
      field: 'joinThreshold',
      messageKey: 'workflowDesignerMvp.validation.joinThresholdRange',
      args: { count: 2 },
    })
    expect(
      validateDag(base({ joinMode: 'N_OF', joinThreshold: '1' })).some(
        (e) => e.nodeId === 'g' && e.field === 'joinThreshold',
      ),
    ).toBe(true)
    expect(validateDag(base({ joinMode: 'N_OF', joinThreshold: 1 }))).toEqual([])
    expect(validateDag(base({ joinMode: 'N_OF', joinThreshold: 2 }))).toEqual([])
  })

  it('JOB 缺 jobCode → jobCodeRequired；START 入边 / END 出边 / 悬空边校验', () => {
    const missingJobCode = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB' },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'j'],
          ['j', 'END'],
        ],
      ),
    )
    expect(
      missingJobCode.some(
        (e) =>
          e.nodeId === 'j' && e.field === 'jobCode' && e.messageKey.endsWith('.jobCodeRequired'),
      ),
    ).toBe(true)

    const startIn = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'X' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'j'],
          ['j', 'START'],
          ['j', 'END'],
        ],
      ),
    )
    expect(
      startIn.some((e) => e.nodeId === 'START' && e.messageKey.endsWith('.startInDegree')),
    ).toBe(true)

    const endOut = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'X' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'j'],
          ['j', 'END'],
          ['END', 'j'],
        ],
      ),
    )
    expect(endOut.some((e) => e.nodeId === 'END' && e.messageKey.endsWith('.endOutDegree'))).toBe(
      true,
    )

    const dangling = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'X' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'j'],
          ['j', 'END'],
          ['j', 'ghost'],
        ],
      ),
    )
    expect(dangling.some((e) => e.messageKey.endsWith('.danglingEdge'))).toBe(true)
  })

  it('CONDITION 边必填表达式且禁模板包裹；非 CONDITION 边禁填 conditionExpr', () => {
    const missingExpr = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'J' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'j', { edgeType: 'CONDITION', label: '   ' }],
          ['j', 'END'],
        ],
      ),
    )
    expect(missingExpr).toContainEqual({
      edgeId: 'e0',
      field: 'conditionExpr',
      messageKey: 'workflowDesignerMvp.validation.conditionExprRequired',
      args: { source: 'START', target: 'j' },
    })

    const templateWrapper = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'J' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'j', { edgeType: 'CONDITION', label: '${bizDate != null}' }],
          ['j', 'END'],
        ],
      ),
    )
    expect(templateWrapper).toContainEqual({
      edgeId: 'e0',
      field: 'conditionExpr',
      messageKey: 'workflowDesignerMvp.validation.conditionExprTemplateWrapper',
    })

    const nonConditionWithLabel = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'J' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'j', { edgeType: 'SUCCESS', label: 'branch_a' }],
          ['j', 'END'],
        ],
      ),
    )
    expect(nonConditionWithLabel).toContainEqual({
      edgeId: 'e0',
      field: 'conditionExpr',
      messageKey: 'workflowDesignerMvp.validation.nonConditionEdgeExprForbidden',
      args: { source: 'START', target: 'j', edgeType: 'SUCCESS' },
    })

    const validCondition = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'j', type: 'JOB', attrs: { jobCode: 'J' } },
          { id: 'END', type: 'END' },
        ],
        [
          ['START', 'j', { edgeType: 'CONDITION', label: 'amount > 1000' }],
          ['j', 'END'],
        ],
      ),
    )
    expect(validCondition).toEqual([])
  })

  it('存量多 END 图仍从全部启用 END 反向标记死路分支（cannotReachEnd）', () => {
    const errs = validateDag(
      snap(
        [
          { id: 'START', type: 'START' },
          { id: 'fork', type: 'GATEWAY' },
          { id: 'j1', type: 'JOB', attrs: { jobCode: 'J1' } },
          { id: 'dead', type: 'JOB', attrs: { jobCode: 'DEAD' } },
          { id: 'e1', type: 'END' },
          { id: 'e2', type: 'END' },
        ],
        [
          ['START', 'fork'],
          ['fork', 'j1'],
          ['fork', 'dead'],
          ['j1', 'e1'],
          ['j1', 'e2'],
        ],
      ),
    )
    expect(errs.some((e) => e.messageKey.endsWith('.multipleEnd'))).toBe(true)
    expect(errs.some((e) => e.nodeId === 'dead' && e.messageKey.endsWith('.cannotReachEnd'))).toBe(
      true,
    )
  })

  it('缺少或多个 START 时仍对入度为 0 的孤立业务节点报 nodeInDegree', () => {
    const missingStart = validateDag(
      snap(
        [
          { id: 'orphan', type: 'JOB', attrs: { jobCode: 'J1' } },
          { id: 'END', type: 'END' },
        ],
        [['orphan', 'END']],
      ),
    )
    expect(
      missingStart.some((e) => e.nodeId === 'orphan' && e.messageKey.endsWith('.nodeInDegree')),
    ).toBe(true)

    const multiStart = validateDag(
      snap(
        [
          { id: 's1', type: 'START' },
          { id: 's2', type: 'START' },
          { id: 'orphan', type: 'WAIT' },
          { id: 'END', type: 'END' },
        ],
        [['orphan', 'END']],
      ),
    )
    expect(
      multiStart.some((e) => e.nodeId === 'orphan' && e.messageKey.endsWith('.nodeInDegree')),
    ).toBe(true)
  })
})
