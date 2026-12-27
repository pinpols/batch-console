import { estimateRowActionsColumnWidth } from '@/components/common/rowActions'
import type { RowAction } from '@/components/common/RowActions.vue'

interface FileListColumnDef {
  key: string
  label: string
  defaultHidden?: boolean
  showAbove?: 'xl' | 'xxl'
}

interface FileListFilterState {
  fileStatus: string
  bizType: string
  fileName: string
  traceId: string
  fileId: string
  arrivalToday: boolean
}

export interface FileListRouteQueryFilters {
  fileId: string
  traceId: string
  fileStatus: string
  arrivalToday: boolean
}

export function parseFileListRouteQuery(query: Record<string, unknown>): FileListRouteQueryFilters {
  const pick = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
  const arrivalTodayRaw = pick(query.arrivalToday)
  return {
    fileId: pick(query.fileId),
    traceId: pick(query.traceId),
    fileStatus: pick(query.fileStatus),
    arrivalToday: arrivalTodayRaw === '1' || arrivalTodayRaw === 'true',
  }
}

export function applyFileListRouteQuery(
  query: Record<string, unknown>,
  filters: FileListFilterState & { startDate: string; endDate: string },
): { changed: boolean; clearDateRange: boolean } {
  const next = parseFileListRouteQuery(query)
  if (!next.traceId && !next.fileId && !next.fileStatus && !next.arrivalToday) {
    return { changed: false, clearDateRange: false }
  }
  const unchanged =
    next.traceId === filters.traceId &&
    next.fileId === filters.fileId &&
    (!next.fileStatus || next.fileStatus === filters.fileStatus) &&
    (!next.arrivalToday || filters.arrivalToday)
  if (unchanged) return { changed: false, clearDateRange: false }
  let clearDateRange = false
  if (next.traceId || next.fileId) {
    filters.traceId = next.traceId
    filters.fileId = next.fileId
    filters.arrivalToday = false
    filters.startDate = ''
    filters.endDate = ''
    clearDateRange = true
  }
  if (next.fileStatus) filters.fileStatus = next.fileStatus
  if (next.arrivalToday) {
    filters.arrivalToday = true
    filters.startDate = ''
    filters.endDate = ''
    clearDateRange = true
  }
  return { changed: true, clearDateRange }
}

export function buildFileListColumnDefs(t: (key: string) => string): FileListColumnDef[] {
  return [
    { key: 'id', label: 'ID', defaultHidden: true },
    { key: 'fileName', label: t('fileList.fileName') },
    { key: 'bizType', label: t('fileList.bizType') },
    { key: 'bizDate', label: t('fileList.bizDate') },
    { key: 'createdAt', label: t('fileList.colArrivedAt') },
    { key: 'traceId', label: t('fileList.trace'), defaultHidden: true, showAbove: 'xl' },
  ]
}

export function buildFileListDateRangeItems(t: (key: string) => string) {
  return [
    { value: 'today', label: t('dateRangePicker.today'), tone: 'info' },
    { value: '7d', label: t('dateRangePicker.last7d'), tone: 'neutral' },
    { value: '30d', label: t('dateRangePicker.last30d'), tone: 'neutral' },
    { value: 'all', label: t('common.all'), tone: 'muted' },
  ] as const
}

export function resolveFileListActiveSummaryKey(filters: {
  fileStatus: string
  arrivalToday: boolean
}): string {
  if (filters.fileStatus === 'RECEIVED') return 'RECEIVED'
  if (filters.fileStatus === 'LOADED') return 'LOADED'
  if (filters.fileStatus === 'FAILED') return 'FAILED'
  const todaySummaryIsActive = !filters.fileStatus && filters.arrivalToday
  return todaySummaryIsActive ? 'today' : ''
}

export function hasFileListFilters(filters: FileListFilterState): boolean {
  return Boolean(
    filters.fileStatus ||
    filters.bizType ||
    filters.fileName ||
    filters.traceId ||
    filters.fileId ||
    filters.arrivalToday,
  )
}

export function resolveFileListActionColumnWidth(
  t: (key: string) => string,
  canMutate: boolean,
): number {
  const actions: Array<{ key: string; label: string; primary?: boolean; danger?: boolean }> = [
    { key: 'detail', label: t('fileList.actionDetail'), primary: true },
    { key: 'audit', label: t('fileList.actionAudit') },
    { key: 'download', label: t('fileList.actionDownload') },
  ]
  if (canMutate) {
    actions.push({ key: 'redispatch', label: t('fileList.actionRedispatch') })
    actions.push({ key: 'archive', label: t('fileList.actionArchive'), danger: true })
  }
  const estimated = estimateRowActionsColumnWidth(actions, { moreLabel: t('rowActions.more') })
  return Math.max(216, estimated)
}

export function buildFileListRowActions(
  t: (key: string) => string,
  canMutate: boolean,
  handlers: {
    detail: () => void
    audit: () => void
    download: () => void
    redispatch: () => void
    archive: () => void
  },
): RowAction[] {
  const actions: RowAction[] = [
    { key: 'detail', label: t('fileList.actionDetail'), primary: true, onClick: handlers.detail },
    { key: 'audit', label: t('fileList.actionAudit'), onClick: handlers.audit },
    { key: 'download', label: t('fileList.actionDownload'), onClick: handlers.download },
  ]
  if (canMutate) {
    actions.push({
      key: 'redispatch',
      label: t('fileList.actionRedispatch'),
      divided: true,
      onClick: handlers.redispatch,
    })
    actions.push({
      key: 'archive',
      label: t('fileList.actionArchive'),
      danger: true,
      onClick: handlers.archive,
    })
  }
  return actions
}

export function resolveFileListDateRangeSegment(
  range: [string, string] | null,
  today: string,
  last7d: [string, string],
  last30d: [string, string],
): string {
  if (!range || !range[0] || !range[1]) return 'all'
  if (range[0] === today && range[1] === today) return 'today'
  if (range[0] === last7d[0] && range[1] === last7d[1]) return '7d'
  if (range[0] === last30d[0] && range[1] === last30d[1]) return '30d'
  return 'custom'
}

/** 按 tenantId::fileId 对文件写操作加并发互斥锁，并在确认后复核租户与可写状态。 */
export function createFileMutationRunner(deps: {
  getCurrentTenantId: () => string
  canMutate: () => boolean
  onSuccess: (msg: string) => Promise<void>
}) {
  const actingKeys = new Set<string>()
  return async (
    row: { id: number; tenantId?: string },
    confirm: () => Promise<unknown>,
    mutate: (tenantId: string) => Promise<unknown>,
    successMsg: string,
  ) => {
    const targetTenant = row.tenantId ?? deps.getCurrentTenantId()
    const lockKey = `${targetTenant}::${row.id}`
    if (actingKeys.has(lockKey)) return
    actingKeys.add(lockKey)
    try {
      await confirm()
      if (deps.getCurrentTenantId() !== targetTenant || !deps.canMutate()) return
      await mutate(targetTenant)
      await deps.onSuccess(successMsg)
    } catch {
      /* cancel */
    } finally {
      actingKeys.delete(lockKey)
    }
  }
}
