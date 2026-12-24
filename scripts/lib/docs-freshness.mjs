/**
 * 文档索引与状态新鲜度检查公共逻辑（仅依赖 Node 内置能力）。
 *
 * 检查三类漂移：
 * 1. `docs/engineering`、`docs/reports` 与 `docs/audits/ui-ux` 的顶层文档是否登记在对应索引；
 * 2. 索引链接所在行的状态描述是否与链接文档的完成状态矛盾；
 * 3. 索引外的文档是否孤立存在。
 */
import { posix } from 'node:path'

export const PENDING_STATUS_PATTERN = /待实施|实施中|进行中|未实施|规划待实施|待启动/
export const DONE_STATUS_PATTERN = /已实施|已落地|已完成|已合入|全部实施|已全部实施/
export const PENDING_QUALIFIER_PATTERN =
  /待复验|待联验|待验证|待评审|剩余|部分|待定|延后|未验|未执行|待补|历史/

const INDEX_FILES = [
  'docs/README.md',
  'docs/engineering/README.md',
  'docs/reports/README.md',
  'docs/audits/ui-ux/README.md',
]

const EVERGREEN_DIR_PREFIXES = [
  'docs/architecture/',
  'docs/compliance/',
  'docs/deploy/',
  'docs/engineering/',
  'docs/runbook/',
  'docs/testing/',
  'docs/user-guide/',
]

const DATE_PATTERN = /\d{4}-\d{2}-\d{2}/
const REPORT_PREFIX_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}-.+\.md$/

// 存量带日期工程方案棘轮清单：禁止继续新增；完成后迁入 docs/archive/ 并从本清单移除。
export const LEGACY_DATED_ENGINEERING_DOCS = new Set([
  'docs/engineering/ai-frontend-design-2026-12-12.md',
  'docs/engineering/backend-capability-alignment-plan-2026-10-25.md',
  'docs/engineering/console-visual-redesign-timetable-2026-11-03.md',
  'docs/engineering/drawer-ux-and-visual-plan-2026-11-29.md',
  'docs/engineering/fe-wrapper-migration-plan-2026-06-02.md',
  'docs/engineering/product-ia-remediation-plan-2026-11-06.md',
  'docs/engineering/tenant-package-excel-ux-plan-2026-11-29.md',
  'docs/engineering/ui-density-and-consistency-plan-2026-11-29.md',
  'docs/engineering/workflow-job-pipeline-unification-plan-2026-10-14.md',
])

// 存量后缀日期报告棘轮清单：新报告统一使用 YYYY-MM-DD-*.md 前缀命名。
export const LEGACY_SUFFIX_REPORT_DOCS = new Set([
  'docs/reports/client-side-aggregation-pagination-2026-10-01.md',
  'docs/reports/code-readability-execution-log-2026-10-13-to-2026-10-24.md',
  'docs/reports/frontend-page-polish-2026-09-27.md',
  'docs/reports/local-delivery-tracking-2026-12-07.md',
])

// docs/backlog/ 已冻结为历史专题验收细则，不再新增独立待办；全局待办统一登记在后端 todo-master.md。
export const FROZEN_BACKLOG_DOCS = new Set([
  'docs/backlog/README.md',
  'docs/backlog/ai-and-usage-statistics-todo-2026-09-29.md',
  'docs/backlog/bulk-user-provisioning.md',
  'docs/backlog/frontend-ui-acceptance-2026-11-02.md',
])

function normalizeDocPath(value) {
  const cleaned = value.trim().replace(/^<|>$/g, '').split('#')[0].split('?')[0]
  if (!cleaned || /^(?:https?:|mailto:|javascript:)/.test(cleaned)) return null
  try {
    return decodeURIComponent(cleaned).replace(/\\/g, '/')
  } catch {
    return cleaned.replace(/\\/g, '/')
  }
}

function resolveDocPath(indexPath, target) {
  if (target.startsWith('/')) return posix.normalize(target.slice(1))
  return posix.normalize(posix.join(posix.dirname(indexPath), target))
}

function linkedTargets(text) {
  return [...text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)]
    .map((match) => normalizeDocPath(match[1]))
    .filter(Boolean)
}

function readOrEmpty(readFile, path) {
  const value = readFile(path)
  return typeof value === 'string' ? value : ''
}

/**
 * @param {{ trackedFiles: string[], readFile: (path: string) => string | null }} input
 * @returns {{ errors: string[], indexedDocs: number, checkedIndexes: number }}
 */
export function checkDocsFreshness({ trackedFiles, readFile }) {
  const errors = []
  const tracked = [...new Set(trackedFiles)].filter((file) => file.startsWith('docs/'))

  const read = (file) => readFile(file)

  // 1. 工程文档、报告与顶层审计文档必须被对应索引登记。
  const engineeringDocs = tracked.filter(
    (file) => /^docs\/engineering\/[^/]+\.md$/.test(file) && !file.endsWith('/README.md'),
  )
  const engineeringIndex = readOrEmpty(read, 'docs/engineering/README.md')
  for (const file of engineeringDocs) {
    const name = posix.basename(file)
    if (!engineeringIndex.includes(name)) {
      errors.push(`${file}: 未在 docs/engineering/README.md 索引中登记`)
    }
  }

  const reportDocs = tracked.filter(
    (file) => /^docs\/reports\/[^/]+\.md$/.test(file) && !file.endsWith('/README.md'),
  )
  const reportsIndex = readOrEmpty(read, 'docs/reports/README.md')
  for (const file of reportDocs) {
    const name = posix.basename(file)
    if (!reportsIndex.includes(name)) {
      errors.push(`${file}: 未在 docs/reports/README.md 索引中登记`)
    }
  }

  const auditItems = new Set()
  for (const file of tracked) {
    if (!file.startsWith('docs/audits/ui-ux/')) continue
    const rest = file.slice('docs/audits/ui-ux/'.length)
    if (!rest) continue
    const [top] = rest.split('/')
    if (!top || top === 'README.md' || !top) continue
    if (rest.includes('/')) auditItems.add(`${top}/`)
    else if (top.endsWith('.md')) auditItems.add(top)
  }
  const auditsIndex =
    readOrEmpty(read, 'docs/audits/ui-ux/README.md') + '\n' + readOrEmpty(read, 'docs/audits/README.md')
  for (const item of auditItems) {
    if (!auditsIndex.includes(item)) {
      errors.push(`docs/audits/ui-ux/${item}: 未在 docs/audits/ui-ux/README.md 或 docs/audits/README.md 索引中登记`)
    }
  }

  // 2. 索引索引行的状态描述与链接文档的完成状态不得矛盾。
  let checkedIndexes = 0
  const seenTargets = new Set()
  for (const indexPath of INDEX_FILES) {
    const text = readOrEmpty(read, indexPath)
    if (!text) continue
    checkedIndexes += 1
    for (const line of text.split('\n')) {
      for (const rawTarget of linkedTargets(line)) {
        const target = resolveDocPath(indexPath, rawTarget)
        if (!target.startsWith('docs/') || !target.endsWith('.md')) continue
        const docText = read(target)
        if (typeof docText !== 'string') continue
        seenTargets.add(target)
        if (
          PENDING_STATUS_PATTERN.test(line) &&
          DONE_STATUS_PATTERN.test(docText) &&
          !PENDING_QUALIFIER_PATTERN.test(line)
        ) {
          errors.push(
            `${indexPath}: 状态描述可能过时（索引写“${line.trim().slice(0, 120)}”），但 ${target} 已记录完成状态`,
          )
        }
      }
    }
  }

  // 3. 活跃一级目录必须具备 README.md 索引；常青目录禁止新增带日期文档；报告统一日期前缀；backlog 禁止新增。
  const trackedSet = new Set(tracked)
  const activeTopDirs = new Set()
  for (const file of tracked) {
    const parts = file.split('/')
    if (parts.length < 3) continue
    const topDir = parts[1]
    if (topDir === 'archive') continue
    activeTopDirs.add(topDir)
  }
  for (const topDir of activeTopDirs) {
    const readmePath = `docs/${topDir}/README.md`
    if (!trackedSet.has(readmePath)) {
      errors.push(`${readmePath}: 活跃文档目录缺少 README.md 索引`)
    }
  }

  for (const file of tracked) {
    if (!file.endsWith('.md') || file.startsWith('docs/archive/') || file.endsWith('/README.md')) {
      continue
    }
    const name = posix.basename(file)
    if (EVERGREEN_DIR_PREFIXES.some((prefix) => file.startsWith(prefix))) {
      if (DATE_PATTERN.test(name) && !LEGACY_DATED_ENGINEERING_DOCS.has(file)) {
        errors.push(`${file}: 常青目录禁止新增带日期文档，阶段报告请放入 docs/reports/ 或归档至 docs/archive/`)
      }
    }
    if (/^docs\/reports\/[^/]+\.md$/.test(file)) {
      if (!REPORT_PREFIX_DATE_PATTERN.test(name) && !LEGACY_SUFFIX_REPORT_DOCS.has(file)) {
        errors.push(`${file}: docs/reports/ 新增报告必须使用 YYYY-MM-DD-*.md 前缀命名`)
      }
    }
    if (file.startsWith('docs/backlog/') && !FROZEN_BACKLOG_DOCS.has(file)) {
      errors.push(`${file}: docs/backlog/ 已冻结，新增待办请统一登记至配对后端 docs/plans/todo-master.md`)
    }
  }

  return { errors, indexedDocs: seenTargets.size, checkedIndexes }
}
