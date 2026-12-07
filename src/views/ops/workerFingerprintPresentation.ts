import type { WorkerFingerprint, WorkerFingerprintSummary } from '@/api/workerFingerprint'

export type FingerprintDrillFilter =
  { mode: 'drifted' } | { mode: 'version'; buildId: string; sdkVersion: string } | null

export function findDominantFingerprint(
  summary: WorkerFingerprintSummary[],
): WorkerFingerprintSummary | null {
  return (
    [...summary].sort((left, right) => {
      const rightCount = Number(right.count)
      const leftCount = Number(left.count)
      return rightCount - leftCount
    })[0] ?? null
  )
}

export function isDriftedFingerprint(
  row: Pick<WorkerFingerprint, 'buildId' | 'sdkVersion'>,
  dominant: Pick<WorkerFingerprintSummary, 'buildId' | 'sdkVersion'> | null,
): boolean {
  if (!dominant) return false
  return row.buildId !== dominant.buildId || row.sdkVersion !== dominant.sdkVersion
}

export function filterWorkerFingerprints(
  rows: WorkerFingerprint[],
  filter: FingerprintDrillFilter,
  dominant: WorkerFingerprintSummary | null,
): WorkerFingerprint[] {
  if (!filter) return rows
  if (filter.mode === 'drifted') {
    if (!dominant) return []
    return rows.filter(
      (row) =>
        (row.status === 'ONLINE' || row.status === 'DRAINING') &&
        isDriftedFingerprint(row, dominant),
    )
  }
  return rows.filter(
    (row) => row.buildId === filter.buildId && row.sdkVersion === filter.sdkVersion,
  )
}

export function summarizeWorkerFingerprints(
  rows: WorkerFingerprint[],
  summary: WorkerFingerprintSummary[],
) {
  const activeRows = rows.filter((row) => row.status === 'ONLINE' || row.status === 'DRAINING')
  const dominant = findDominantFingerprint(summary)
  const drifted = dominant
    ? activeRows.filter((row) => isDriftedFingerprint(row, dominant)).length
    : 0
  return {
    total: rows.length,
    online: rows.filter((row) => row.status === 'ONLINE').length,
    draining: rows.filter((row) => row.status === 'DRAINING').length,
    offline: rows.filter((row) => row.status === 'OFFLINE' || row.status === 'DECOMMISSIONED')
      .length,
    versions: summary.length,
    dominantBuild: dominant?.buildId || '—',
    dominantSdk: dominant?.sdkVersion || '—',
    drifted,
  }
}
