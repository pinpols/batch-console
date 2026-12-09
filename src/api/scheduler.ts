import { get, post } from '@/api/client'
import type { AxiosRequestConfig } from 'axios'
import type {
  ConsoleSchedulerSnapshotHistoryResponse,
  ConsoleSchedulerSnapshotResponse,
  SchedulerCommandResponse,
} from '@/types/console-api'
import type { components } from '@/types/api.generated'

type TriggerActionResponse = components['schemas']['TriggerActionResponse']

export function getSchedulerSnapshot(tenantId: string, silent = false) {
  const config = silent ? ({ _silent: true } as AxiosRequestConfig) : undefined
  return get<ConsoleSchedulerSnapshotResponse>(
    '/api/console/scheduler/snapshot',
    { tenantId },
    config,
  )
}

export function getSchedulerSnapshotHistory(tenantId: string, limit?: number, silent = false) {
  const config = silent ? ({ _silent: true } as AxiosRequestConfig) : undefined
  return get<ConsoleSchedulerSnapshotHistoryResponse[]>(
    '/api/console/scheduler/snapshot/history',
    {
      tenantId,
      ...(limit != null ? { limit } : {}),
    },
    config,
  )
}

/** GET /api/console/scheduler/status */
export function getSchedulerStatus(silent = false) {
  const config = silent ? ({ _silent: true } as AxiosRequestConfig) : undefined
  return get<SchedulerCommandResponse>('/api/console/scheduler/status', undefined, config)
}

/** POST /api/console/scheduler/pause-all */
export function pauseAllSchedulers() {
  return post<SchedulerCommandResponse>('/api/console/scheduler/pause-all', undefined)
}

/** POST /api/console/scheduler/resume-all */
export function resumeAllSchedulers() {
  return post<SchedulerCommandResponse>('/api/console/scheduler/resume-all', undefined)
}

/** POST /api/console/scheduler/pause-tenant */
export function pauseTenantSchedulers(tenantId: string) {
  return post<TriggerActionResponse>('/api/console/scheduler/pause-tenant', undefined, {
    params: { tenantId },
  })
}

/** POST /api/console/scheduler/resume-tenant */
export function resumeTenantSchedulers(tenantId: string) {
  return post<TriggerActionResponse>('/api/console/scheduler/resume-tenant', undefined, {
    params: { tenantId },
  })
}
