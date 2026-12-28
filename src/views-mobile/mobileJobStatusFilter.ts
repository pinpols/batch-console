export const FAILED_JOB_STATUS_CSV = 'FAILED,PARTIAL_FAILED'
export const FAILED_JOB_STATUS_SET = new Set(['FAILED', 'PARTIAL_FAILED'])

export interface MobileJobStatusFilter {
  /** 页签高亮值（RUNNING / FAILED / SUCCESS / ''） */
  tab: string
  /** 显式单值深链状态（如 PARTIAL_FAILED / CANCELLED），不可静默扩大为失败分组 */
  explicitStatus: string
  /** 显式多值 CSV 深链状态（如 RUNNING,SUCCESS 或 FAILED,PARTIAL_FAILED） */
  explicitStatuses: string
}

function normalizeCsv(raw: string): string {
  return raw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .join(',')
}

/**
 * 解析手机作业列表初始状态筛选：
 * - `statuses=FAILED,PARTIAL_FAILED`（概览失败卡）→ 高亮 FAILED 页签并查双失败态
 * - 其余显式 `statuses=...`（如 `RUNNING,SUCCESS`）→ 完整保留原始 CSV，不丢弃
 * - 显式 `status=PARTIAL_FAILED` 等非页签单值 → 精确按单值查询，不静默扩大为双失败态
 */
export function resolveInitialMobileJobStatus(
  rawStatus: string,
  rawStatuses: string,
): MobileJobStatusFilter {
  const statuses = normalizeCsv(rawStatuses)
  if (statuses) {
    const parts = statuses.split(',')
    const isOverviewFailedGroup =
      parts.length === 2 && parts.every((s) => FAILED_JOB_STATUS_SET.has(s))
    if (isOverviewFailedGroup) {
      return { tab: 'FAILED', explicitStatus: '', explicitStatuses: FAILED_JOB_STATUS_CSV }
    }
    if (parts.length === 1 && ['RUNNING', 'FAILED', 'SUCCESS'].includes(parts[0])) {
      return { tab: parts[0], explicitStatus: '', explicitStatuses: '' }
    }
    return { tab: '', explicitStatus: '', explicitStatuses: statuses }
  }
  const single = rawStatus.trim().toUpperCase()
  if (!single) return { tab: '', explicitStatus: '', explicitStatuses: '' }
  if (single === 'RUNNING' || single === 'SUCCESS') {
    return { tab: single, explicitStatus: '', explicitStatuses: '' }
  }
  // 显式单值 status=FAILED / status=PARTIAL_FAILED 严格保留单值，不扩大为双失败态；
  // 概览失败卡统一传 statuses=FAILED,PARTIAL_FAILED 才命中双失败分组
  return { tab: '', explicitStatus: single, explicitStatuses: '' }
}

/** 构造发往后端 `GET /api/console/queries/instances` 的状态参数。 */
export function buildMobileJobStatusParam(filter: MobileJobStatusFilter): {
  instanceStatus?: string
  instanceStatuses?: string
} {
  if (filter.explicitStatuses) return { instanceStatuses: filter.explicitStatuses }
  if (filter.explicitStatus) return { instanceStatus: filter.explicitStatus }
  if (filter.tab === 'FAILED') return { instanceStatuses: FAILED_JOB_STATUS_CSV }
  return filter.tab ? { instanceStatus: filter.tab } : {}
}

/** 本地精确过滤判断（用于按 instanceNo 搜索时过滤当前状态条件）。 */
export function matchesMobileJobStatus(
  rowStatus: string | null | undefined,
  filter: MobileJobStatusFilter,
): boolean {
  const normalized = String(rowStatus ?? '').toUpperCase()
  if (filter.explicitStatuses) {
    return filter.explicitStatuses.split(',').includes(normalized)
  }
  if (filter.explicitStatus) return normalized === filter.explicitStatus
  if (!filter.tab) return true
  if (filter.tab === 'FAILED') return FAILED_JOB_STATUS_SET.has(normalized)
  return normalized === filter.tab
}

export interface MobileJobRouteQueryInput {
  currentQuery: Record<string, unknown>
  filter: MobileJobStatusFilter
  exactJobCode: string
  explicitTraceId: string
  searchKeyword: string
  isTraceId: (value: string) => boolean
  startDate: string
  endDate: string
  slaBreached: boolean
}

/** 同步手机作业列表当前筛选条件到 URL query，确保刷新页面不丢失条件。 */
export function buildMobileJobRouteQuery(input: MobileJobRouteQueryInput): Record<string, string> {
  const q: Record<string, unknown> = { ...input.currentQuery }
  for (const key of [
    'status',
    'statuses',
    'jobCode',
    'exactJobCode',
    'traceId',
    'startDate',
    'endDate',
    'slaBreached',
  ]) {
    delete q[key]
  }
  if (input.filter.explicitStatuses) q.statuses = input.filter.explicitStatuses
  else if (input.filter.explicitStatus) q.status = input.filter.explicitStatus
  else if (input.filter.tab === 'FAILED') q.statuses = FAILED_JOB_STATUS_CSV
  else if (input.filter.tab) q.status = input.filter.tab

  const trimmedKw = input.searchKeyword.trim()
  if (input.exactJobCode) q.exactJobCode = input.exactJobCode
  else if (input.explicitTraceId) q.traceId = input.explicitTraceId
  else if (trimmedKw) {
    if (input.isTraceId(trimmedKw)) q.traceId = trimmedKw
    else q.jobCode = trimmedKw
  }
  if (input.startDate) q.startDate = input.startDate
  if (input.endDate) q.endDate = input.endDate
  if (input.slaBreached) q.slaBreached = '1'
  return q as Record<string, string>
}
