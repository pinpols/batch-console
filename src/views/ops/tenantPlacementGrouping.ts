import type { TenantPlacementRow } from '@/api/opsManagement'

export interface ShardPlacementGroup {
  placementKey: string
  count: number
  sharePct: number
  rows: TenantPlacementRow[]
}

/** 按分片 key 聚合租户映射，并按租户数降序（热点优先）排列。 */
export function groupPlacementsByShard(rows: TenantPlacementRow[]): ShardPlacementGroup[] {
  if (rows.length === 0) return []
  const map = new Map<string, TenantPlacementRow[]>()
  for (const row of rows) {
    const key = (row.placementKey || '').trim() || '—'
    const bucket = map.get(key)
    if (bucket) bucket.push(row)
    else map.set(key, [row])
  }
  const total = rows.length
  return Array.from(map.entries())
    .map(([placementKey, items]) => ({
      placementKey,
      count: items.length,
      sharePct: Math.round((items.length / total) * 100),
      rows: [...items].sort((a, b) => a.tenantId.localeCompare(b.tenantId)),
    }))
    .sort((a, b) => b.count - a.count || a.placementKey.localeCompare(b.placementKey))
}
