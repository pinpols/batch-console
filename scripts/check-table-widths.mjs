/**
 * 桌面表格列宽治理门禁（1280px 笔记本 / 1440px 标准屏 / 1920px 大屏）。
 *
 * 拦截以下高频列宽退化：
 * 1. DatetimeColumn 显式定宽 < 164px（默认 168px 已防截断）
 * 2. 业务日列（bizDate/batchDate）定宽 < 116px（YYYY-MM-DD 省略）
 * 3. 状态列（StatusTag）定宽过窄（enabled < 92px，其余枚举状态 < 116px）
 * 4. 单行起止时间区间（含两个 DatetimeText 且非 .cell-range/.cell-stack）定宽 < 240px
 * 5. 非 RowActions 按钮操作列过窄（>=2 按钮 < 156px；单按钮 < 100px）
 * 6. 数字主键 ID 列定宽 < 80px（导致表头折行或 5~6 位数字截断为 267...）
 * 7. 短计数/类型/状态/当前节点列误用 min-width 导致 1920px 大屏膨胀出 > 220px 空白黑洞
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const DEFAULT_ROOT = process.cwd()

const SHORT_COLUMN_PROPS = new Set([
  'candidateCount',
  'dqGateStatus',
  'holidayType',
  'bizType',
  'total',
  'operationType',
  'sourceType',
  'relatedType',
  'currentNodeCode',
  'triggerType',
  'runStatus',
  'instanceStatus',
  'status',
  'enabled',
  'priority',
  'version',
  'stageCode',
  'jobType',
  'workflowType',
  'scheduleType',
  'executionMode',
  'actionType',
  'deliveryStatus',
  'channelType',
])

const NUMERIC_ID_PROP_RE = /^(?:id|ruleId|runId|jobId|taskId|fileId|pipelineId|instanceId|definitionId|workflowDefinitionId|relatedJobInstanceId)$/

export function loadColWidthMap(repoRoot = DEFAULT_ROOT) {
  const map = new Map()
  const filePath = path.join(repoRoot, 'src/constants/tableColumns.ts')
  if (!fs.existsSync(filePath)) return map
  const src = fs.readFileSync(filePath, 'utf8')
  for (const m of src.matchAll(/\b([A-Z0-9_]+)\s*:\s*(\d+)\s*,/g)) {
    map.set(m[1], Number(m[2]))
  }
  return map
}

function walkVue(dir) {
  const out = []
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkVue(full))
    else if (entry.name.endsWith('.vue')) out.push(full)
  }
  return out
}

function findOpenTagEnd(str, startIdx) {
  let quote = null
  for (let i = startIdx; i < str.length; i += 1) {
    const ch = str[i]
    if (quote) {
      if (ch === quote && str[i - 1] !== '\\') quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '>') {
      return i
    }
  }
  return -1
}

function extractElements(tpl, tagNames) {
  const results = []
  const openRe = new RegExp(`<(${tagNames.join('|')})(?=[\\s/>])`, 'g')
  let m
  while ((m = openRe.exec(tpl)) !== null) {
    const tag = m[1]
    const openStart = m.index
    const openEnd = findOpenTagEnd(tpl, openStart + tag.length + 1)
    if (openEnd === -1) continue
    const rawOpen = tpl.slice(openStart + tag.length + 1, openEnd)
    if (rawOpen.trimEnd().endsWith('/')) {
      results.push({ tag, attrs: rawOpen, inner: '', index: openStart })
      openRe.lastIndex = openEnd + 1
      continue
    }
    const closeToken = `</${tag}>`
    const openTokenRe = new RegExp(`<${tag}(?=[\\s/>])`, 'g')
    let depth = 1
    let cursor = openEnd + 1
    let closeStart = -1
    while (depth > 0 && cursor < tpl.length) {
      const nextClose = tpl.indexOf(closeToken, cursor)
      if (nextClose === -1) break
      openTokenRe.lastIndex = cursor
      const nextOpen = openTokenRe.exec(tpl)
      if (nextOpen && nextOpen.index < nextClose) {
        const subEnd = findOpenTagEnd(tpl, nextOpen.index + tag.length + 1)
        const subSelf = subEnd !== -1 && tpl.slice(nextOpen.index, subEnd).trimEnd().endsWith('/')
        if (!subSelf) depth += 1
        cursor = subEnd === -1 ? nextOpen.index + tag.length + 1 : subEnd + 1
      } else {
        depth -= 1
        if (depth === 0) {
          closeStart = nextClose
          break
        }
        cursor = nextClose + closeToken.length
      }
    }
    if (closeStart !== -1) {
      results.push({
        tag,
        attrs: rawOpen,
        inner: tpl.slice(openEnd + 1, closeStart),
        index: openStart,
      })
      openRe.lastIndex = closeStart + closeToken.length
    }
  }
  return results
}

function parseAttr(attrs, name) {
  const m = attrs.match(new RegExp(`(?:^|\\s):?${name}=["']([^"']+)["']`))
  return m ? m[1] : null
}

function parseNum(val, colWidthMap) {
  if (!val) return null
  const colWidthMatch = val.match(/^COL_WIDTH\.([A-Z0-9_]+)$/)
  if (colWidthMatch) {
    return colWidthMap.get(colWidthMatch[1]) ?? null
  }
  const n = Number(val)
  return Number.isFinite(n) ? n : null
}

function simulate1920(cols) {
  const containerWidth = 1652
  const fixedSum = cols.reduce((sum, col) => sum + (col.width ?? 0), 0)
  const flexCols = cols.filter((col) => col.width == null)
  const flexMinSum = flexCols.reduce((sum, col) => sum + (col.minWidth ?? 80), 0)
  const extra = Math.max(0, containerWidth - fixedSum - flexMinSum)
  return cols.map((col) => {
    if (col.width != null) return { ...col, extraGot: 0 }
    const base = col.minWidth ?? 80
    const extraGot = flexMinSum > 0 ? Math.round((extra * base) / flexMinSum) : 0
    return { ...col, extraGot }
  })
}

export function checkTableWidthsInSource(rel, src, colWidthMap = loadColWidthMap()) {
  const tplMatch = src.match(/<template>([\s\S]*)<\/template>/)
  if (!tplMatch) return { tableCount: 0, violations: [], warnings: [] }
  const tpl = tplMatch[1]
  let tableCount = 0
  const violations = []
  const warnings = []

  for (const table of extractElements(tpl, ['ProTable', 'el-table'])) {
    const rawCols = extractElements(table.inner, ['el-table-column', 'DatetimeColumn'])
    if (rawCols.length === 0) continue
    tableCount += 1

    const cols = rawCols.map((rc) => {
      const type = parseAttr(rc.attrs, 'type')
      const prop = parseAttr(rc.attrs, 'prop') || ''
      const align = parseAttr(rc.attrs, 'align') || 'left'
      const headerAlign = parseAttr(rc.attrs, 'header-align')
      const width = parseNum(parseAttr(rc.attrs, 'width'), colWidthMap)
      const minWidth = parseNum(parseAttr(rc.attrs, 'min-width'), colWidthMap)
      const isDatetime = rc.tag === 'DatetimeColumn'
      const lineNo = tpl.slice(0, table.index + rc.index).split('\n').length
      const dtCount = (rc.inner.match(/<DatetimeText\b/g) || []).length
      const hasRangeStacked = /cell-range|cell-stack/.test(rc.inner)
      return {
        prop,
        type,
        align,
        headerAlign,
        width: width ?? (type ? 48 : isDatetime && minWidth == null ? 168 : null),
        explicitWidth: width,
        minWidth,
        isDatetime,
        lineNo,
        hasSwitch: /<el-switch\b/.test(rc.inner),
        hasStatusTag: /<StatusTag\b/.test(rc.inner),
        hasSingleLineDateRange: dtCount >= 2 && !hasRangeStacked,
        hasRowActions: /<RowActions\b/.test(rc.inner),
        btnCount: (rc.inner.match(/<el-button\b/g) || []).length,
      }
    })

    const sim = simulate1920(cols)
    for (const col of sim) {
      if (col.type) continue
      const loc = `${rel}:${col.lineNo}`
      if (col.headerAlign && col.headerAlign !== col.align) {
        violations.push(
          `${loc} 列 [${col.prop || 'column'}] 表头对齐 header-align="${col.headerAlign}" 与内容对齐 align="${col.align}" 不一致`,
        )
      }
      if (col.align === 'center' && !col.hasSwitch) {
        warnings.push(
          `${loc} 列 [${col.prop || 'column'}] 使用 align="center"（非选择/序号/开关列建议文本/状态/时间左对齐、数值右对齐）`,
        )
      }
      if (col.isDatetime && col.explicitWidth != null && col.explicitWidth < 164) {
        violations.push(`${loc} DatetimeColumn [${col.prop}] 定宽 ${col.explicitWidth}px < 164px`)
      }
      if (
        /bizDate|batchDate|businessDate|tradeDate/i.test(col.prop) &&
        col.explicitWidth != null &&
        col.explicitWidth < 116
      ) {
        violations.push(`${loc} 业务日列 [${col.prop}] 定宽 ${col.explicitWidth}px < 116px`)
      }
      if (col.hasStatusTag && col.explicitWidth != null) {
        if (col.prop === 'enabled' && col.explicitWidth < 92) {
          violations.push(`${loc} 布尔状态列 [enabled] 定宽 ${col.explicitWidth}px < 92px`)
        } else if (col.prop !== 'enabled' && col.explicitWidth < 116) {
          violations.push(
            `${loc} 状态列 [${col.prop || 'status'}] 定宽 ${col.explicitWidth}px < 116px`,
          )
        }
      }
      if (col.hasSingleLineDateRange && col.explicitWidth != null && col.explicitWidth < 240) {
        violations.push(`${loc} 单行起止时间列定宽 ${col.explicitWidth}px < 240px`)
      }
      if (
        !col.hasRowActions &&
        col.btnCount >= 2 &&
        col.explicitWidth != null &&
        col.explicitWidth < 156
      ) {
        violations.push(`${loc} 多按钮操作列定宽 ${col.explicitWidth}px < 156px`)
      }
      if (
        !col.hasRowActions &&
        col.btnCount === 1 &&
        col.explicitWidth != null &&
        col.explicitWidth < 100
      ) {
        violations.push(`${loc} 单按钮操作列定宽 ${col.explicitWidth}px < 100px`)
      }
      if (NUMERIC_ID_PROP_RE.test(col.prop) && col.explicitWidth != null && col.explicitWidth < 80) {
        violations.push(`${loc} 数字 ID 列 [${col.prop}] 定宽 ${col.explicitWidth}px < 80px`)
      }
      if (col.width == null && SHORT_COLUMN_PROPS.has(col.prop) && col.extraGot >= 220) {
        violations.push(
          `${loc} 短列 [${col.prop}] 使用 min-width 导致 1920px 大屏白吃 +${col.extraGot}px 空白`,
        )
      }
    }
  }

  return { tableCount, violations, warnings }
}

export function checkTableWidths(repoRoot = DEFAULT_ROOT) {
  const scanDirs = [path.join(repoRoot, 'src/views'), path.join(repoRoot, 'src/components')]
  const colWidthMap = loadColWidthMap(repoRoot)
  const files = scanDirs.flatMap(walkVue)
  let tableCount = 0
  const violations = []
  const warnings = []

  for (const filePath of files) {
    const src = fs.readFileSync(filePath, 'utf8')
    const rel = path.relative(repoRoot, filePath)
    const res = checkTableWidthsInSource(rel, src, colWidthMap)
    tableCount += res.tableCount
    violations.push(...res.violations)
    warnings.push(...res.warnings)
  }

  return { fileCount: files.length, tableCount, violations, warnings }
}

export function main() {
  const { fileCount, tableCount, violations, warnings } = checkTableWidths(DEFAULT_ROOT)
  if (warnings.length > 0) {
    console.warn(`[table-widths] 提示（非阻断）共 ${warnings.length} 处对齐建议：`)
    for (const w of warnings) console.warn(`  - ${w}`)
  }
  if (violations.length > 0) {
    console.error(`[table-widths] 检出 ${violations.length} 处列宽/对齐违规：`)
    for (const v of violations) console.error(`  - ${v}`)
    return 1
  }
  console.log(
    `[table-widths] 通过：共扫描 ${fileCount} 个组件、${tableCount} 张桌面表格，零列宽与表头对齐违规`,
  )
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main())
}
