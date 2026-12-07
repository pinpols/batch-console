import { describe, expect, it } from 'vitest'
import { groupPlacementsByShard } from './tenantPlacementGrouping'

describe('groupPlacementsByShard', () => {
  it('按分片聚合租户并按租户数量降序计算占比', () => {
    const groups = groupPlacementsByShard([
      { tenantId: 't-3', placementKey: 'shard-a', updatedAt: '', updatedBy: 'admin' },
      { tenantId: 't-1', placementKey: 'shard-b', updatedAt: '', updatedBy: 'admin' },
      { tenantId: 't-2', placementKey: 'shard-a', updatedAt: '', updatedBy: 'admin' },
      { tenantId: 't-4', placementKey: 'shard-a', updatedAt: '', updatedBy: 'admin' },
    ])
    expect(groups.map((g) => ({ key: g.placementKey, count: g.count, pct: g.sharePct }))).toEqual([
      { key: 'shard-a', count: 3, pct: 75 },
      { key: 'shard-b', count: 1, pct: 25 },
    ])
    expect(groups[0].rows.map((r) => r.tenantId)).toEqual(['t-2', 't-3', 't-4'])
  })

  it('空列表返回空分组', () => {
    expect(groupPlacementsByShard([])).toEqual([])
  })
})
