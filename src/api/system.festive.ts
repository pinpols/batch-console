import type { AxiosRequestConfig } from 'axios'
import { get, put } from '@/api/client'
import type { components } from '@/types/api.generated'

/** 复用 OpenAPI 生成类型（与后端 FestiveConfigResponse / UpdateFestiveConfigRequest 对齐）。 */
export type FestiveConfig = components['schemas']['FestiveConfigResponse']
export type UpdateFestiveConfigRequest = components['schemas']['UpdateFestiveConfigRequest']

/** GET /api/console/system/festive-config — 全站节日氛围总开关（permitAll，静默不弹错） */
export async function getFestiveConfig(): Promise<FestiveConfig> {
  const cfg = { _silent: true } as AxiosRequestConfig
  const data = await get<Partial<FestiveConfig> | null>(
    '/api/console/system/festive-config',
    undefined,
    cfg,
  )
  return normalize(data)
}

/** PUT /api/console/admin/system/festive-config — 管理员切换全站节日氛围总开关 */
export async function updateFestiveConfig(
  body: UpdateFestiveConfigRequest,
): Promise<FestiveConfig> {
  const data = await put<Partial<FestiveConfig> | null>(
    '/api/console/admin/system/festive-config',
    body,
  )
  return normalize(data)
}

function normalize(data: Partial<FestiveConfig> | null): FestiveConfig {
  return {
    enabled: data?.enabled ?? true,
    updatedBy: data?.updatedBy ?? null,
    updatedAt: data?.updatedAt ?? null,
  }
}
