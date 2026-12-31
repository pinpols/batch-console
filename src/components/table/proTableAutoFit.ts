/**
 * ProTable 全局智能列宽引擎：
 * 1. 基于表头与首屏采样单元格的真实渲染宽度（Canvas measureText + 控件开销）自动兜底过窄固定列（如 ID 64px 截断/表头折行）；
 * 2. 替换 Element Plus 默认按 min-width 无上限平分宽屏余量的策略：先满足长文本列的真实内容需求，
 *    同时给短内容弹性列（如「已结束」）施加合理上限，避免 1920px+ 大屏拉出空白黑洞；
 * 3. 完整保留 1280px/1440px 窄屏与用户手动拖拽后的列宽，不覆盖持久化拖拽宽度。
 */

export interface AutoFitColumnInput {
  key: string
  type: string
  fixed: boolean | string
  /** 模板原始声明的固定宽；未声明则为 null（弹性列） */
  origWidth: number | null
  /** 模板原始声明的最小宽（Element Plus 默认 80） */
  origMinWidth: number
  /** 用户拖拽持久化的列宽；有值时完全锁定不参与自动调整 */
  userLockedWidth: number | null
  /** 实测单行表头所需像素（含内边距与排序图标） */
  headerWidth: number
  /** 实测采样行 P95 单行内容所需像素（含内边距与徽章/复制按钮开销）；无数据时为 0 */
  contentWidth: number
  /** 是否为操作按钮列 */
  isActionColumn: boolean
}

export interface AutoFitResultItem {
  key: string
  /** 目标像素宽 */
  width: number
  /** 是否作为主弹性列交由 Element Plus 吸收 1px 舍入与容器微变 */
  isPrimaryFlex: boolean
}

export interface AutoFitPlan {
  /** 是否应保持原始弹性模式（容器偏窄需横向滚动时） */
  overflowScroll: boolean
  items: AutoFitResultItem[]
}

export interface ElTableColumnLike {
  id?: string
  columnKey?: string
  property?: string
  label?: string
  type?: string
  fixed?: boolean | string
  sortable?: boolean | string
  width?: string | number
  minWidth?: string | number
  realWidth?: number | null
}

interface OriginalColumnSpec {
  origWidth: number | null
  origMinWidth: number
}

const origSpecMap = new WeakMap<object, OriginalColumnSpec>()

/** 记录列首次挂载时模板声明的原始宽度，避免反复 resize/重载时基准漂移 */
export function snapshotOriginalColumnSpec(col: ElTableColumnLike): OriginalColumnSpec {
  const cached = origSpecMap.get(col)
  if (cached) return cached
  const parsedWidth = parsePixelWidth(col.width)
  const parsedMinWidth = parsePixelWidth(col.minWidth)
  const spec: OriginalColumnSpec = {
    origWidth: parsedWidth,
    origMinWidth: parsedMinWidth ?? 80,
  }
  origSpecMap.set(col, spec)
  return spec
}

export function parsePixelWidth(raw: string | number | undefined | null): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.round(raw)
  if (typeof raw === 'string') {
    const trimmed = raw.trim().replace(/px$/i, '')
    if (!trimmed) return null
    const parsed = Number(trimmed)
    if (Number.isFinite(parsed) && parsed > 0) return Math.round(parsed)
  }
  return null
}

/** 窄固定列自动兜底阈值：低于该宽度的固定列（ID/短状态/耗时/触发源等）在截断表头或内容时自动扩宽 */
const NARROW_FIXED_THRESHOLD = 140
const NARROW_FIXED_RESCUE_CAP = 180
const SHORT_FLEX_CONTENT_THRESHOLD = 160
const SHORT_FLEX_BREATHING = 36
const SHORT_FLEX_HARD_CAP = 196
const LONG_FLEX_MIN_CEIL = 460
const LONG_FLEX_BREATHING = 48
const LONG_FLEX_SINGLE_COL_RATIO = 0.44
const ULTRAWIDE_FIXED_PAD_CAP = 24
const CELL_HORIZONTAL_PADDING = 24
const HEADER_SORT_ICON_WIDTH = 18
const SAMPLE_ROW_LIMIT = 24

interface WorkingColumn {
  input: AutoFitColumnInput
  flexible: boolean
  isUtility: boolean
  floor: number
  natural: number
  softCeil: number
  current: number
}

/**
 * 纯算法：给定容器宽度与各列实测内容宽度，产出均衡的列宽方案。
 */
export function computeAutoFitPlan(
  containerWidth: number,
  columns: AutoFitColumnInput[],
): AutoFitPlan {
  if (containerWidth <= 0 || columns.length === 0) {
    return { overflowScroll: false, items: [] }
  }

  const flexCount = columns.filter(
    (col) =>
      col.type === 'default' &&
      !col.isActionColumn &&
      col.userLockedWidth === null &&
      col.origWidth === null,
  ).length
  const working: WorkingColumn[] = columns.map((input) =>
    buildWorkingColumn(input, containerWidth, flexCount),
  )
  const minTotal = working.reduce((sum, col) => sum + col.floor, 0)

  if (minTotal >= containerWidth) {
    // 窄屏/超宽表：保持原始弹性策略允许横向滚动，但保留对极窄固定列（如 64px ID）的截断兜底
    return {
      overflowScroll: true,
      items: working.map((col) => ({
        key: col.input.key,
        width: col.floor,
        isPrimaryFlex: col.flexible,
      })),
    }
  }

  let budget = containerWidth - minTotal

  // 第一阶段：优先补足每条弹性列“真实内容所需 - 最小宽”的缺口，避免长文本被截断而短列空占
  budget = allocateDeficitPass(working, budget)

  // 第二阶段：在各弹性列 softCeil 范围内按余量分配，短内容列（如「已结束」）受 softCeil 封顶保护
  budget = allocateCeilPass(working, budget)

  // 第三阶段：若宽屏下所有列都已完整展示仍有大量剩余空白，先适度润宽长内容列与固定数据列，消除单一巨型留白
  if (budget > 0) {
    budget = allocateUltrawidePass(working, budget)
  }

  const primaryIdx = pickPrimaryFlexIndex(working)
  if (budget > 0 && primaryIdx >= 0) {
    working[primaryIdx].current += budget
  } else if (budget > 0) {
    // 全部为固定列时的尾差兜底：交给最后一个非工具数据列
    const fallbackIdx = pickLastDataColumnIndex(working)
    if (fallbackIdx >= 0) {
      working[fallbackIdx].current += budget
    }
  }

  return {
    overflowScroll: false,
    items: working.map((col, idx) => ({
      key: col.input.key,
      width: Math.round(col.current),
      isPrimaryFlex: idx === primaryIdx,
    })),
  }
}

function buildWorkingColumn(
  input: AutoFitColumnInput,
  containerWidth: number,
  flexCount: number,
): WorkingColumn {
  const isUtility = input.type !== 'default'
  if (input.userLockedWidth !== null) {
    return {
      input,
      flexible: false,
      isUtility: true,
      floor: input.userLockedWidth,
      natural: input.userLockedWidth,
      softCeil: input.userLockedWidth,
      current: input.userLockedWidth,
    }
  }

  if (isUtility || input.isActionColumn) {
    const declared = input.origWidth ?? input.origMinWidth
    const headerMin =
      !isUtility && input.origWidth !== null && input.origWidth < NARROW_FIXED_THRESHOLD
        ? Math.min(input.origWidth + 24, Math.ceil(input.headerWidth))
        : declared
    const width = Math.max(declared, headerMin)
    return {
      input,
      flexible: false,
      isUtility: true,
      floor: width,
      natural: width,
      softCeil: width,
      current: width,
    }
  }

  if (input.origWidth !== null) {
    const rescued = computeRescuedFixedWidth(input)
    return {
      input,
      flexible: false,
      isUtility: false,
      floor: rescued,
      natural: rescued,
      softCeil: rescued,
      current: rescued,
    }
  }

  // 弹性列（origWidth === null）
  const headerFloor = Math.min(148, Math.ceil(input.headerWidth))
  const floor = Math.max(input.origMinWidth, headerFloor)
  const measuredNatural =
    input.contentWidth > 0 ? Math.max(floor, Math.ceil(input.contentWidth)) : floor
  const isShortFlex = input.contentWidth > 0 && measuredNatural <= SHORT_FLEX_CONTENT_THRESHOLD
  const singleColHardCap =
    flexCount >= 2
      ? Math.max(LONG_FLEX_MIN_CEIL, Math.round(containerWidth * LONG_FLEX_SINGLE_COL_RATIO))
      : Number.POSITIVE_INFINITY
  const rawLongCeil = Math.max(measuredNatural + LONG_FLEX_BREATHING, LONG_FLEX_MIN_CEIL)
  const softCeil = isShortFlex
    ? Math.max(floor, Math.min(measuredNatural + SHORT_FLEX_BREATHING, SHORT_FLEX_HARD_CAP))
    : Math.min(rawLongCeil, singleColHardCap)

  return {
    input,
    flexible: true,
    isUtility: false,
    floor,
    natural: measuredNatural,
    softCeil,
    current: floor,
  }
}

function computeRescuedFixedWidth(input: AutoFitColumnInput): number {
  const declared = input.origWidth ?? input.origMinWidth
  if (declared < NARROW_FIXED_THRESHOLD) {
    const needed = Math.ceil(Math.max(input.headerWidth, input.contentWidth))
    const capped = Math.min(NARROW_FIXED_RESCUE_CAP, Math.max(declared, needed))
    return capped
  }
  // 中宽固定列仅在表头微幅折行时做小额兜底，避免把刻意截断的长编号撑破
  const headerNeed = Math.ceil(input.headerWidth)
  if (headerNeed > declared && headerNeed <= declared + 24) {
    return headerNeed
  }
  return declared
}

function allocateDeficitPass(working: WorkingColumn[], budget: number): number {
  if (budget <= 0) return 0
  const deficits = working.map((col) => {
    if (!col.flexible) return 0
    const target = Math.min(col.natural, col.softCeil)
    return Math.max(0, target - col.current)
  })
  const totalDeficit = deficits.reduce((sum, val) => sum + val, 0)
  if (totalDeficit <= 0) return budget

  if (budget >= totalDeficit) {
    working.forEach((col, idx) => {
      col.current += deficits[idx]
    })
    return budget - totalDeficit
  }

  let used = 0
  working.forEach((col, idx) => {
    if (deficits[idx] <= 0) return
    const share = Math.floor((budget * deficits[idx]) / totalDeficit)
    col.current += share
    used += share
  })
  return budget - used
}

function allocateCeilPass(working: WorkingColumn[], budget: number): number {
  if (budget <= 0) return 0
  const headrooms = working.map((col) =>
    col.flexible ? Math.max(0, col.softCeil - col.current) : 0,
  )
  const totalHeadroom = headrooms.reduce((sum, val) => sum + val, 0)
  if (totalHeadroom <= 0) return budget

  if (budget >= totalHeadroom) {
    working.forEach((col, idx) => {
      col.current += headrooms[idx]
    })
    return budget - totalHeadroom
  }

  let used = 0
  working.forEach((col, idx) => {
    if (headrooms[idx] <= 0) return
    const share = Math.floor((budget * headrooms[idx]) / totalHeadroom)
    col.current += share
    used += share
  })
  return budget - used
}

function allocateUltrawidePass(working: WorkingColumn[], budget: number): number {
  if (budget <= 0) return 0

  // 先给非工具固定数据列分一点适度呼吸留白（上限 +24px/列），防止超宽屏下仅剩 1 条弹性列吞掉全部空白
  const fixedDataCols = working.filter((col) => !col.flexible && !col.isUtility)
  if (fixedDataCols.length > 0 && budget > 120) {
    const perColPad = Math.min(
      ULTRAWIDE_FIXED_PAD_CAP,
      Math.floor((budget * 0.35) / fixedDataCols.length),
    )
    if (perColPad >= 4) {
      for (const col of fixedDataCols) {
        col.current += perColPad
        budget -= perColPad
      }
    }
  }

  if (budget <= 0) return 0

  // 剩余空间优先分配给长内容弹性列（避免短内容弹性列被超宽屏拉空）
  const longFlexCols = working.filter((col) => col.flexible && col.softCeil > SHORT_FLEX_HARD_CAP)
  const targetCols = longFlexCols.length > 0 ? longFlexCols : working.filter((col) => col.flexible)
  if (targetCols.length === 0) return budget

  const totalWeight = targetCols.reduce((sum, col) => sum + Math.max(100, col.natural), 0)
  let used = 0
  for (const col of targetCols) {
    const weight = Math.max(100, col.natural)
    const share = Math.floor((budget * weight) / totalWeight)
    col.current += share
    used += share
  }
  return budget - used
}

function pickPrimaryFlexIndex(working: WorkingColumn[]): number {
  let bestIdx = -1
  let bestScore = -1
  working.forEach((col, idx) => {
    if (!col.flexible) return
    // 优先选长内容弹性列（自然宽最大），避免把短列设为兜底伸缩列
    const score = col.softCeil * 10 + col.natural
    if (score > bestScore) {
      bestScore = score
      bestIdx = idx
    }
  })
  return bestIdx
}

function pickLastDataColumnIndex(working: WorkingColumn[]): number {
  for (let i = working.length - 1; i >= 0; i -= 1) {
    if (!working[i].isUtility) return i
  }
  return -1
}

// ── DOM + Canvas 真实单行宽度采样 ──────────────────────────────────────────

let measureCanvasCtx: CanvasRenderingContext2D | null | undefined

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (measureCanvasCtx !== undefined) return measureCanvasCtx
  if (typeof document === 'undefined') {
    measureCanvasCtx = null
    return null
  }
  try {
    const canvas = document.createElement('canvas')
    measureCanvasCtx = canvas.getContext('2d')
  } catch {
    measureCanvasCtx = null
  }
  return measureCanvasCtx
}

/** 测量单行文本像素宽；无 Canvas 环境（如 jsdom）时按字符宽近似估算 */
export function measureTextWidth(text: string, font: string): number {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!normalized) return 0
  const ctx = getMeasureContext()
  if (ctx) {
    ctx.font = font
    return Math.ceil(ctx.measureText(normalized).width)
  }
  let width = 0
  for (const ch of normalized) {
    width += ch.charCodeAt(0) > 0x2e7f ? 13 : 7.5
  }
  return Math.ceil(width)
}

function resolveElementFont(el: Element | null, fallback: string): string {
  if (!el || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return fallback
  }
  const style = window.getComputedStyle(el)
  if (style.font && style.font.trim()) return style.font
  const weight = style.fontWeight || '400'
  const size = style.fontSize || '13px'
  const family = style.fontFamily || 'system-ui, sans-serif'
  return `${weight} ${size} ${family}`
}

function estimateCellChromeWidth(cell: Element): number {
  let extra = CELL_HORIZONTAL_PADDING
  if (cell.querySelector('.status-tag, .el-tag')) extra += 26
  if (cell.querySelector('.copyable-text__btn, .copy-btn')) extra += 24
  if (cell.querySelector('.wf-cell, .job-cell, .usage-metric, .job-instance-queue-group')) {
    extra += 14
  }
  const iconCount = cell.querySelectorAll('svg').length
  if (iconCount > 0 && !cell.querySelector('.copyable-text__btn')) {
    extra += Math.min(2, iconCount) * 18
  }
  return extra
}

function isStackedCellLayout(cell: Element): boolean {
  if (cell.querySelector('.cell-stack, .cell-range')) return true
  const firstChild = cell.firstElementChild
  if (
    !firstChild ||
    typeof window === 'undefined' ||
    typeof window.getComputedStyle !== 'function'
  ) {
    return false
  }
  const style = window.getComputedStyle(firstChild)
  return style.display.includes('flex') && style.flexDirection === 'column'
}

function measureCellRequiredWidth(cell: Element, fallbackFont: string): number {
  const font = resolveElementFont(cell, fallbackFont)
  const chrome = estimateCellChromeWidth(cell)
  if (isStackedCellLayout(cell)) {
    const host = cell.firstElementChild ?? cell
    const lines: number[] = []
    for (const child of Array.from(host.children)) {
      const childFont = resolveElementFont(child, font)
      const lineWidth = measureTextWidth(child.textContent ?? '', childFont)
      if (lineWidth > 0) lines.push(lineWidth)
    }
    if (lines.length > 0) {
      return Math.max(...lines) + chrome
    }
  }

  // 复合水平单元格（如名称 + 副编码 / 队列 + 分组）：分别按各自字号/字体测量再加间距，精度远高于按父字号整段测量
  const flexHost = cell.firstElementChild
  if (
    flexHost &&
    (flexHost.classList.contains('wf-cell') ||
      flexHost.classList.contains('job-cell') ||
      flexHost.classList.contains('usage-metric') ||
      flexHost.classList.contains('job-instance-queue-group'))
  ) {
    const children = Array.from(flexHost.children)
    let sum = 0
    for (const child of children) {
      const childFont = resolveElementFont(child, font)
      sum += measureTextWidth(child.textContent ?? '', childFont)
    }
    const gap = Math.max(0, children.length - 1) * 8
    return sum + gap + CELL_HORIZONTAL_PADDING + 8
  }

  const text = cell.textContent ?? ''
  return measureTextWidth(text, font) + chrome
}

function computeP95(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  // 15~24 行首屏样本取第 95 百分位（小样本近似最大值），防止单条异常超长脏数据撑爆全表
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * 0.95))
  return sorted[idx]
}

export interface MeasuredDomColumns {
  containerWidth: number
  inputs: AutoFitColumnInput[]
}

/**
 * 从已渲染的 Element Plus el-table DOM 采集每列的表头宽与采样行 P95 内容宽。
 */
export function collectTableColumnMeasurements(
  tableRoot: HTMLElement,
  columns: ElTableColumnLike[],
  persistedWidths: Record<string, number>,
  getColumnKey: (col: ElTableColumnLike) => string,
): MeasuredDomColumns | null {
  const bodyWrap = tableRoot.querySelector('.el-table__body-wrapper') as HTMLElement | null
  const containerWidth = Math.floor(bodyWrap?.clientWidth || tableRoot.clientWidth || 0)
  if (containerWidth <= 0 || columns.length === 0) return null

  const headerRow = tableRoot.querySelector('.el-table__header-wrapper thead tr')
  const headerCells = headerRow ? Array.from(headerRow.children) : []
  const bodyRows = Array.from(
    tableRoot.querySelectorAll('.el-table__body-wrapper tbody tr.el-table__row'),
  ).slice(0, SAMPLE_ROW_LIMIT)

  const headerFallbackFont = '600 12px system-ui, sans-serif'
  const bodyFallbackFont = '400 13px system-ui, sans-serif'

  const inputs: AutoFitColumnInput[] = columns.map((col, colIdx) => {
    const spec = snapshotOriginalColumnSpec(col)
    const key = getColumnKey(col) || col.id || `col-${colIdx}`
    const userLockedWidth = key && persistedWidths[key] ? persistedWidths[key] : null
    const colType = col.type || 'default'

    const th = headerCells[colIdx]
    const thCell = th?.querySelector('.cell') ?? th ?? null
    const headerFont = resolveElementFont(thCell, headerFallbackFont)
    const labelText = col.label ?? thCell?.textContent ?? ''
    const sortExtra = col.sortable ? HEADER_SORT_ICON_WIDTH : 0
    const headerWidth =
      measureTextWidth(labelText, headerFont) + CELL_HORIZONTAL_PADDING + sortExtra + 4

    const sampledWidths: number[] = []
    let actionHits = 0
    for (const row of bodyRows) {
      const td = row.children[colIdx]
      const cell = td?.querySelector('.cell') ?? td
      if (!cell) continue
      if (cell.querySelector('.table-actions, .row-actions, .el-button')) {
        actionHits += 1
      }
      sampledWidths.push(measureCellRequiredWidth(cell, bodyFallbackFont))
    }

    const isActionColumn =
      col.fixed === 'right' || (bodyRows.length > 0 && actionHits >= Math.ceil(bodyRows.length / 2))

    return {
      key,
      type: colType,
      fixed: col.fixed ?? false,
      origWidth: spec.origWidth,
      origMinWidth: spec.origMinWidth,
      userLockedWidth,
      headerWidth,
      contentWidth: computeP95(sampledWidths),
      isActionColumn,
    }
  })

  return { containerWidth, inputs }
}
