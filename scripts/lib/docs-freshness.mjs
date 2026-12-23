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

  return { errors, indexedDocs: seenTargets.size, checkedIndexes }
}
