import { parseJsonSafe } from '@/utils/safeJson'

export interface BundleSectionStat {
  key: string
  count: number
}

/** 提取配置包 JSON 对象的顶层结构化摘要（数组按长度计，非空对象按 1 计）。 */
export function summarizeConfigBundle(
  raw: string | Record<string, unknown> | null,
): BundleSectionStat[] {
  if (!raw) return []
  let obj: Record<string, unknown> | null = null
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return []
    try {
      const parsed: unknown = parseJsonSafe(trimmed)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return []
      obj = parsed as Record<string, unknown>
    } catch {
      return []
    }
  } else if (!Array.isArray(raw)) {
    obj = raw
  }
  if (!obj) return []

  const stats: BundleSectionStat[] = []
  for (const [key, value] of Object.entries(obj)) {
    if (Array.isArray(value)) {
      if (value.length > 0) stats.push({ key, count: value.length })
    } else if (value && typeof value === 'object') {
      const innerKeys = Object.keys(value as Record<string, unknown>)
      if (innerKeys.length > 0) stats.push({ key, count: innerKeys.length })
    }
  }
  return stats.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
}
