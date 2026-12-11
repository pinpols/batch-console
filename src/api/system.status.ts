import type { AxiosRequestConfig } from 'axios'
import { get } from '@/api/client'
import type { ConsoleSystemStatusResponse } from '@/types/systemStatus'

export type {
  ConsoleSystemStatusResponse,
  SystemComponentGroup,
  SystemComponentHealth,
  SystemComponentStatus,
  SystemOverallStatus,
  SystemStatusEvent,
} from '@/types/systemStatus'

/** GET /api/console/system/status — 聚合平台控制面、执行器集群、基础设施与维护状态（全角色只读）。 */
export async function getSystemStatus(options?: {
  tenantId?: string
  refresh?: boolean
  silent?: boolean
}): Promise<ConsoleSystemStatusResponse> {
  const params: Record<string, string | boolean> = {}
  if (options?.tenantId) params.tenantId = options.tenantId
  if (options?.refresh) params.refresh = true
  const cfg = (options?.silent ? { _silent: true } : undefined) as AxiosRequestConfig | undefined
  const raw = await get<Partial<ConsoleSystemStatusResponse> | null>(
    '/api/console/system/status',
    params,
    cfg,
  )
  const m = raw?.maintenance
  return {
    overallStatus: raw?.overallStatus ?? 'OPERATIONAL',
    checkedAt: raw?.checkedAt ?? new Date().toISOString(),
    cacheTtlSeconds: raw?.cacheTtlSeconds ?? 10,
    maintenance: {
      enabled: !!m?.enabled,
      active: m?.active ?? !!m?.enabled,
      readOnly: !!m?.readOnly,
      message: m?.message ?? null,
      etaAt: m?.etaAt ?? null,
      startsAt: m?.startsAt ?? null,
      affectedServices: Array.isArray(m?.affectedServices) ? m.affectedServices : [],
      version: m?.version ?? null,
      updatedAt: m?.updatedAt ?? null,
    },
    components: Array.isArray(raw?.components) ? raw.components : [],
    recentEvents: Array.isArray(raw?.recentEvents) ? raw.recentEvents : [],
  }
}
