import type { ConsoleWorkerRegistryResponse } from '@/types/console-api'

/** Worker 卡片的纯展示计算：与状态、i18n 解耦，便于单独测试。 */

export function cardStateClassOf(status: string | null | undefined): string {
  const normalized = String(status ?? '')
    .trim()
    .toUpperCase()
  if (normalized === 'DRAINING') return 'wk-card--draining'
  if (normalized === 'OFFLINE' || normalized === 'DECOMMISSIONED') return 'wk-card--offline'
  return ''
}

/** mini bar 相对当前筛选结果的负载峰值；后端没有容量分母，不编造 x/y。 */
export function workerLoadPeakOf(workers: readonly ConsoleWorkerRegistryResponse[]): number {
  return workers.reduce((peak, worker) => Math.max(peak, Number(worker.currentLoad ?? 0)), 0)
}

export function loadBarWidthOf(row: ConsoleWorkerRegistryResponse, peak: number): string {
  const load = Number(row.currentLoad ?? 0)
  if (!peak || !Number.isFinite(load) || load <= 0) return '0%'
  return `${Math.min(100, Math.round((load / peak) * 100))}%`
}

export type HeartbeatUnit = 'seconds' | 'minutes' | 'hours'

export interface WorkerFilterInput {
  workerGroup: string
  status: string
  keyword: string
}

/** 状态分段配色：在线成功、下线中警告、离线危险，其余中性。 */
export function workerStatusTone(value: string): 'success' | 'warning' | 'danger' | 'muted' {
  if (value === 'ONLINE') return 'success'
  if (value === 'DRAINING') return 'warning'
  if (value === 'OFFLINE') return 'danger'
  return 'muted'
}

/**
 * Worker 列表筛选：分组精确匹配，状态支持 CSV 多值（如 "OFFLINE,DECOMMISSIONED"，
 * 与统计卡的离线口径一致），关键字按 workerCode 包含匹配。
 */
export function filterWorkers(
  workers: readonly ConsoleWorkerRegistryResponse[],
  filters: WorkerFilterInput,
): ConsoleWorkerRegistryResponse[] {
  const group = filters.workerGroup.trim()
  const keyword = filters.keyword.trim()
  const wanted = new Set(
    filters.status
      .split(',')
      .map((status) => status.trim().toUpperCase())
      .filter(Boolean),
  )
  return workers.filter((worker) => {
    if (group && String(worker.workerGroup ?? '') !== group) return false
    if (wanted.size && !wanted.has(String(worker.status ?? '').toUpperCase())) return false
    if (keyword && !String(worker.workerCode ?? '').includes(keyword)) return false
    return true
  })
}

/** 按状态统计 Worker 数量；OFFLINE 与 DECOMMISSIONED 统一计入离线。 */
export function countWorkerStatuses(workers: readonly ConsoleWorkerRegistryResponse[]) {
  const isOffline = (status: string | null | undefined) =>
    ['OFFLINE', 'DECOMMISSIONED'].includes(String(status ?? '').toUpperCase())
  return {
    online: workers.filter((w) => String(w.status ?? '').toUpperCase() === 'ONLINE').length,
    draining: workers.filter((w) => String(w.status ?? '').toUpperCase() === 'DRAINING').length,
    offline: workers.filter((w) => isOffline(w.status)).length,
  }
}

/** 离线 Worker 的展示名，按 workerCode 优先、workerGroup 兜底。 */
export function offlineWorkerLabels(
  workers: readonly ConsoleWorkerRegistryResponse[],
  unknownLabel: string,
): string[] {
  const isOffline = (status: string | null | undefined) =>
    ['OFFLINE', 'DECOMMISSIONED'].includes(String(status ?? '').toUpperCase())
  return workers
    .filter((w) => isOffline(w.status))
    .map((w) => String(w.workerCode ?? w.workerGroup ?? unknownLabel))
}

/** 心跳相对时间拆成单位与数值，文案由调用方按 i18n 拼装。 */
export function heartbeatAgoOf(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return null
  const diff = now - new Date(iso).getTime()
  if (!Number.isFinite(diff) || diff < 0) return null
  const seconds = Math.floor(diff / 1000)
  if (seconds < 60) return { unit: 'seconds' as HeartbeatUnit, value: seconds }
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return { unit: 'minutes' as HeartbeatUnit, value: minutes }
  return { unit: 'hours' as HeartbeatUnit, value: Math.floor(minutes / 60) }
}

/** 把 "OFFLINE,DECOMMISSIONED" 这类 CSV 状态解析成去重后的编码列表。 */
export function parseWorkerStatusCodes(raw: string): string[] {
  const codes = raw
    .split(',')
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean)
  return Array.from(new Set(codes))
}
