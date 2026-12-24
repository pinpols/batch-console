import { get } from '@/api/client'
import type { components } from '@/types/api.generated'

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

export type StalePipelineItem = components['schemas']['StalePipelineItem']
export type StalePipelinesResponse = components['schemas']['StalePipelinesResponse']
export type ArchivePolicyItem = components['schemas']['ArchivePolicyItem']
export type PartitionedTableItem = components['schemas']['PartitionedTableItem']
export type StorageRetentionResponse = components['schemas']['StorageRetentionResponse']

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
