import type { Pinia } from 'pinia'

export interface AppMaintenanceNotice {
  enabled: boolean
  active: boolean
  readOnly: boolean
  adminBypass?: boolean
  message?: string | null
  etaAt?: string | null
  affectedServices?: string[]
  version?: number | null
  updatedAt?: string | null
}

export interface AppRuntimeBridge {
  isWritesFrozen: (pinia: Pinia) => boolean
  setMaintenance: (notice: AppMaintenanceNotice) => void
  addDegradationSource: (source: string) => void
}

let activeBridge: AppRuntimeBridge | null = null

/** 由 stores/app 模块加载时注册，避免 api/interceptors 反向依赖 Pinia Store。 */
export function registerAppRuntimeBridge(bridge: AppRuntimeBridge): void {
  activeBridge = bridge
}

export function isAppWritesFrozen(pinia: Pinia): boolean {
  return activeBridge?.isWritesFrozen(pinia) ?? false
}

export function notifyAppMaintenance(notice: AppMaintenanceNotice): void {
  activeBridge?.setMaintenance(notice)
}

export function notifyAppDegradationSource(source: string): void {
  activeBridge?.addDegradationSource(source)
}
