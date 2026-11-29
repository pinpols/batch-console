import type { TenantPackageApplyResponse } from '@/api/tenantPackageExcel'
import type { PreviewErrorRow, SheetStats } from '@/composables/useImportWizard'

/**
 * 租户配置包各 Sheet 间的静态引用关系。
 * 后端预检仅返回行级错误，这里用于向前展示修复一处错误对下游 Sheet 的连带影响。
 */
export const SHEET_DEPENDENCY_GRAPH: ReadonlyArray<{ from: string; to: readonly string[] }> = [
  { from: 'resource-queue', to: ['job-definition'] },
  { from: 'business-calendar', to: ['job-definition'] },
  { from: 'batch-window', to: ['job-definition', 'workflow-node'] },
  { from: 'file-template-config', to: ['job-definition', 'pipeline-step-definition'] },
  { from: 'file-channel-config', to: ['pipeline-step-definition'] },
  { from: 'job-definition', to: ['pipeline-definition', 'workflow-node'] },
  { from: 'pipeline-definition', to: ['pipeline-step-definition', 'workflow-node'] },
  { from: 'workflow-definition', to: ['workflow-node', 'workflow-edge'] },
  { from: 'workflow-node', to: ['workflow-edge'] },
]

/** 将后端返回的 PascalCase / snake_case / 空格 Sheet 名归一化为 kebab-case。 */
export function normalizeSheetName(raw: string): string {
  const camelCaseSeparated = raw.replace(/([a-z0-9])([A-Z])/g, '$1-$2')
  const separatorsNormalized = camelCaseSeparated.replace(/[\s_]+/g, '-')
  return separatorsNormalized.toLowerCase()
}

/** 汇总所有存在预检错误的 Sheet 名称集合（已归一化）。 */
export function collectFailingSheets(
  sheetStats: readonly SheetStats[],
  errorRows: readonly PreviewErrorRow[],
): Set<string> {
  const failing = new Set<string>()
  for (const sheet of sheetStats) {
    if (sheet.invalid > 0) failing.add(normalizeSheetName(sheet.sheetName))
  }
  for (const row of errorRows) {
    failing.add(normalizeSheetName(row.sheetName))
  }
  return failing
}

/** 沿依赖边向后扩散，计算自身出错或受上游牵连的全部 Sheet 集合。 */
export function computeAffectedSheets(failingSheets: ReadonlySet<string>): Set<string> {
  const affected = new Set(failingSheets)
  let added = true
  while (added) {
    added = false
    for (const edge of SHEET_DEPENDENCY_GRAPH) {
      if (!affected.has(edge.from)) continue
      for (const target of edge.to) {
        if (!affected.has(target)) {
          affected.add(target)
          added = true
        }
      }
    }
  }
  return affected
}

/** 仅返回自身未出错但被上游错误牵连的下游 Sheet 列表。 */
export function computeDownstreamAtRisk(
  failingSheets: ReadonlySet<string>,
  affectedSheets: ReadonlySet<string>,
): string[] {
  return [...affectedSheets].filter((sheet) => !failingSheets.has(sheet))
}

const APPLY_BREAKDOWN_FIELDS: ReadonlyArray<
  readonly [string, keyof TenantPackageApplyResponse, keyof TenantPackageApplyResponse]
> = [
  ['resource-queue', 'resourceQueueInserted', 'resourceQueueUpdated'],
  ['business-calendar', 'businessCalendarInserted', 'businessCalendarUpdated'],
  ['batch-window', 'batchWindowInserted', 'batchWindowUpdated'],
  ['job-definition', 'jobInserted', 'jobUpdated'],
  ['file-channel-config', 'channelInserted', 'channelUpdated'],
  ['file-template-config', 'fileTemplateInserted', 'fileTemplateUpdated'],
  ['workflow-definition (+ nodes/edges)', 'workflowInserted', 'workflowUpdated'],
]

/** 将后端 apply 返回的实体新增/更新计数展平为非零明细行。 */
export function buildApplyBreakdownRows(
  applyResult: TenantPackageApplyResponse | null,
): Array<{ entity: string; inserted: number; updated: number }> {
  if (!applyResult) return []
  return APPLY_BREAKDOWN_FIELDS.map(([entity, insertKey, updateKey]) => ({
    entity,
    inserted: Number(applyResult[insertKey] ?? 0),
    updated: Number(applyResult[updateKey] ?? 0),
  })).filter((row) => row.inserted > 0 || row.updated > 0)
}
