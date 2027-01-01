import type { LineageEvidence } from '@/api/lineage'

type NodeType = 'version' | 'job' | 'pipeline' | 'file' | 'dispatch'
export interface LineageNode {
  key: string
  type: NodeType
  id: string | null
  data: unknown
}
export interface LineageRelation {
  from: string
  to: string
  field: string
}

// 不用已丢失精度的 JS 整数建立关系，避免把两个不同的 int64 当成同一对象。
function exactId(value: unknown): string | null {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? String(value) : null
  return typeof value === 'string' && /^\d+$/.test(value) ? value : null
}

// 一条边仅依赖源节点、同类型同 ID 的重复源和目标候选。小图直接沿用全表扫描。
function indexCandidates(all: LineageNode[]) {
  if (all.length < 64) return () => all
  const byKey = new Map<string, LineageNode>()
  const byIdentity = new Map<string, LineageNode[]>()
  for (const node of all) {
    byKey.set(node.key, node)
    if (node.id === null) continue
    const identity = `${node.type}:${node.id}`
    const group = byIdentity.get(identity)
    // 只需区分缺失、唯一和歧义，重复 ID 再多也只保留两个样本。
    if (!group) byIdentity.set(identity, [node])
    else if (group.length === 1) group.push(node)
  }
  return (from: string, targetType: NodeType, rawId: unknown) => {
    const source = byKey.get(from)
    if (!source) return []
    const sourceKey = `${source.type}:${source.id}`
    const sources = byIdentity.get(sourceKey)
    if (sources?.length === 2) {
      // 第三个及后续重复源也要保留实际来源，供下游按 key 查找。
      return [source, sources[0] === source ? sources[1] : sources[0]]
    }
    const targetKey = `${targetType}:${exactId(rawId)}`
    const targets = byIdentity.get(targetKey)
    return targets && targetKey !== sourceKey ? [source, ...targets] : [source]
  }
}

export function buildLineageRelations(evidence: LineageEvidence) {
  const nodes: LineageNode[] = []
  const relations: LineageRelation[] = []
  const unresolved: {
    from: string
    field: string
    reference: string | null
    reason: 'sourceUncertain' | 'missingField' | 'targetMissing' | 'ambiguous' | 'invalidId'
  }[] = []
  function add(type: NodeType, data: { id?: number | null } | null | undefined, index: number) {
    if (!data) return
    nodes.push({ key: `${type}:${index}`, type, id: exactId(data.id), data })
  }
  add('version', evidence.resultVersion, 0)
  add('job', evidence.jobInstance, 0)
  ;(evidence.pipelineInstances ?? []).forEach((item, index) => add('pipeline', item, index))
  ;(evidence.fileRecords ?? []).forEach((item, index) => add('file', item, index))
  ;(evidence.dispatchRecords ?? []).forEach((item, index) => add('dispatch', item, index))

  const candidates = indexCandidates(nodes)
  function connect(from: string, targetType: NodeType, field: string, rawId: unknown) {
    const nodes = candidates(from, targetType, rawId)
    const source = nodes.find((node) => node.key === from)
    if (!source) return
    const id = exactId(rawId)
    if (rawId == null || rawId === '') {
      unresolved.push({ from, field, reference: null, reason: 'missingField' })
      return
    }
    if (id === null) {
      unresolved.push({ from, field, reference: null, reason: 'invalidId' })
      return
    }
    if (
      source.id === null ||
      nodes.filter((node) => node.type === source.type && node.id === source.id).length !== 1
    ) {
      unresolved.push({ from, field, reference: id, reason: 'sourceUncertain' })
      return
    }
    const matches = nodes.filter((node) => node.type === targetType && node.id === id)
    if (matches.length !== 1) {
      unresolved.push({
        from,
        field,
        reference: id,
        reason: matches.length ? 'ambiguous' : 'targetMissing',
      })
      return
    }
    relations.push({ from, to: matches[0].key, field })
  }
  if (evidence.resultVersion)
    connect('version:0', 'job', 'jobInstanceId', evidence.resultVersion.jobInstanceId)
  const versionId = exactId(evidence.resultVersion?.id)
  const coverageVersionId = exactId(evidence.coverage?.resultVersionId)
  if (versionId && versionId === coverageVersionId && evidence.coverage?.payloadFileResolved) {
    connect('version:0', 'file', 'coverage.payloadFileId', evidence.coverage.payloadFileId)
  }
  if (evidence.jobInstance)
    connect('job:0', 'file', 'relatedFileId', evidence.jobInstance.relatedFileId)
  ;(evidence.pipelineInstances ?? []).forEach((item, index) => {
    connect(`pipeline:${index}`, 'job', 'relatedJobInstanceId', item.relatedJobInstanceId)
    connect(`pipeline:${index}`, 'file', 'fileId', item.fileId)
  })
  ;(evidence.dispatchRecords ?? []).forEach((item, index) => {
    connect(`dispatch:${index}`, 'pipeline', 'pipelineInstanceId', item.pipelineInstanceId)
    connect(`dispatch:${index}`, 'file', 'fileId', item.fileId)
  })
  return { nodes, relations, unresolved }
}
