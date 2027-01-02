import { onScopeDispose, ref } from 'vue'
import { singleCharShortcutsEnabled } from './keyboardPreferences'

export interface KeyboardShortcutOptions {
  /** 快捷键组合，例如 'mod+k'、'mod+shift+o'、'alt+n'、'?'、'/'、'r' */
  combo: string
  /** 触发回调；返回 false 表示本次未消费该事件 */
  handler: (event: KeyboardEvent) => boolean | void
  /** 是否允许在输入框 / 文本域中触发（默认仅非输入态生效） */
  allowInInput?: boolean
  /** 作用域优先级，数值越大越优先（页面级建议 10，全局默认 0） */
  priority?: number
  /** 动态启用条件 */
  when?: () => boolean
  /** 是否自动 preventDefault（默认 true） */
  preventDefault?: boolean
}

interface RegisteredShortcut extends KeyboardShortcutOptions {
  id: number
  parsed: ParsedCombo
}

interface ParsedCombo {
  mod: boolean
  alt: boolean
  shift: boolean
  key: string
  singleChar: boolean
}

/** 检测当前是否为 Apple 平台，用于区分 ⌘/⌥/⇧ 与 Ctrl/Alt/Shift 展示 */
export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Mac|iPhone|iPod|iPad/i.test(navigator.platform ?? '')
}

/** 将内部快捷键表达式格式化为面向用户的单个提示文本（如 ⌘I / Ctrl+I） */
export function formatShortcutLabel(combo: string, mac = isMacPlatform()): string {
  const tokens = formatShortcutTokens(combo, mac)
  return mac ? tokens.join('') : tokens.join('+')
}

const KEY_LABELS: Record<string, { mac: string; other: string }> = {
  mod: { mac: '⌘', other: 'Ctrl' },
  alt: { mac: '⌥', other: 'Alt' },
  shift: { mac: '⇧', other: 'Shift' },
  enter: { mac: '↵', other: 'Enter' },
  escape: { mac: 'Esc', other: 'Esc' },
  esc: { mac: 'Esc', other: 'Esc' },
  backspace: { mac: '⌫', other: 'Backspace' },
  arrowup: { mac: '↑', other: '↑' },
  arrowdown: { mac: '↓', other: '↓' },
}

/** 将内部快捷键表达式拆分为独立按键胶囊数组，供速查弹窗渲染多个 <kbd> */
export function formatShortcutTokens(combo: string, mac = isMacPlatform()): string[] {
  const parts = combo
    .toLowerCase()
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean)
  const out: string[] = []
  for (const part of parts) {
    const label = Object.prototype.hasOwnProperty.call(KEY_LABELS, part)
      ? KEY_LABELS[part]
      : undefined
    if (label) {
      out.push(mac ? label.mac : label.other)
      continue
    }
    out.push(part.length === 1 ? part.toUpperCase() : part)
  }
  return out
}

/** 判断事件目标是否处于文本输入态（含 input/textarea/select/contenteditable） */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (target.isContentEditable) return true
  return Boolean(target.closest('[contenteditable="true"], .el-select__input'))
}

/** 判断页面上是否存在阻断单键页面快捷键的模态弹窗或抽屉（不含非模态 AI 抽屉） */
export function hasBlockingOverlay(): boolean {
  if (typeof document === 'undefined') return false
  const selectors = [
    '.el-overlay:not([style*="display: none"]) .el-dialog',
    '.el-overlay:not([style*="display: none"]) .el-message-box',
    '.el-overlay:not([style*="display: none"]):not(.is-penetrable) .el-drawer:not(.ai-assistant-drawer)',
  ]
  for (const sel of selectors) {
    const el = document.querySelector<HTMLElement>(sel)
    if (el && isElementVisible(el)) return true
  }
  return false
}

function isElementVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false
  }
  return el.getClientRects().length > 0
}

const NON_SINGLE_CHAR_KEYS = new Set([
  'escape',
  'enter',
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright',
  'home',
  'end',
  ' ',
  'tab',
  'backspace',
])

function parseCombo(combo: string): ParsedCombo {
  const normalized = combo === ' ' ? ' ' : combo.toLowerCase().trim()
  const parts =
    normalized === ' '
      ? [' ']
      : normalized
          .split('+')
          .map((p) => p.trim())
          .filter(Boolean)
  let mod = false
  let alt = false
  let shift = false
  let key = ''
  for (const part of parts) {
    if (part === 'mod') mod = true
    else if (part === 'alt') alt = true
    else if (part === 'shift') shift = true
    else key = part === 'esc' ? 'escape' : part
  }
  const singleChar = !mod && !alt && key !== '' && !NON_SINGLE_CHAR_KEYS.has(key)
  return { mod, alt, shift, key, singleChar }
}

function matchesKeyboardEvent(event: KeyboardEvent, parsed: ParsedCombo): boolean {
  const hasMod = event.metaKey || event.ctrlKey
  if (parsed.mod !== hasMod) return false
  if (parsed.alt !== event.altKey) return false

  const eventKey = event.key.toLowerCase()

  // 特殊符号键（如 ? 需要 Shift+/）：直接按 event.key 匹配，避免不同键盘布局误判 shiftKey
  if (parsed.key === '?') {
    return event.key === '?'
  }
  if (parsed.key === '/') {
    return (event.key === '/' || event.code === 'Slash') && !event.shiftKey
  }

  if (parsed.shift !== event.shiftKey) return false

  // macOS Option+字母/数字会产生特殊字符（如 Option+N → ˜、Option+1 → ¡），同时兼容 event.code 匹配
  if (parsed.alt && /^[a-z]$/.test(parsed.key)) {
    return eventKey === parsed.key || event.code === `Key${parsed.key.toUpperCase()}`
  }
  if (parsed.alt && /^[1-9]$/.test(parsed.key)) {
    return eventKey === parsed.key || event.code === `Digit${parsed.key}`
  }

  if (parsed.key === '0') {
    return eventKey === '0' || event.code === 'Digit0'
  }

  return eventKey === parsed.key
}

let nextId = 1
const registry: RegisteredShortcut[] = []
let listenerAttached = false

function onWindowKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return

  const typing = isTypingTarget(event.target)
  // 按优先级降序、注册逆序执行（后挂载的同级页面作用域优先）
  const ordered = [...registry].sort((a, b) => {
    const pa = a.priority ?? 0
    const pb = b.priority ?? 0
    if (pa !== pb) return pb - pa
    return b.id - a.id
  })

  for (const item of ordered) {
    if (!matchesKeyboardEvent(event, item.parsed)) continue
    // 除上下方向巡航外，屏蔽按键长按重复触发，防止重复提交/重复弹窗
    if (event.repeat && item.parsed.key !== 'arrowup' && item.parsed.key !== 'arrowdown') {
      return
    }
    if (typing && !item.allowInInput) continue
    if (item.parsed.singleChar && !singleCharShortcutsEnabled.value) continue
    if (item.when && !item.when()) continue
    const result = item.handler(event)
    if (result === false) continue
    if (item.preventDefault !== false) {
      event.preventDefault()
    }
    return
  }
}

function ensureGlobalListener() {
  if (listenerAttached || typeof window === 'undefined') return
  window.addEventListener('keydown', onWindowKeydown)
  listenerAttached = true
}

function maybeDetachGlobalListener() {
  if (!listenerAttached || registry.length > 0 || typeof window === 'undefined') return
  window.removeEventListener('keydown', onWindowKeydown)
  listenerAttached = false
}

/** 注册单个快捷键，在当前 Vue effectScope 销毁时自动注销 */
export function useKeyboardShortcut(options: KeyboardShortcutOptions): () => void {
  const entry: RegisteredShortcut = {
    ...options,
    id: nextId++,
    parsed: parseCombo(options.combo),
  }
  registry.push(entry)
  ensureGlobalListener()

  const unregister = () => {
    const idx = registry.findIndex((item) => item.id === entry.id)
    if (idx !== -1) registry.splice(idx, 1)
    maybeDetachGlobalListener()
  }

  onScopeDispose(unregister)
  return unregister
}

/** 批量注册多个快捷键，统一随当前组件生命周期清理 */
export function useKeyboardShortcuts(list: KeyboardShortcutOptions[]): () => void {
  const cleanups = list.map((item) => useKeyboardShortcut(item))
  return () => {
    for (const stop of cleanups) stop()
  }
}

// 跨组件全局壳层快捷键总线（避免多层 props / event 透传）
export const shortcutModalOpen = ref(false)
export const aiLauncherToggleSeq = ref(0)
export const notificationToggleSeq = ref(0)
export const tenantSwitcherToggleSeq = ref(0)
export const operationsToolkitOpenSeq = ref(0)
export const operationsToolkitInitialTab = ref<'timezone' | 'cron' | 'file' | undefined>(undefined)

export function toggleShortcutModal() {
  shortcutModalOpen.value = !shortcutModalOpen.value
}

export function triggerAiLauncherToggle() {
  aiLauncherToggleSeq.value += 1
}

export function triggerNotificationToggle() {
  notificationToggleSeq.value += 1
}

export function triggerTenantSwitcherToggle() {
  tenantSwitcherToggleSeq.value += 1
}

export function triggerOperationsToolkitOpen(tab?: 'timezone' | 'cron' | 'file') {
  operationsToolkitInitialTab.value = tab
  operationsToolkitOpenSeq.value += 1
}

/** 页面级通用行为：聚焦主内容区第一个可见搜索/筛选输入框 */
export function focusPrimarySearchInput(): boolean {
  const root = document.querySelector<HTMLElement>('.layout-main__content')
  if (!root) return false
  const selectors = [
    '[data-shortcut-search] input:not([disabled]):not([readonly])',
    'input[data-shortcut-search]:not([disabled]):not([readonly])',
    '.pro-search-bar input.el-input__inner:not([disabled]):not([readonly])',
    '.filter-bar input.el-input__inner:not([disabled]):not([readonly])',
    '.query-bar input.el-input__inner:not([disabled]):not([readonly])',
    '.toolbar input.el-input__inner:not([disabled]):not([readonly])',
    'input[type="search"]:not([disabled]):not([readonly])',
    '.workspace-card input.el-input__inner:not([disabled]):not([readonly])',
  ]
  for (const sel of selectors) {
    const candidates = root.querySelectorAll<HTMLInputElement>(sel)
    for (const input of candidates) {
      if (isElementVisible(input)) {
        input.focus()
        input.select?.()
        return true
      }
    }
  }
  return false
}

/** 页面级通用行为：点击当前页可见的主刷新按钮 */
export function triggerPrimaryRefresh(): boolean {
  const root = document.querySelector<HTMLElement>('.layout-main__content')
  if (!root) return false
  const explicit = root.querySelector<HTMLButtonElement>('[data-shortcut-refresh]:not([disabled])')
  if (explicit && isElementVisible(explicit)) {
    explicit.click()
    return true
  }
  const buttons = root.querySelectorAll<HTMLButtonElement>('button:not([disabled])')
  for (const btn of buttons) {
    if (!isElementVisible(btn)) continue
    const label =
      `${btn.getAttribute('aria-label') ?? ''} ${btn.getAttribute('title') ?? ''} ${btn.textContent ?? ''}`
        .trim()
        .toLowerCase()
    if (
      label === '刷新' ||
      label === 'refresh' ||
      /^(刷新|重新加载|refresh|reload)\b/.test(label)
    ) {
      btn.click()
      return true
    }
  }
  return false
}

/** 页面级通用行为：点击当前页顶部操作区的主新建按钮 */
export function triggerPrimaryCreate(): boolean {
  const root = document.querySelector<HTMLElement>('.layout-main__content')
  if (!root) return false
  const explicit = root.querySelector<HTMLButtonElement>('[data-shortcut-create]:not([disabled])')
  if (explicit && isElementVisible(explicit)) {
    explicit.click()
    return true
  }
  const buttons = root.querySelectorAll<HTMLButtonElement>(
    '.page-header button.el-button--primary:not([disabled]), .pro-table__toolbar button.el-button--primary:not([disabled]), .toolbar button.el-button--primary:not([disabled])',
  )
  for (const btn of buttons) {
    if (!isElementVisible(btn)) continue
    const text = (btn.textContent ?? '').trim()
    if (/^(新建|创建|新增|添加|New\b|Create\b|Add\b)/i.test(text)) {
      btn.click()
      return true
    }
  }
  return false
}

/** 弹窗/抽屉表单通用提交：按 ⌘Enter / Ctrl+Enter 点击当前最顶层表单底栏的主按钮 */
export function submitActiveFormOverlay(): boolean {
  // 存在确认弹窗（ElMessageBox）或展开下拉菜单时严禁穿透到底层表单，避免重复触发提交或误确认
  if (hasOpenPopper()) return false
  const messageBoxes = Array.from(
    document.querySelectorAll<HTMLElement>(
      '.el-overlay:not([style*="display: none"]) .el-message-box',
    ),
  ).filter((el) => isElementVisible(el))
  if (messageBoxes.length > 0) return false

  const overlays = Array.from(
    document.querySelectorAll<HTMLElement>(
      '.el-overlay:not([style*="display: none"]) .el-dialog:not(.command-palette), .el-overlay:not([style*="display: none"]):not(.is-penetrable) .el-drawer:not(.ai-assistant-drawer)',
    ),
  ).filter((el) => isElementVisible(el))
  const topOverlay = overlays.at(-1)
  if (!topOverlay) return false

  // 仅响应显式声明 data-shortcut-submit 的主按钮（FormDialog / FormDrawer 已统一标注），不再猜测任意 primary 按钮
  const primaryBtn = topOverlay.querySelector<HTMLButtonElement>(
    '[data-shortcut-submit]:not([disabled]):not(.is-loading)',
  )
  if (!primaryBtn || !isElementVisible(primaryBtn)) return false
  primaryBtn.click()
  return true
}

/** 判断是否存在展开中的下拉菜单 / 气泡浮层，避免方向键与 Enter 抢占下拉选择 */
function hasOpenPopper(): boolean {
  if (typeof document === 'undefined') return false
  const poppers = document.querySelectorAll<HTMLElement>(
    '.el-popper[aria-hidden="false"], .el-select__popper:not([style*="display: none"])',
  )
  for (const popper of poppers) {
    if (isElementVisible(popper)) return true
  }
  return false
}

function extractVisibleRowsFromTable(table: HTMLElement): HTMLTableRowElement[] {
  if (!isElementVisible(table)) return []
  const body = table.querySelector<HTMLElement>('.el-table__body-wrapper tbody')
  if (!body) return []
  return Array.from(body.querySelectorAll<HTMLTableRowElement>('tr.el-table__row')).filter((row) =>
    isElementVisible(row),
  )
}

interface TableRowsContext {
  table: HTMLElement
  rows: HTMLTableRowElement[]
}

interface PaginationScope {
  scope: HTMLElement
}

let activeKeyboardTable: HTMLElement | null = null
let activeKeyboardRowId: string | null = null
let activeKeyboardRowIndex = -1

function resetStaleActiveTable(root: HTMLElement): void {
  if (
    activeKeyboardTable &&
    (!activeKeyboardTable.isConnected || !root.contains(activeKeyboardTable))
  ) {
    activeKeyboardTable = null
    activeKeyboardRowId = null
    activeKeyboardRowIndex = -1
  }
}

function rowIdentity(row: HTMLTableRowElement, index: number): string {
  const explicit = row.dataset.rowKey ?? row.dataset.kbRowId
  if (explicit) return `key:${explicit}`
  const primary = row.querySelector<HTMLElement>(
    '[data-shortcut-copy-id], .copyable-text__value, a.cell-link, a.trace-link',
  )
  const primaryText = (primary?.textContent ?? '').replace(/\s+/g, ' ').trim()
  if (primaryText && primaryText !== '—') return `id:${primaryText}`
  const cells = Array.from(row.querySelectorAll('td'))
    .slice(0, 5)
    .map((cell) => (cell.textContent ?? '').replace(/\s+/g, ' ').trim())
  const fingerprint = cells.join('|')
  return fingerprint ? `cells:${fingerprint}` : `index:${index}`
}

function findFocusedTable(root: HTMLElement): HTMLElement | null {
  const activeEl = document.activeElement
  if (!(activeEl instanceof HTMLElement) || !root.contains(activeEl)) return null
  const focusedTable = activeEl.closest<HTMLElement>('.el-table.console-table')
  if (focusedTable && isElementVisible(focusedTable)) return focusedTable
  const focusedScope = activeEl.closest<HTMLElement>(
    '.pro-table, .el-tab-pane, .section-card, .workspace-card',
  )
  if (!focusedScope) return null
  const scopedTables = focusedScope.querySelectorAll<HTMLElement>('.el-table.console-table')
  for (const table of scopedTables) {
    if (isElementVisible(table)) return table
  }
  return null
}

function findPrimaryVisibleTableRows(): TableRowsContext | null {
  const root = document.querySelector<HTMLElement>('.layout-main__content')
  if (!root) return null
  resetStaleActiveTable(root)

  const focusedTable = findFocusedTable(root)
  if (focusedTable) {
    const rows = extractVisibleRowsFromTable(focusedTable)
    if (rows.length > 0) return { table: focusedTable, rows }
  }

  // 高亮行所在表格优先，避免焦点短暂离开表格后跨表巡航
  const activeRows = root.querySelectorAll<HTMLTableRowElement>(
    'tr.el-table__row[data-kb-active="true"]',
  )
  for (const row of activeRows) {
    if (!isElementVisible(row)) continue
    const table = row.closest<HTMLElement>('.el-table.console-table')
    if (!table || !isElementVisible(table)) continue
    const rows = extractVisibleRowsFromTable(table)
    if (rows.length > 0) return { table, rows }
  }

  if (activeKeyboardTable && isElementVisible(activeKeyboardTable)) {
    const rows = extractVisibleRowsFromTable(activeKeyboardTable)
    if (rows.length > 0) return { table: activeKeyboardTable, rows }
  }

  const tables = root.querySelectorAll<HTMLElement>('.el-table.console-table')
  for (const table of tables) {
    const rows = extractVisibleRowsFromTable(table)
    if (rows.length > 0) return { table, rows }
  }
  return null
}

function clearKeyboardRowMarkers(root: HTMLElement, targetTable: HTMLElement): void {
  const rowsToClear = new Set<HTMLTableRowElement>()
  root
    .querySelectorAll<HTMLTableRowElement>('tr.el-table__row[data-kb-active="true"]')
    .forEach((row) => {
      rowsToClear.add(row)
    })
  targetTable.querySelectorAll<HTMLTableRowElement>('tr.el-table__row').forEach((row) => {
    if (row.classList.contains('current-row')) rowsToClear.add(row)
  })
  if (activeKeyboardTable?.isConnected) {
    activeKeyboardTable
      .querySelectorAll<HTMLTableRowElement>('tr.el-table__row.current-row')
      .forEach((row) => {
        rowsToClear.add(row)
      })
  }
  for (const row of rowsToClear) {
    row.classList.remove('current-row')
    delete row.dataset.kbActive
  }
}

function markActiveTableRow(
  table: HTMLElement,
  rows: HTMLTableRowElement[],
  index: number,
): HTMLTableRowElement | null {
  const target = rows[index]
  if (!target) return null
  const root = document.querySelector<HTMLElement>('.layout-main__content')
  if (root) clearKeyboardRowMarkers(root, table)
  target.classList.add('current-row')
  target.dataset.kbActive = 'true'
  activeKeyboardTable = table
  activeKeyboardRowId = rowIdentity(target, index)
  activeKeyboardRowIndex = index
  // 同步移动真实 DOM 焦点到高亮行，避免工具栏残留焦点导致按 Enter 误触发旧按钮
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
  target.focus?.({ preventScroll: true })
  target.scrollIntoView?.({ block: 'nearest' })
  return target
}

function locateExactActiveRow(table: HTMLElement, rows: HTMLTableRowElement[]): number {
  if (activeKeyboardTable === table && activeKeyboardRowId) {
    const byIdentity = rows.findIndex(
      (row, index) => rowIdentity(row, index) === activeKeyboardRowId,
    )
    if (byIdentity >= 0) return byIdentity
    return -1
  }
  const markedIndex = rows.findIndex((row) => row.dataset.kbActive === 'true')
  if (markedIndex >= 0) {
    activeKeyboardTable = table
    activeKeyboardRowId = rowIdentity(rows[markedIndex], markedIndex)
    activeKeyboardRowIndex = markedIndex
    return markedIndex
  }
  return -1
}

function locateActiveRowByIdentity(
  table: HTMLElement,
  rows: HTMLTableRowElement[],
): HTMLTableRowElement | null {
  const index = locateExactActiveRow(table, rows)
  return index >= 0 ? (rows[index] ?? null) : null
}

/** Shift+Tab 等操作把焦点移出表格后，行级 Enter/Space 不再作用到旧高亮行 */
function hasFocusLeftActiveTable(activeRow: HTMLElement): boolean {
  const activeEl = document.activeElement
  if (!(activeEl instanceof HTMLElement) || activeEl === document.body) return false
  return activeEl !== activeRow && !activeRow.contains(activeEl)
}

/**
 * 列表表格键盘巡航：按 ↑ / ↓ 移动当前高亮行并滚入视口。
 * 按稳定行标识跟踪活动行，排序或行刷新后仍落在同一业务行；若行已消失则按原位置继续。
 */
export function moveActiveTableRow(direction: 1 | -1): boolean {
  if (hasOpenPopper()) return false
  const context = findPrimaryVisibleTableRows()
  if (!context) return false
  const { table, rows } = context

  let currentIdx = locateExactActiveRow(table, rows)
  if (currentIdx < 0 && activeKeyboardTable === table && activeKeyboardRowIndex >= 0) {
    currentIdx = Math.min(activeKeyboardRowIndex, rows.length - 1)
  }
  const nextIdx =
    currentIdx < 0
      ? direction > 0
        ? 0
        : rows.length - 1
      : Math.min(rows.length - 1, Math.max(0, currentIdx + direction))

  return Boolean(markActiveTableRow(table, rows, nextIdx))
}

/** 列表表格首行 / 末行快捷跳转（Home / End） */
export function moveActiveTableRowEdge(edge: 'first' | 'last'): boolean {
  if (hasOpenPopper()) return false
  const context = findPrimaryVisibleTableRows()
  if (!context) return false
  const { table, rows } = context
  const targetIdx = edge === 'first' ? 0 : rows.length - 1
  return Boolean(markActiveTableRow(table, rows, targetIdx))
}

/** 切换当前高亮行的多选复选框（Space） */
export function toggleActiveTableRowSelection(): boolean {
  if (hasOpenPopper()) return false
  const activeEl = document.activeElement
  if (
    activeEl instanceof HTMLElement &&
    activeEl !== document.body &&
    activeEl.closest('button, a, [role="button"], [role="tab"]')
  ) {
    return false
  }
  const context = findPrimaryVisibleTableRows()
  if (!context) return false
  const activeRow = locateActiveRowByIdentity(context.table, context.rows)
  if (!activeRow || hasFocusLeftActiveTable(activeRow)) return false
  const checkbox = activeRow.querySelector<HTMLElement>(
    '.el-table-column--selection .el-checkbox__original:not([disabled]), .el-table-column--selection input[type="checkbox"]:not([disabled])',
  )
  if (!checkbox) return false
  checkbox.click()
  return true
}

/** 提取当前高亮行的主标识文本（用于 Y 快捷复制对象 ID） */
export function readActiveTableRowIdentifier(): string | null {
  if (hasOpenPopper()) return null
  const context = findPrimaryVisibleTableRows()
  if (!context) return null
  const activeRow = locateActiveRowByIdentity(context.table, context.rows)
  if (!activeRow) return null
  const primary = activeRow.querySelector<HTMLElement>(
    'a.cell-link, a.trace-link, .copyable-text__value, [data-shortcut-copy-id]',
  )
  const text = (primary?.textContent ?? '').trim()
  return text && text !== '—' ? text : null
}

/**
 * 打开当前键盘高亮行的主详情（优先点击行内主链接，否则触发行点击以打开主从检查器/详情抽屉）。
 * 若用户焦点停留在按钮/链接上或无高亮行，返回 false 交回浏览器原生行为。
 */
export function openActiveTableRow(): boolean {
  if (hasOpenPopper()) return false
  const activeEl = document.activeElement
  if (
    activeEl instanceof HTMLElement &&
    activeEl !== document.body &&
    activeEl.closest('button, a, [role="button"], [role="tab"]')
  ) {
    return false
  }
  const context = findPrimaryVisibleTableRows()
  if (!context) return false
  const activeRow = locateActiveRowByIdentity(context.table, context.rows)
  if (!activeRow || hasFocusLeftActiveTable(activeRow)) return false

  const primaryLink = activeRow.querySelector<HTMLElement>(
    'a.cell-link, a.trace-link, [data-shortcut-open]',
  )
  if (primaryLink && isElementVisible(primaryLink)) {
    primaryLink.click()
    return true
  }
  // 严禁盲点行内普通按钮（如“设为当前租户”）；仅对 <tr> 自身派发点击以兼容主从检查器 @row-click
  activeRow.click()
  return true
}

/** 详情抽屉关闭后归还焦点到触发行；触发行已消失时回到当前活动表的稳定行或相邻行 */
export function restoreActiveTableRowFocus(): boolean {
  const context = findPrimaryVisibleTableRows()
  if (!context) return false
  const { table, rows } = context
  const exact = locateExactActiveRow(table, rows)
  if (exact >= 0) {
    return Boolean(markActiveTableRow(table, rows, exact))
  }
  if (activeKeyboardTable === table && activeKeyboardRowIndex >= 0) {
    const fallbackIdx = Math.min(activeKeyboardRowIndex, rows.length - 1)
    return Boolean(markActiveTableRow(table, rows, fallbackIdx))
  }
  return false
}

function resolveActiveTable(root: HTMLElement): HTMLElement | null {
  resetStaleActiveTable(root)
  const focusedTable = findFocusedTable(root)
  if (focusedTable) return focusedTable

  const activeRows = root.querySelectorAll<HTMLTableRowElement>(
    'tr.el-table__row[data-kb-active="true"]',
  )
  for (const row of activeRows) {
    if (!isElementVisible(row)) continue
    const table = row.closest<HTMLElement>('.el-table.console-table')
    if (table && isElementVisible(table)) return table
  }

  if (activeKeyboardTable && isElementVisible(activeKeyboardTable)) return activeKeyboardTable

  const tables = root.querySelectorAll<HTMLElement>('.el-table.console-table')
  for (const table of tables) {
    if (!isElementVisible(table)) continue
    if (extractVisibleRowsFromTable(table).length > 0) return table
  }
  return null
}

function findPaginationScopes(table: HTMLElement, root: HTMLElement): PaginationScope[] {
  const ownProTable = table.closest<HTMLElement>('.pro-table')
  if (ownProTable) return [{ scope: ownProTable }]
  const nearest = table.closest<HTMLElement>(
    '.pro-table, .el-tab-pane, .workspace-card, .section-card',
  )
  return collectScopesFromElement(nearest ?? table.parentElement ?? table, root)
}

function clickPaginationInScopes(scopes: PaginationScope[], buttonClass: string): boolean {
  for (const { scope } of scopes) {
    const anyButton = scope.querySelector<HTMLButtonElement>(
      `.table-pager-bar button.${buttonClass}, .pro-pagination button.${buttonClass}`,
    )
    if (!anyButton) continue
    if (anyButton.disabled || !isElementVisible(anyButton)) return false
    anyButton.click()
    return true
  }
  return false
}

function collectScopesFromElement(start: HTMLElement, root: HTMLElement): PaginationScope[] {
  const scopes: PaginationScope[] = []
  const seen = new Set<HTMLElement>()
  let scope: HTMLElement | null = start
  while (scope && scope !== root) {
    if (!seen.has(scope)) {
      seen.add(scope)
      scopes.push({ scope })
    }
    scope = scope.parentElement
  }
  return scopes
}

/** 翻页快捷键：按 [ 上一页 / 按 ] 下一页，只驱动当前活动表所属容器的分页条 */
export function triggerPrimaryPagination(direction: -1 | 1): boolean {
  if (hasOpenPopper()) return false
  const root = document.querySelector<HTMLElement>('.layout-main__content')
  if (!root) return false
  const buttonClass = direction < 0 ? 'btn-prev' : 'btn-next'
  resetStaleActiveTable(root)

  // 焦点所在表优先；否则取当前键盘高亮行所在表，绝不回退到同页其他表的分页器
  const focusedTable = findFocusedTable(root)
  if (focusedTable) {
    return clickPaginationInScopes(findPaginationScopes(focusedTable, root), buttonClass)
  }

  const activeRows = root.querySelectorAll<HTMLTableRowElement>(
    'tr.el-table__row[data-kb-active="true"]',
  )
  for (const row of activeRows) {
    if (!isElementVisible(row)) continue
    const ownProTable = row.closest<HTMLElement>('.pro-table')
    if (ownProTable) return clickPaginationInScopes([{ scope: ownProTable }], buttonClass)
    const scope =
      row.closest<HTMLElement>('.el-tab-pane, .workspace-card, .section-card') ??
      row.closest<HTMLElement>('.el-table.console-table')
    if (scope) return clickPaginationInScopes(collectScopesFromElement(scope, root), buttonClass)
  }

  const table = resolveActiveTable(root)
  if (!table) return false
  return clickPaginationInScopes(findPaginationScopes(table, root), buttonClass)
}

/** 获取当前最顶层可见的模态弹窗或抽屉容器（供浮层内 Tab 切换与提交复用） */
export function findTopBlockingOverlay(): HTMLElement | null {
  const overlays = Array.from(
    document.querySelectorAll<HTMLElement>(
      '.el-overlay:not([style*="display: none"]) .el-dialog:not(.command-palette), .el-overlay:not([style*="display: none"]):not(.is-penetrable) .el-drawer:not(.ai-assistant-drawer)',
    ),
  ).filter((el) => isElementVisible(el))
  return overlays.at(-1) ?? null
}

/** 主 Tab 快捷切换：按 Alt+1~9 切换当前最顶层弹窗/抽屉或主内容区可见 Tab 栏的第 N 项 */
export function switchPrimaryTabByIndex(index1Based: number): boolean {
  if (hasOpenPopper() || index1Based < 1) return false
  const scope =
    findTopBlockingOverlay() ?? document.querySelector<HTMLElement>('.layout-main__content')
  if (!scope) return false
  const navs = [
    ...scope.querySelectorAll<HTMLElement>('.pill-tabs .el-tabs__nav'),
    ...scope.querySelectorAll<HTMLElement>('.el-tabs__nav'),
  ]
  for (const nav of navs) {
    if (!isElementVisible(nav)) continue
    const tabs = Array.from(
      nav.querySelectorAll<HTMLElement>('.el-tabs__item:not(.is-disabled)'),
    ).filter((tab) => isElementVisible(tab))
    const target = tabs[index1Based - 1]
    if (target) {
      target.click()
      return true
    }
  }
  return false
}

/** 筛选区一键重置：按 Shift+R 触发当前页可见的「重置」按钮 */
export function triggerPrimaryReset(): boolean {
  if (hasOpenPopper()) return false
  const root = document.querySelector<HTMLElement>('.layout-main__content')
  if (!root) return false
  const explicit = root.querySelector<HTMLButtonElement>('[data-shortcut-reset]:not([disabled])')
  if (explicit && isElementVisible(explicit)) {
    explicit.click()
    return true
  }
  const buttons = root.querySelectorAll<HTMLButtonElement>(
    '.query-bar button:not([disabled]), .list-query-bar button:not([disabled]), .pro-table__query button:not([disabled]), .filter-bar button:not([disabled])',
  )
  for (const btn of buttons) {
    if (!isElementVisible(btn)) continue
    const text = (btn.textContent ?? '').trim().toLowerCase()
    if (text === '重置' || text === 'reset') {
      btn.click()
      return true
    }
  }
  return false
}

/** 在主内容区输入框内按 Esc：失焦退出输入态，便于无缝切回表格 ↑/↓ 巡航 */
export function blurActiveMainInput(): boolean {
  if (hasOpenPopper() || hasBlockingOverlay()) return false
  const active = document.activeElement
  if (!(active instanceof HTMLElement)) return false
  if (!isTypingTarget(active)) return false
  if (!active.closest('.layout-main__content')) return false
  active.blur()
  return true
}

/** 表单弹窗 / 抽屉打开后自动聚焦首个可编辑输入框，打开即可直接输入 */
export function focusFirstEditableOverlayInput(overlaySelector: string): boolean {
  const overlays = Array.from(
    document.querySelectorAll<HTMLElement>(
      `.el-overlay:not([style*="display: none"]) ${overlaySelector}`,
    ),
  ).filter((el) => isElementVisible(el))
  const topOverlay = overlays.at(-1)
  if (!topOverlay) return false
  const active = document.activeElement
  if (active instanceof HTMLElement && topOverlay.contains(active) && isTypingTarget(active)) {
    return false
  }
  const input = topOverlay.querySelector<HTMLElement>(
    'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([disabled]):not([readonly]), textarea:not([disabled]):not([readonly])',
  )
  if (!input || !isElementVisible(input)) return false
  input.focus()
  return true
}
