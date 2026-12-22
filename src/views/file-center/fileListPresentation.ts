import { estimateRowActionsColumnWidth } from '@/components/common/rowActions'

interface FileListColumnDef {
  key: string
  label: string
  defaultHidden?: boolean
}

interface FileListFilterState {
  fileStatus: string
  bizType: string
  fileName: string
  traceId: string
  fileId: string
  arrivalToday: boolean
}


export function buildFileListColumnDefs(t: (key: string) => string): FileListColumnDef[] {
  return [
    { key: 'id', label: 'ID', defaultHidden: true },
    { key: 'fileName', label: t('fileList.fileName') },
    { key: 'bizType', label: t('fileList.bizType') },
    { key: 'bizDate', label: t('fileList.bizDate') },
    { key: 'createdAt', label: t('fileList.colArrivedAt') },
    { key: 'traceId', label: t('fileList.trace'), defaultHidden: true },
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
