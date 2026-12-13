import type { TenantPackageColumnGuide, TenantPackageSheetGuide } from '@/api/tenantPackageExcel'
import type { PreviewErrorRow } from '@/composables/useImportWizard'

export interface PartitionedErrorColumns {
  /** 从错误消息中识别出的涉错列（按原列序排列） */
  flagged: string[]
  /** 其余未直接报错的列 */
  others: string[]
}

/** 构造 `sheetName -> columnName -> ColumnGuide` 的快速查表索引。 */
export function indexColumnGuides(
  sheets: TenantPackageSheetGuide[],
): Map<string, Map<string, TenantPackageColumnGuide>> {
  const index = new Map<string, Map<string, TenantPackageColumnGuide>>()
  for (const sheet of sheets) {
    if (!sheet.sheetName) continue
    const colMap = new Map<string, TenantPackageColumnGuide>()
    for (const col of sheet.columns ?? []) {
      if (col.columnName) colMap.set(col.columnName, col)
    }
    index.set(sheet.sheetName, colMap)
  }
  return index
}

/**
 * 将出错行的列拆分为「涉错列」和「其余列」，便于内联编辑时把出错字段置顶标红。
 * 匹配规则与后端 ConsoleExcelPreviewWorkbookSupport 保持一致（按词边界识别列名）。
 */
export function partitionErrorRowColumns(row: PreviewErrorRow): PartitionedErrorColumns {
  const columns = Object.keys(row.values)
  if (columns.length === 0 || row.messages.length === 0) {
    return { flagged: [], others: columns }
  }
  const combinedMessage = row.messages.join('\n')
  const matched = new Set<string>()
  for (const col of columns) {
    const escaped = col.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const pattern = new RegExp(`(^|[^A-Za-z0-9_])${escaped}([^A-Za-z0-9_]|$)`)
    if (pattern.test(combinedMessage)) matched.add(col)
  }
  if (matched.size === 0) {
    return { flagged: [], others: columns }
  }
  return {
    flagged: columns.filter((col) => matched.has(col)),
    others: columns.filter((col) => !matched.has(col)),
  }
}

/** 将字节数格式化为紧凑的可读文件大小（如 128 KB / 2.4 MB）。 */
export function formatWorkbookFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return ''
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`
  const mb = kb / 1024
  return `${mb.toFixed(1)} MB`
}
