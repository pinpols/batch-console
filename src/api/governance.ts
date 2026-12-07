import { del, get, patch, post, put } from '@/api/client'
import { fetchAllPageItems } from '@/api/adapters'
import type { components } from '@/types/api.generated'

/**
 * 治理列表（queues / batch-windows / calendars / quota-policies）：OpenAPI 多为分页 JSON，
 * 此处用 `fetchAllPageItems` 在客户端聚合成全量数组；节假日 `listCalendarHolidays` 为单次全量列表。
 * 上述 list 方法不向服务端传 UI 的 pageNo；表格分页在页面内用 `toPageResult` 完成。
 */
type RawRow = Record<string, unknown>

export interface GovernanceQueueRow {
  id: number
  tenantId: string
  queueCode: string
  queueName: string
  queueType: string
  fairShareGroup: string
  concurrentCap: number | null
  burstLimit: number | null
  enabled: boolean
  updatedAt: string
}

/** 复用 OpenAPI 生成类型(create 超集,update 调用复用同体)。重新生成:`npm run gen:api`。 */
export type GovernanceQueueSavePayload = components['schemas']['ResourceQueueCreateRequest']

export interface GovernanceBatchWindowRow {
  id: number
  tenantId: string
  windowCode: string
  windowName: string
  timezone: string
  startTime: string
  endTime: string
  endStrategy: string
  crossDayPolicy: string
  outOfWindowAction: string
  allowCrossDay: boolean
  enabled: boolean
  description: string
  updatedAt: string
}

/** 复用 OpenAPI 生成类型(create 超集,update 调用复用同体)。 */
export type GovernanceBatchWindowSavePayload = components['schemas']['BatchWindowCreateRequest']

export interface GovernanceCalendarRow {
  id: number
  tenantId: string
  calendarCode: string
  calendarName: string
  timezone: string
  enabled: boolean
  updatedAt: string
}

/** 复用 OpenAPI 生成类型(BE create/update 同体 CalendarSaveRequest)。 */
export type GovernanceCalendarSavePayload = components['schemas']['CalendarSaveRequest']

export interface GovernanceCalendarHolidayRow {
  id: number
  holidayDate: string
  holidayName: string
  holidayType: string
  description: string
}

export interface GovernanceCalendarHolidaySavePayload {
  tenantId: string
  bizDate: string
  dayType: string
  holidayName?: string
  description?: string
}

export interface GovernanceCalendarHolidayBatchItem {
  bizDate: string
  dayType: string
  holidayName?: string
  description?: string
}

export interface GovernanceCalendarHolidayBatchPayload {
  tenantId: string
  items: GovernanceCalendarHolidayBatchItem[]
}

export interface GovernanceQuotaPolicyRow {
  id: number
  tenantId: string
  policyCode: string
  fairShareWeight: number | null
  maxRunningJobsPerTenant: number | null
  maxPartitionsPerTenant: number | null
  maxQpsPerTenant: number | null
  enabled: boolean
  description: string
  updatedAt: string
}

/** 复用 OpenAPI 生成类型(BE create/update 同体 QuotaPolicySaveRequest)。 */
export type GovernanceQuotaPolicySavePayload = components['schemas']['QuotaPolicySaveRequest']

export interface GovernanceAlertRoutingRow {
  id: number
  tenantId: string
  routeCode: string
  routeName: string
  team: string
  alertGroup: string
  severity: string
  receiver: string
  groupBy: string
  groupWaitSeconds: number | null
  groupIntervalSeconds: number | null
  repeatIntervalSeconds: number | null
  enabled: boolean
  description: string
  updatedAt: string
}

export interface GovernanceAlertRoutingSavePayload {
  tenantId: string
  routeCode: string
  routeName?: string
  team: string
  alertGroup?: string
  severity: string
  receiver: string
  groupBy?: string
  groupWaitSeconds?: number
  groupIntervalSeconds?: number
  repeatIntervalSeconds?: number
  enabled?: boolean
  description?: string
}

function readString(row: RawRow, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key]
    if (value == null) continue
    return String(value)
  }
  return ''
}

function readNumber(row: RawRow, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = row[key]
    if (value == null || value === '') continue
    const n = Number(value)
    if (Number.isFinite(n)) return n
  }
  return null
}

function readBoolean(row: RawRow, ...keys: string[]): boolean {
  for (const key of keys) {
    const value = row[key]
    if (typeof value === 'boolean') return value
    if (typeof value === 'string') {
      const trimmedValue = value.trim()
      const text = trimmedValue.toLowerCase()
      if (['true', '1', 'yes', 'y', 'enabled', 'on'].includes(text)) return true
      if (['false', '0', 'no', 'n', 'disabled', 'off'].includes(text)) return false
    }
    if (typeof value === 'number') return value !== 0
  }
  return false
}

function normalizeQueue(row: RawRow): GovernanceQueueRow {
  return {
    id: readNumber(row, 'id') ?? 0,
    tenantId: readString(row, 'tenantId', 'tenant_id'),
    queueCode: readString(row, 'queueCode', 'queue_code'),
    queueName: readString(row, 'queueName', 'queue_name', 'name'),
    queueType: readString(row, 'queueType', 'queue_type'),
    fairShareGroup: readString(row, 'fairShareGroup', 'fair_share_group'),
    concurrentCap: readNumber(
      row,
      'concurrentCap',
      'concurrent_cap',
      'maxRunningJobs',
      'maxConcurrentJobs',
    ),
    burstLimit: readNumber(row, 'burstLimit', 'burst_limit'),
    enabled: readBoolean(row, 'enabled'),
    updatedAt: readString(row, 'updatedAt', 'updated_at'),
  }
}

function normalizeBatchWindow(row: RawRow): GovernanceBatchWindowRow {
  return {
    id: readNumber(row, 'id') ?? 0,
    tenantId: readString(row, 'tenantId'),
    windowCode: readString(row, 'windowCode'),
    windowName: readString(row, 'windowName', 'name'),
    timezone: readString(row, 'timezone', 'timeZone'),
    startTime: readString(row, 'startTime'),
    endTime: readString(row, 'endTime'),
    endStrategy: readString(row, 'endStrategy'),
    crossDayPolicy: readString(row, 'crossDayPolicy', 'endStrategy'),
    outOfWindowAction: readString(row, 'outOfWindowAction'),
    allowCrossDay: readBoolean(row, 'allowCrossDay'),
    enabled: readBoolean(row, 'enabled'),
    description: readString(row, 'description'),
    updatedAt: readString(row, 'updatedAt'),
  }
}

function normalizeCalendar(row: RawRow): GovernanceCalendarRow {
  return {
    id: readNumber(row, 'id') ?? 0,
    tenantId: readString(row, 'tenantId', 'tenant_id'),
    calendarCode: readString(row, 'calendarCode', 'calendar_code'),
    calendarName: readString(row, 'calendarName', 'calendar_name', 'name'),
    timezone: readString(row, 'timezone', 'timeZone'),
    enabled: readBoolean(row, 'enabled'),
    updatedAt: readString(row, 'updatedAt', 'updated_at'),
  }
}

function normalizeHoliday(row: RawRow): GovernanceCalendarHolidayRow {
  return {
    id: readNumber(row, 'id', 'holidayId') ?? 0,
    holidayDate: readString(row, 'holidayDate', 'bizDate', 'biz_date'),
    holidayName: readString(row, 'holidayName', 'holiday_name', 'name'),
    holidayType: readString(row, 'holidayType', 'dayType', 'day_type'),
    description: readString(row, 'description'),
  }
}

function normalizeQuotaPolicy(row: RawRow): GovernanceQuotaPolicyRow {
  return {
    id: readNumber(row, 'id') ?? 0,
    tenantId: readString(row, 'tenantId', 'tenant_id'),
    policyCode: readString(row, 'policyCode', 'policy_code'),
    fairShareWeight: readNumber(row, 'fairShareWeight', 'fair_share_weight'),
    maxRunningJobsPerTenant: readNumber(
      row,
      'maxRunningJobsPerTenant',
      'max_running_jobs_per_tenant',
      'concurrentCap',
    ),
    maxPartitionsPerTenant: readNumber(row, 'maxPartitionsPerTenant', 'max_partitions_per_tenant'),
    maxQpsPerTenant: readNumber(row, 'maxQpsPerTenant', 'max_qps_per_tenant', 'qpsLimit'),
    enabled: readBoolean(row, 'enabled'),
    description: readString(row, 'description'),
    updatedAt: readString(row, 'updatedAt', 'updated_at'),
  }
}

function normalizeAlertRouting(row: RawRow): GovernanceAlertRoutingRow {
  return {
    id: readNumber(row, 'id') ?? 0,
    tenantId: readString(row, 'tenantId', 'tenant_id'),
    routeCode: readString(row, 'routeCode', 'route_code'),
    routeName: readString(row, 'routeName', 'route_name'),
    team: readString(row, 'team'),
    alertGroup: readString(row, 'alertGroup', 'alert_group'),
    severity: readString(row, 'severity'),
    receiver: readString(row, 'receiver'),
    groupBy: readString(row, 'groupBy', 'group_by'),
    groupWaitSeconds: readNumber(row, 'groupWaitSeconds', 'group_wait_seconds'),
    groupIntervalSeconds: readNumber(row, 'groupIntervalSeconds', 'group_interval_seconds'),
    repeatIntervalSeconds: readNumber(row, 'repeatIntervalSeconds', 'repeat_interval_seconds'),
    enabled: readBoolean(row, 'enabled'),
    description: readString(row, 'description'),
    updatedAt: readString(row, 'updatedAt', 'updated_at'),
  }
}

async function listGovernanceRows(
  url: string,
  tenantId: string,
  filters: Record<string, string | number | boolean | undefined>,
): Promise<RawRow[]> {
  return fetchAllPageItems<RawRow>(url, {
    tenantId,
    ...filters,
  })
}

export const governanceApi = {
  listQueues: async (
    tenantId: string,
    filters?: { queueCode?: string; queueType?: string; enabled?: boolean },
  ) => {
    const rows = await listGovernanceRows('/api/console/queues', tenantId, filters ?? {})
    return rows.map(normalizeQueue)
  },

  /** 显式设置目标 enabled 状态，不读取或反转服务端当前值。 */
  toggleQueue: (id: number, tenantId: string, enabled: boolean) =>
    patch<string>(`/api/console/queues/${id}/enabled`, { tenantId, enabled }),

  createQueue: (body: GovernanceQueueSavePayload) =>
    post<RawRow>('/api/console/queues', body).then(normalizeQueue),

  updateQueue: (id: number, body: GovernanceQueueSavePayload) =>
    put<RawRow>(`/api/console/queues/${id}`, body).then(normalizeQueue),

  listBatchWindows: async (
    tenantId: string,
    filters?: { windowCode?: string; enabled?: boolean },
  ) => {
    const rows = await listGovernanceRows('/api/console/batch-windows', tenantId, filters ?? {})
    return rows.map(normalizeBatchWindow)
  },

  /** 显式设置目标 enabled 状态，不读取或反转服务端当前值。 */
  toggleBatchWindow: (id: number, tenantId: string, enabled: boolean) =>
    patch<string>(`/api/console/batch-windows/${id}/enabled`, { tenantId, enabled }),

  createBatchWindow: (body: GovernanceBatchWindowSavePayload) =>
    post<RawRow>('/api/console/batch-windows', body).then(normalizeBatchWindow),

  updateBatchWindow: (id: number, body: GovernanceBatchWindowSavePayload) =>
    put<RawRow>(`/api/console/batch-windows/${id}`, body).then(normalizeBatchWindow),

  listCalendars: async (
    tenantId: string,
    filters?: { calendarCode?: string; enabled?: boolean },
  ) => {
    const rows = await listGovernanceRows('/api/console/calendars', tenantId, filters ?? {})
    return rows.map(normalizeCalendar)
  },

  /** 显式设置目标 enabled 状态，不读取或反转服务端当前值。 */
  toggleCalendar: (id: number, tenantId: string, enabled: boolean) =>
    patch<string>(`/api/console/calendars/${id}/enabled`, { tenantId, enabled }),

  createCalendar: (body: GovernanceCalendarSavePayload) =>
    post<RawRow>('/api/console/calendars', body).then(normalizeCalendar),

  updateCalendar: (id: number, body: GovernanceCalendarSavePayload) =>
    put<RawRow>(`/api/console/calendars/${id}`, body).then(normalizeCalendar),

  listCalendarHolidays: async (id: number, tenantId: string) => {
    const response = await get<RawRow[] | { items?: RawRow[] }>(
      `/api/console/calendars/${id}/holidays`,
      { tenantId },
    )
    const rows = Array.isArray(response) ? response : (response.items ?? [])
    return rows.map(normalizeHoliday)
  },

  importCalendarHolidays: (calendarId: number, body: GovernanceCalendarHolidayBatchPayload) =>
    post<void>(`/api/console/calendars/${calendarId}/holidays`, body),

  createCalendarHoliday: (calendarId: number, body: GovernanceCalendarHolidaySavePayload) =>
    post<void>(`/api/console/calendars/${calendarId}/holidays`, {
      tenantId: body.tenantId,
      items: [
        {
          bizDate: body.bizDate,
          dayType: body.dayType,
          holidayName: body.holidayName,
          description: body.description,
        },
      ],
    }),

  updateCalendarHoliday: (
    calendarId: number,
    holidayId: number,
    body: GovernanceCalendarHolidaySavePayload,
  ) =>
    put<RawRow>(`/api/console/calendars/${calendarId}/holidays/${holidayId}`, body).then(
      normalizeHoliday,
    ),

  listQuotaPolicies: async (
    tenantId: string,
    filters?: { policyCode?: string; enabled?: boolean },
  ) => {
    const rows = await listGovernanceRows('/api/console/quota-policies', tenantId, filters ?? {})
    return rows.map(normalizeQuotaPolicy)
  },

  /** 显式设置目标 enabled 状态，不读取或反转服务端当前值。 */
  toggleQuotaPolicy: (id: number, tenantId: string, enabled: boolean) =>
    patch<string>(`/api/console/quota-policies/${id}/enabled`, { tenantId, enabled }),

  createQuotaPolicy: (body: GovernanceQuotaPolicySavePayload) =>
    post<RawRow>('/api/console/quota-policies', body).then(normalizeQuotaPolicy),

  updateQuotaPolicy: (id: number, body: GovernanceQuotaPolicySavePayload) =>
    put<RawRow>(`/api/console/quota-policies/${id}`, body).then(normalizeQuotaPolicy),

  listAlertRoutings: async (
    tenantId: string,
    filters?: { routeCode?: string; team?: string; severity?: string; enabled?: boolean },
  ) => {
    const rows = await listGovernanceRows('/api/console/alert-routings', tenantId, filters ?? {})
    return rows.map(normalizeAlertRouting)
  },

  listAlertRoutingsPage: async (
    tenantId: string,
    filters: { keyword: string; enabled?: boolean; pageNo: number; pageSize: number },
  ) => {
    const page = await get<components['schemas']['ConsoleAlertRoutingConfigPageResponse']>(
      '/api/console/alert-routings',
      { tenantId, ...filters },
    )
    return { ...page, items: page.items.map(normalizeAlertRouting) }
  },

  createAlertRouting: (body: GovernanceAlertRoutingSavePayload) =>
    post<RawRow>('/api/console/alert-routings', body).then(normalizeAlertRouting),

  updateAlertRouting: (id: number, body: GovernanceAlertRoutingSavePayload) =>
    put<RawRow>(`/api/console/alert-routings/${id}`, body).then(normalizeAlertRouting),

  toggleAlertRouting: (id: number, tenantId: string, enabled: boolean) =>
    patch<string>(`/api/console/alert-routings/${id}/enabled`, { tenantId, enabled }),

  /** DELETE /api/console/calendars/{id}/holidays/{holidayId} */
  deleteCalendarHoliday: (calendarId: number, holidayId: number, tenantId: string) =>
    del<void>(`/api/console/calendars/${calendarId}/holidays/${holidayId}`, {
      params: { tenantId },
    }),
}
