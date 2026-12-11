import type { components } from '@/types/api.generated'

type BackendMaintenanceStatus = components['schemas']['MaintenanceStatus']
export type MaintenanceStatus = Omit<
  BackendMaintenanceStatus,
  'message' | 'etaAt' | 'startsAt' | 'active' | 'affectedServices' | 'version' | 'updatedAt'
> & {
  active: boolean
  startsAt: string | null
  message: string | null
  etaAt: string | null
  affectedServices: string[]
  version: number | null
  updatedAt: string | null
}

export type SystemOverallStatus =
  components['schemas']['ConsoleSystemStatusResponse']['overallStatus']
export type SystemComponentGroup = components['schemas']['SystemComponentStatus']['group']
export type SystemComponentHealth = components['schemas']['SystemComponentStatus']['status']
export type SystemComponentStatus = components['schemas']['SystemComponentStatus']
export type SystemStatusEvent = components['schemas']['SystemStatusEvent']

export interface ConsoleSystemStatusResponse {
  overallStatus: SystemOverallStatus
  checkedAt: string
  cacheTtlSeconds: number
  maintenance: MaintenanceStatus
  components: SystemComponentStatus[]
  recentEvents: SystemStatusEvent[]
}
