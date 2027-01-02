import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useDesignerStore } from './useDesignerStore'

describe('useDesignerStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('addNode pushes to nodes + marks dirty + records undo step', () => {
    const s = useDesignerStore()
    s.addNode({ nodeCode: 'a', nodeType: 'START', x: 10, y: 20 })
    expect(s.nodes).toHaveLength(1)
    expect(s.nodes[0].nodeCode).toBe('a')
    expect(s.dirty).toBe(true)
    expect(s.canUndo).toBe(true)
  })

  it('addNode auto-selects the new node (inspector focus)', () => {
    const s = useDesignerStore()
    s.addNode({ nodeCode: 'a', nodeType: 'START', x: 0, y: 0 })
    s.addNode({ nodeCode: 'b', nodeType: 'JOB', x: 100, y: 0 })
    expect(Array.from(s.selectedIds)).toEqual(['b'])
  })

  it('addEdge dedupes self-loop and duplicates', () => {
    const s = useDesignerStore()
    s.addNode({ nodeCode: 'a', nodeType: 'START', x: 0, y: 0 })
    s.addNode({ nodeCode: 'b', nodeType: 'JOB', x: 100, y: 0 })
    s.addEdge({ source: 'a', target: 'b' })
    s.addEdge({ source: 'a', target: 'b' }) // 重复节点
    s.addEdge({ source: 'a', target: 'a' }) // 自连接
    expect(s.edges).toHaveLength(1)
  })

  it('automatically appends a node and its dependency as one undo step', () => {
    const s = useDesignerStore()
    s.reset({
      nodes: [{ id: 'start', nodeCode: 'start', nodeName: 'start', nodeType: 'START', x: 0, y: 0 }],
      edges: [],
    })

    expect(
      s.addConnectedNode(
        { nodeCode: 'job', nodeType: 'JOB', x: 0, y: 120 },
        { kind: 'append', sourceId: 'start' },
      ),
    ).toBe(true)
    expect(s.nodes.map((node) => node.id)).toEqual(['start', 'job'])
    expect(s.edges).toMatchObject([
      { source: 'start', target: 'job', attrs: { edgeType: 'SUCCESS', enabled: true } },
    ])

    s.undo()
    expect(s.nodes.map((node) => node.id)).toEqual(['start'])
    expect(s.edges).toHaveLength(0)
  })

  it('splits an edge without losing its condition semantics', () => {
    const s = useDesignerStore()
    s.reset({
      nodes: [
        {
          id: 'gateway',
          nodeCode: 'gateway',
          nodeName: 'gateway',
          nodeType: 'GATEWAY',
          x: 0,
          y: 0,
        },
        { id: 'end', nodeCode: 'end', nodeName: 'end', nodeType: 'END', x: 0, y: 240 },
      ],
      edges: [
        {
          id: 'conditional-edge',
          source: 'gateway',
          target: 'end',
          label: 'amount > 1000',
          attrs: { edgeType: 'CONDITION', enabled: false },
        },
      ],
    })

    expect(
      s.addConnectedNode(
        { nodeCode: 'job', nodeType: 'JOB', x: 0, y: 120 },
        { kind: 'insert', edgeId: 'conditional-edge' },
      ),
    ).toBe(true)
    expect(s.edges).toHaveLength(2)
    expect(s.edges.find((edge) => edge.source === 'gateway')).toMatchObject({
      target: 'job',
      label: 'amount > 1000',
      attrs: { edgeType: 'CONDITION', enabled: false },
    })
    expect(s.edges.find((edge) => edge.source === 'job')).toMatchObject({
      target: 'end',
      attrs: { edgeType: 'SUCCESS', enabled: true },
    })
  })

  it('supports structured dependency creation and rejects invalid topology', () => {
    const s = useDesignerStore()
    s.reset({
      nodes: [
        { id: 'start', nodeCode: 'start', nodeName: 'start', nodeType: 'START', x: 0, y: 0 },
        { id: 'job', nodeCode: 'job', nodeName: 'job', nodeType: 'JOB', x: 0, y: 120 },
        { id: 'end', nodeCode: 'end', nodeName: 'end', nodeType: 'END', x: 0, y: 240 },
      ],
      edges: [],
    })

    expect(s.addDependency({ source: 'start', target: 'job' })).toEqual({ ok: true })
    expect(s.addDependency({ source: 'job', target: 'end' })).toEqual({ ok: true })
    expect(s.addDependency({ source: 'job', target: 'start' })).toEqual({
      ok: false,
      reason: 'invalidEndpoint',
    })
    expect(s.addDependency({ source: 'end', target: 'job' })).toEqual({
      ok: false,
      reason: 'invalidEndpoint',
    })
    expect(s.addDependency({ source: 'start', target: 'job' })).toEqual({
      ok: false,
      reason: 'duplicate',
    })
  })

  it('rejects dependency rewiring that would create a cycle', () => {
    const s = useDesignerStore()
    s.reset({
      nodes: [
        { id: 'a', nodeCode: 'a', nodeName: 'a', nodeType: 'JOB', x: 0, y: 0 },
        { id: 'b', nodeCode: 'b', nodeName: 'b', nodeType: 'JOB', x: 0, y: 120 },
        { id: 'c', nodeCode: 'c', nodeName: 'c', nodeType: 'JOB', x: 0, y: 240 },
      ],
      edges: [
        { id: 'a-b', source: 'a', target: 'b' },
        { id: 'b-c', source: 'b', target: 'c' },
      ],
    })

    expect(s.rewireDependency('a-b', 'c', 'b')).toEqual({ ok: false, reason: 'cycle' })
    expect(s.edges.find((edge) => edge.id === 'a-b')).toMatchObject({ source: 'a', target: 'b' })
  })

  it('updateEdge preserves execution semantics and can clear a condition label', () => {
    const s = useDesignerStore()
    s.addEdge({ source: 'gateway', target: 'fallback', label: 'ctx.retryable' })
    const edge = s.edges[0]!
    edge.attrs = { edgeType: 'CONDITION', enabled: true }

    s.updateEdge(edge.id, { label: undefined, attrs: { edgeType: 'FAILURE', enabled: false } })

    expect(s.edges[0]).toMatchObject({
      label: undefined,
      attrs: { edgeType: 'FAILURE', enabled: false },
    })
    s.undo()
    expect(s.edges[0]).toMatchObject({
      label: 'ctx.retryable',
      attrs: { edgeType: 'CONDITION', enabled: true },
    })
  })

  it('deleteNode cascades incident edges', () => {
    const s = useDesignerStore()
    s.addNode({ nodeCode: 'a', nodeType: 'START', x: 0, y: 0 })
    s.addNode({ nodeCode: 'b', nodeType: 'JOB', x: 100, y: 0 })
    s.addNode({ nodeCode: 'c', nodeType: 'END', x: 200, y: 0 })
    s.addEdge({ source: 'a', target: 'b' })
    s.addEdge({ source: 'b', target: 'c' })
    s.deleteNode('b')
    expect(s.nodes.map((n) => n.id).sort()).toEqual(['a', 'c'])
    expect(s.edges).toHaveLength(0)
  })

  it('undo restores prior snapshot', () => {
    const s = useDesignerStore()
    s.addNode({ nodeCode: 'a', nodeType: 'START', x: 0, y: 0 })
    s.addNode({ nodeCode: 'b', nodeType: 'JOB', x: 50, y: 0 })
    expect(s.nodes).toHaveLength(2)
    s.undo()
    expect(s.nodes).toHaveLength(1)
    expect(s.nodes[0].nodeCode).toBe('a')
  })

  it('redo replays undone change', () => {
    const s = useDesignerStore()
    s.addNode({ nodeCode: 'a', nodeType: 'START', x: 0, y: 0 })
    s.addNode({ nodeCode: 'b', nodeType: 'JOB', x: 50, y: 0 })
    s.undo()
    s.redo()
    expect(s.nodes).toHaveLength(2)
    expect(s.canRedo).toBe(false)
  })

  it('markClean flips dirty back to false; subsequent mutation re-dirties', () => {
    const s = useDesignerStore()
    s.addNode({ nodeCode: 'a', nodeType: 'START', x: 0, y: 0 })
    expect(s.dirty).toBe(true)
    s.markClean()
    expect(s.dirty).toBe(false)
    s.addNode({ nodeCode: 'b', nodeType: 'END', x: 100, y: 0 })
    expect(s.dirty).toBe(true)
  })

  it('undo restores an edited node to the clean baseline', () => {
    const s = useDesignerStore()
    s.reset({
      nodes: [
        {
          id: 'job-1',
          nodeCode: 'job-1',
          nodeName: 'Original name',
          nodeType: 'JOB',
          x: 10,
          y: 20,
          attrs: { jobCode: 'job-a' },
        },
      ],
      edges: [],
    })

    s.updateNode('job-1', { nodeName: 'Edited name' })
    expect(s.nodes[0].nodeName).toBe('Edited name')
    expect(s.dirty).toBe(true)

    s.undo()
    expect(s.nodes[0].nodeName).toBe('Original name')
    expect(s.dirty).toBe(false)
    expect(s.canRedo).toBe(true)
  })

  // P2:套模板 = reset(新内容) 后必须标脏(reset 会把 dirty 置 false)
  it('reset clears dirty but markDirty restores it (template-apply contract)', () => {
    const s = useDesignerStore()
    s.addNode({ nodeCode: 'a', nodeType: 'START', x: 0, y: 0 })
    expect(s.dirty).toBe(true)
    // 模拟 TemplateLibrary.apply():reset 新内容后补标脏
    s.reset({
      nodes: [{ id: 'x', nodeCode: 'x', nodeName: 'x', nodeType: 'START', x: 0, y: 0 }],
      edges: [],
    })
    expect(s.dirty).toBe(false) // reset 自身把 dirty 清掉
    s.markDirty()
    expect(s.dirty).toBe(true) // 套模板后画布应被视为「未保存」
  })

  // P4:一次拖拽 = 一个可撤销单元 —— 拖前 pushUndo(快照旧位置)+ moveNode(写新位置)
  it('pushUndo before moveNode makes a drag undoable back to the pre-drag position', () => {
    const s = useDesignerStore()
    s.addNode({ nodeCode: 'a', nodeType: 'JOB', x: 10, y: 20 })
    s.markClean()
    // 模拟 useX6Graph 的 node:moved 桥接:先 pushUndo(此刻 store 仍是旧坐标),再 moveNode
    s.pushUndo()
    s.moveNode('a', 200, 300)
    expect(s.nodes[0].x).toBe(200)
    expect(s.nodes[0].y).toBe(300)
    expect(s.canUndo).toBe(true)
    s.undo()
    expect(s.nodes[0].x).toBe(10)
    expect(s.nodes[0].y).toBe(20)
    expect(s.dirty).toBe(false)
    s.redo()
    expect(s.dirty).toBe(true)
  })
  it('应用 JSON 保留已保存基线，变更、未变及改回基线均正确标记，同时清除历史', () => {
    const s = useDesignerStore()
    s.reset({
      nodes: [{ id: 's', nodeCode: 's', nodeName: 'saved', nodeType: 'START', x: 0, y: 0 }],
      edges: [],
    })
    const baseline = s.snapshot
    s.replaceGraphFromJson(baseline)
    expect(s.dirty).toBe(false)
    s.updateNode('s', { nodeName: 'intermediate' })
    expect(s.canUndo).toBe(true)
    s.replaceGraphFromJson({ ...baseline, nodes: [{ ...baseline.nodes[0], nodeName: 'changed' }] })
    expect(s.dirty).toBe(true)
    expect(s.canUndo).toBe(false)
    expect(s.canRedo).toBe(false)
    s.replaceGraphFromJson(baseline)
    expect(s.dirty).toBe(false)
  })

  it('GATEWAY 角色切换（删边/删上游节点/重连/禁用边）使有效入度 < 2 时自动清理 joinMode 与 joinThreshold', () => {
    const s = useDesignerStore()
    const setupJoinGateway = () => {
      s.reset({
        nodes: [
          { id: 'a', nodeCode: 'a', nodeName: 'a', nodeType: 'JOB', x: 0, y: 0 },
          { id: 'b', nodeCode: 'b', nodeName: 'b', nodeType: 'JOB', x: 0, y: 100 },
          { id: 'c', nodeCode: 'c', nodeName: 'c', nodeType: 'JOB', x: 300, y: 50 },
          {
            id: 'g',
            nodeCode: 'g',
            nodeName: 'g',
            nodeType: 'GATEWAY',
            x: 150,
            y: 50,
            attrs: { joinMode: 'N_OF', joinThreshold: 2 },
          },
        ],
        edges: [
          { id: 'e1', source: 'a', target: 'g', attrs: { edgeType: 'SUCCESS', enabled: true } },
          { id: 'e2', source: 'b', target: 'g', attrs: { edgeType: 'SUCCESS', enabled: true } },
        ],
      })
    }

    // 1. 删边
    setupJoinGateway()
    s.deleteEdge('e2')
    expect(s.nodes.find((n) => n.id === 'g')?.attrs?.joinMode).toBeUndefined()
    expect(s.nodes.find((n) => n.id === 'g')?.attrs?.joinThreshold).toBeUndefined()

    // 2. 删上游节点
    setupJoinGateway()
    s.deleteNode('b')
    expect(s.nodes.find((n) => n.id === 'g')?.attrs?.joinMode).toBeUndefined()
    expect(s.nodes.find((n) => n.id === 'g')?.attrs?.joinThreshold).toBeUndefined()

    // 3. 重连边离开原汇聚网关
    setupJoinGateway()
    expect(s.rewireDependency('e2', 'b', 'c')).toEqual({ ok: true })
    expect(s.nodes.find((n) => n.id === 'g')?.attrs?.joinMode).toBeUndefined()
    expect(s.nodes.find((n) => n.id === 'g')?.attrs?.joinThreshold).toBeUndefined()

    // 4. 禁用入边
    setupJoinGateway()
    s.updateEdge('e2', { attrs: { enabled: false } })
    expect(s.nodes.find((n) => n.id === 'g')?.attrs?.joinMode).toBeUndefined()
    expect(s.nodes.find((n) => n.id === 'g')?.attrs?.joinThreshold).toBeUndefined()

    // 5. 重新启用入边恢复 ≥ 2 条有效入边时自动预选 ALL
    s.updateEdge('e2', { attrs: { enabled: true } })
    expect(s.nodes.find((n) => n.id === 'g')?.attrs?.joinMode).toBe('ALL')
  })
})
