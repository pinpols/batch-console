import type { App, ComponentInternalInstance } from 'vue'
import { getCurrentInstance } from 'vue'
import { analyzeTextContent } from '@/components/common/textOverflow'
import { i18n } from '@/locales'
import {
  closeGlobalTableTextPopover,
  globalTableTextPopoverState,
  openGlobalTableTextPopover,
} from './tableTextPopoverBus'

interface TableOverflowRuntime {
  ro?: ResizeObserver
  mo?: MutationObserver
  frame?: number
  onClick: (event: MouseEvent) => void
  onKeydown: (event: KeyboardEvent) => void
}

const runtimeMap = new WeakMap<HTMLElement, TableOverflowRuntime>()

/**
 * 含有交互控件、状态徽章、自定义组件或明确多行堆叠容器的单元格跳过自动接管，
 * 仅处理纯文本 / 纯内联文本单元格，保证零破坏既有自定义列布局。
 */
const EXCLUDED_CHILD_SELECTOR = [
  '.copyable-text',
  '.table-text-cell',
  '.table-actions',
  '.cell-inline-pair',
  '.cell-metric-pair',
  '.status-tag',
  '.el-tag',
  '.el-button',
  '.el-switch',
  '.el-checkbox',
  '.el-radio',
  '.el-progress',
  '.el-dropdown',
  '.el-input',
  '.el-select',
  '.el-tooltip__trigger',
  'button',
  'a',
  'input',
  'select',
  'textarea',
  'svg',
  'img',
  'div',
  'p',
  'ul',
  'ol',
  'table',
  'br',
  'pre',
].join(', ')

const EMPTY_PLACEHOLDERS = new Set(['', '-', '—', '--', 'N/A', 'null', 'undefined'])

export function shouldManageTableOverflow(el: HTMLElement | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false
  if (el.hasAttribute('data-no-table-overflow') || el.classList.contains('no-table-overflow')) {
    return false
  }
  return true
}

export function isPlainTextTableCell(cell: HTMLElement): boolean {
  if (cell.hasAttribute('data-no-table-overflow')) return false
  if (cell.closest('.el-table-column--selection, .el-table__expand-column')) return false
  // 已有 Element Plus show-overflow-tooltip 的单元格不重复叠用
  if (cell.classList.contains('el-tooltip')) return false
  if (cell.querySelector(EXCLUDED_CHILD_SELECTOR)) return false
  const text = cell.textContent?.trim() ?? ''
  if (EMPTY_PLACEHOLDERS.has(text)) return false
  // 仅允许纯文本节点或单层简单 <span>（如 formatter 或 muted span）
  if (cell.children.length > 2) return false
  for (const child of Array.from(cell.children)) {
    if (child.tagName !== 'SPAN') return false
    if (child.children.length > 0) return false
  }
  return true
}

/** 根据 td 的列类名（el-table_X_column_Y）或列下标反查表头列名，供详情浮层标题展示 */
export function resolveColumnHeaderTitle(tableEl: HTMLElement, td: HTMLElement): string {
  const colClass = Array.from(td.classList).find((cls) => /^el-table_\d+_column_\d+$/.test(cls))
  if (colClass) {
    const th = tableEl.querySelector<HTMLElement>(`th.${colClass} .cell`)
    const label = th?.textContent?.trim()
    if (label) return label
  }
  const row = td.parentElement
  if (row) {
    const colIndex = Array.from(row.children).indexOf(td)
    if (colIndex >= 0) {
      const headers = tableEl.querySelectorAll<HTMLElement>('.el-table__header th .cell')
      const label = headers[colIndex]?.textContent?.trim()
      if (label) return label
    }
  }
  return ''
}

function clearCellOverflowAttrs(cell: HTMLElement) {
  delete cell.dataset.tableTextTruncated
  if (cell.dataset.tableTextManaged === '1') {
    cell.removeAttribute('tabindex')
    cell.removeAttribute('role')
    cell.removeAttribute('aria-label')
    delete cell.dataset.tableTextManaged
  }
}

export function scanTablePlainTextOverflow(tableEl: HTMLElement): void {
  if (!shouldManageTableOverflow(tableEl)) return
  const cells = tableEl.querySelectorAll<HTMLElement>('.el-table__body td.el-table__cell > .cell')
  for (const cell of cells) {
    if (!isPlainTextTableCell(cell)) {
      delete cell.dataset.tableTextCell
      clearCellOverflowAttrs(cell)
      continue
    }
    cell.dataset.tableTextCell = 'plain'
    const text = cell.textContent?.trim() ?? ''
    const isClipped = cell.clientWidth > 0 && cell.scrollWidth - cell.clientWidth > 1
    const analyzed = isClipped ? null : analyzeTextContent(text)
    const isStructuredShortJson =
      analyzed !== null &&
      (analyzed.kind === 'kv-json' || analyzed.kind === 'json-array') &&
      text.length >= 24

    if (isClipped || isStructuredShortJson) {
      cell.dataset.tableTextTruncated = 'true'
      cell.dataset.tableTextManaged = '1'
      cell.setAttribute('tabindex', '0')
      cell.setAttribute('role', 'button')
      const td = cell.closest<HTMLElement>('td.el-table__cell')
      const colTitle = td ? resolveColumnHeaderTitle(tableEl, td) : ''
      const inspectLabel = i18n.global.t('common.viewFullValue')
      // 严禁将单元格业务原文拼入 aria-label（全站遥测会在捕获阶段读取 [role="button"] 的 aria-label）
      cell.setAttribute('aria-label', colTitle ? `${colTitle}：${inspectLabel}` : inspectLabel)
    } else {
      clearCellOverflowAttrs(cell)
    }
  }
}

function scheduleScan(tableEl: HTMLElement) {
  const rt = runtimeMap.get(tableEl)
  if (!rt) return
  if (typeof requestAnimationFrame !== 'function') {
    scanTablePlainTextOverflow(tableEl)
    return
  }
  if (rt.frame !== undefined) cancelAnimationFrame(rt.frame)
  rt.frame = requestAnimationFrame(() => {
    rt.frame = undefined
    scanTablePlainTextOverflow(tableEl)
  })
}

function activateTruncatedCell(tableEl: HTMLElement, cell: HTMLElement) {
  const text = cell.textContent?.trim() ?? ''
  if (!text) return
  const td = cell.closest<HTMLElement>('td.el-table__cell')
  const title = td ? resolveColumnHeaderTitle(tableEl, td) : ''
  openGlobalTableTextPopover({ anchor: cell, text, title })
}

export function attachTableOverflowObserver(tableEl: HTMLElement): () => void {
  if (!shouldManageTableOverflow(tableEl) || runtimeMap.has(tableEl)) {
    return () => {}
  }

  const onClick = (event: MouseEvent) => {
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    const cell = target.closest<HTMLElement>(
      '.el-table__body td.el-table__cell > .cell[data-table-text-truncated="true"]',
    )
    if (!cell || !tableEl.contains(cell)) return
    // 若用户正在拖选文字，不抢占点击事件
    const selected = window.getSelection?.()?.toString() ?? ''
    if (selected.length > 0) return
    event.stopPropagation()
    activateTruncatedCell(tableEl, cell)
  }

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    if (target.dataset.tableTextTruncated !== 'true') return
    if (!tableEl.contains(target)) return
    event.preventDefault()
    event.stopPropagation()
    activateTruncatedCell(tableEl, target)
  }

  const rt: TableOverflowRuntime = { onClick, onKeydown }
  runtimeMap.set(tableEl, rt)

  // 捕获阶段先于 Element Plus 行级 @row-click 冒泡执行，仅拦截被截断的纯文本单元格
  tableEl.addEventListener('click', onClick, true)
  tableEl.addEventListener('keydown', onKeydown, true)

  if (typeof ResizeObserver !== 'undefined') {
    rt.ro = new ResizeObserver(() => scheduleScan(tableEl))
    rt.ro.observe(tableEl)
  }
  if (typeof MutationObserver !== 'undefined') {
    const body = tableEl.querySelector('.el-table__body-wrapper') ?? tableEl
    rt.mo = new MutationObserver(() => scheduleScan(tableEl))
    rt.mo.observe(body, { childList: true, subtree: true, characterData: true })
  }

  scheduleScan(tableEl)

  return () => {
    tableEl.removeEventListener('click', onClick, true)
    tableEl.removeEventListener('keydown', onKeydown, true)
    if (
      globalTableTextPopoverState.anchor &&
      tableEl.contains(globalTableTextPopoverState.anchor)
    ) {
      closeGlobalTableTextPopover(false)
    }
    rt.ro?.disconnect()
    rt.mo?.disconnect()
    if (rt.frame !== undefined && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rt.frame)
    }
    runtimeMap.delete(tableEl)
  }
}

/**
 * 全局接管所有 <ProTable> 与裸 <el-table> 的纯文本长列：
 * 1. 自动防止长文本撑爆行高（单行省略）；
 * 2. 溢出或包含结构化 JSON 时可点击/键盘直接弹出统一的有界结构化详情浮层（零每格额外组件实例）。
 */
export function installGlobalTableOverflow(app: App): void {
  const detachMap = new WeakMap<object, () => void>()
  app.mixin({
    mounted() {
      const instance = getCurrentInstance() as ComponentInternalInstance | null
      if (!instance || instance.type?.name !== 'ElTable') return
      const el = instance.vnode.el as HTMLElement | null
      if (!shouldManageTableOverflow(el)) return
      detachMap.set(instance, attachTableOverflowObserver(el))
    },
    updated() {
      const instance = getCurrentInstance() as ComponentInternalInstance | null
      if (!instance || instance.type?.name !== 'ElTable') return
      const el = instance.vnode.el as HTMLElement | null
      if (el && runtimeMap.has(el)) {
        scheduleScan(el)
      }
    },
    beforeUnmount() {
      const instance = getCurrentInstance() as ComponentInternalInstance | null
      if (!instance || instance.type?.name !== 'ElTable') return
      detachMap.get(instance)?.()
      detachMap.delete(instance)
    },
  })
}
