import type { JobDefinitionVersionFieldDiff } from '@/api/job'

export type VersionDiffKind = 'added' | 'changed' | 'removed'

export interface VersionDiffBreakdown {
  total: number
  added: number
  changed: number
  removed: number
}

export interface DependencyRuleSummaryItem {
  upstreamJobCode: string
  metaText: string
}

export type RollbackErrorCategory = 'conflict' | 'validation' | 'forbidden' | 'notFound' | 'other'

export function isEmptyDiffValue(val: unknown): boolean {
  if (val === null || val === undefined) return true
  if (typeof val === 'string') return val.trim() === ''
  if (Array.isArray(val)) return val.length === 0
  return false
}

export function classifyVersionFieldDiff(diff: JobDefinitionVersionFieldDiff): VersionDiffKind {
  const fromEmpty = isEmptyDiffValue(diff.fromValue)
  const toEmpty = isEmptyDiffValue(diff.toValue)
  if (fromEmpty && !toEmpty) return 'added'
  if (!fromEmpty && toEmpty) return 'removed'
  return 'changed'
}

export function summarizeVersionDiffKinds(
  differences: readonly JobDefinitionVersionFieldDiff[],
): VersionDiffBreakdown {
  let added = 0
  let changed = 0
  let removed = 0
  for (const item of differences) {
    const kind = classifyVersionFieldDiff(item)
    if (kind === 'added') added += 1
    else if (kind === 'removed') removed += 1
    else changed += 1
  }
  return { total: differences.length, added, changed, removed }
}

export function formatVersionDiffValue(val: unknown, emptyLabel: string): string {
  if (isEmptyDiffValue(val)) {
    return emptyLabel
  }
  if (typeof val === 'string') return val
  if (typeof val === 'number' || typeof val === 'boolean') return String(val)
  try {
    return JSON.stringify(val, null, 2)
  } catch {
    return String(val)
  }
}

const CHANGE_TYPE_KEYS: Record<string, string> = {
  CREATE: 'jobDefinitionVersions.changeTypeCreate',
  UPDATE: 'jobDefinitionVersions.changeTypeUpdate',
  ROLLBACK: 'jobDefinitionVersions.changeTypeRollback',
  IMPORT: 'jobDefinitionVersions.changeTypeImport',
  BACKFILL: 'jobDefinitionVersions.changeTypeBackfill',
  MIGRATION: 'jobDefinitionVersions.changeTypeMigration',
}

export function resolveVersionChangeTypeKey(changeType?: string | null): string | null {
  if (!changeType) return null
  const upper = changeType.trim().toUpperCase()
  return CHANGE_TYPE_KEYS[upper] ?? null
}

export function classifyRollbackError(error: unknown): RollbackErrorCategory {
  if (!error || typeof error !== 'object') return 'other'
  const record = error as {
    status?: unknown
    code?: unknown
    response?: { status?: unknown; data?: { code?: unknown } }
  }
  const status = record.status ?? record.response?.status
  const rawCode = record.code ?? record.response?.data?.code
  const code = typeof rawCode === 'string' ? rawCode.toUpperCase() : ''

  if (status === 409 || code === 'CONFLICT' || code === 'STATE_CONFLICT') return 'conflict'
  if (
    status === 400 ||
    status === 422 ||
    code === 'INVALID_ARGUMENT' ||
    code === 'VALIDATION_ERROR'
  ) {
    return 'validation'
  }
  if (status === 403 || code === 'FORBIDDEN') return 'forbidden'
  if (status === 404 || code === 'NOT_FOUND') return 'notFound'
  return 'other'
}

export function summarizeDependencyRules(
  rules?: readonly unknown[] | null,
): DependencyRuleSummaryItem[] {
  if (!rules || rules.length === 0) return []
  return rules.map((raw, index) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { upstreamJobCode: `#${index + 1}`, metaText: String(raw ?? '') }
    }
    const item = raw as Record<string, unknown>
    const upstream =
      typeof item.upstreamJobCode === 'string' && item.upstreamJobCode.trim()
        ? item.upstreamJobCode.trim()
        : `#${index + 1}`
    const parts: string[] = []
    if (typeof item.bizDateAlignment === 'string' && item.bizDateAlignment.trim()) {
      parts.push(item.bizDateAlignment.trim())
    }
    if (typeof item.offsetDays === 'number') {
      parts.push(`offset=${item.offsetDays}d`)
    }
    if (typeof item.requiredStatus === 'string' && item.requiredStatus.trim()) {
      parts.push(item.requiredStatus.trim())
    }
    if (typeof item.dependencyType === 'string' && item.dependencyType.trim()) {
      parts.push(item.dependencyType.trim())
    }
    if (item.optional === true) {
      parts.push('optional')
    }
    return {
      upstreamJobCode: upstream,
      metaText: parts.join(' · '),
    }
  })
}
