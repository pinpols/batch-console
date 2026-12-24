import { get } from '@/api/client'

/** GET /api/console/ops/cluster-diagnostic */
export function getClusterDiagnostic(tenantId: string) {
  return get<unknown>('/api/console/ops/cluster-diagnostic', { tenantId })
}

/** GET /api/console/ops/cluster-diagnostic/shedlock */
export function getShedLockStatus(tenantId: string) {
  return get<unknown>('/api/console/ops/cluster-diagnostic/shedlock', { tenantId })
}

/** GET /api/console/ops/cluster-diagnostic/workers */
export function getWorkerConsistency(tenantId: string) {
  return get<unknown>('/api/console/ops/cluster-diagnostic/workers', { tenantId })
}

/** GET /api/console/ops/cluster-diagnostic/outbox */
export function getOutboxHealth(tenantId: string) {
  return get<unknown>('/api/console/ops/cluster-diagnostic/outbox', { tenantId })
}

/** GET /api/console/ops/cluster-diagnostic/terminal-children */
export function getTerminalChildrenHealth(tenantId: string) {
  return get<unknown>('/api/console/ops/cluster-diagnostic/terminal-children', { tenantId })
}

export interface StalePipelineItem {
  id: number
  jobCode: string
  pipelineType: string
  startedAt: string
  ageSeconds: number
}

export interface StalePipelinesResponse {
  staleCount: number
  maxAgeSeconds: number
  items: StalePipelineItem[]
  healthy: boolean
}

export interface ArchivePolicyItem {
  targetTable: string
  policyRows: number
  archiveEnabledRows: number
  cleanupEnabledRows: number
  minRetentionDays: number | null
}

export interface PartitionedTableItem {
  tableName: string
  partitionCount: number
  latestPartitionName: string | null
  estimatedRows: number
}

export interface StorageRetentionResponse {
  oldTerminalJobInstances: number
  oldPublishedOutboxEvents: number
  runtimeThresholdDays: number
  outboxThresholdDays: number
  missingPolicyTables: string[]
  archivePolicies: ArchivePolicyItem[]
  partitionedTables: PartitionedTableItem[]
  healthy: boolean
}

/** GET /api/console/ops/cluster-diagnostic/stale-pipelines */
export function getStalePipelinesHealth(tenantId: string, maxAgeSeconds?: number) {
  return get<StalePipelinesResponse>('/api/console/ops/cluster-diagnostic/stale-pipelines', {
    tenantId,
    ...(maxAgeSeconds != null ? { maxAgeSeconds } : {}),
  })
}

/** GET /api/console/ops/cluster-diagnostic/storage-retention */
export function getStorageRetentionHealth(tenantId: string) {
  return get<StorageRetentionResponse>('/api/console/ops/cluster-diagnostic/storage-retention', {
    tenantId,
  })
}

/** GET /api/console/ops/cluster-diagnostic/instances/{id} */
export function diagnoseJobInstance(instanceId: number, tenantId: string) {
  return get<Record<string, unknown>>(
    `/api/console/ops/cluster-diagnostic/instances/${instanceId}`,
    {
      tenantId,
    },
  )
}
