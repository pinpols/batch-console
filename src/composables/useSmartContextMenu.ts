import type { Component } from 'vue'

export type ContextMenuTargetKind = 'editable' | 'selection' | 'link' | 'cell' | 'page'

export interface ContextMenuTargetInfo {
  kind: ContextMenuTargetKind
  selectedText: string
  href: string
  cellText: string
  areaLabel: string
  contextSnippet: string
  editableEl: HTMLInputElement | HTMLTextAreaElement | null
  editableReadonly: boolean
}

export interface SmartContextMenuItem {
  id: string
  label: string
  icon: Component
  shortcut?: string
  disabled?: boolean
  dividerBefore?: boolean
  action: () => void
}

/**
 * 判断右键事件是否应直接放行给浏览器原生菜单：
 * - Shift + 右键：显式打开浏览器原生菜单（方便 DevTools 检查与翻译）
 * - 显式声明 data-native-contextmenu 的局部控件
 * - 密码输入框（input[type="password"]）：保留浏览器密码管理器/自动填充原生右键菜单
 * - 模态遮罩层本身（弹窗/抽屉外的暗色背景）：不弹出父页面右键菜单
 */
export function shouldBypassSmartContextMenu(event: MouseEvent): boolean {
  if (event.shiftKey) return true
  const target = event.target instanceof Element ? event.target : null
  if (!target) return false
  if (target.closest('[data-native-contextmenu]')) return true
  if (target instanceof HTMLInputElement && target.type === 'password') return true
  if (
    target.matches('.el-overlay, .el-overlay-dialog, .el-overlay-message-box, .m-pw-sheet-backdrop')
  ) {
    return true
  }
  return false
}

function readSelectionText(): string {
  if (typeof window === 'undefined') return ''
  return window.getSelection()?.toString().trim() ?? ''
}

function resolveEditableElement(target: Element): HTMLInputElement | HTMLTextAreaElement | null {
  const el = target.closest('input, textarea')
  if (el instanceof HTMLTextAreaElement) return el
  if (el instanceof HTMLInputElement) {
    const nonTextTypes = new Set([
      'checkbox',
      'radio',
      'button',
      'submit',
      'reset',
      'file',
      'range',
      'color',
    ])
    if (nonTextTypes.has(el.type)) return null
    return el
  }
  return null
}

function readEditableSelection(el: HTMLInputElement | HTMLTextAreaElement): string {
  const start = el.selectionStart ?? 0
  const end = el.selectionEnd ?? 0
  if (end > start) return el.value.slice(start, end)
  return ''
}

const SAFE_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:'])

function resolveAnchorHref(target: Element): string {
  const anchor = target.closest('a[href]')
  if (!(anchor instanceof HTMLAnchorElement)) return ''
  const raw = anchor.getAttribute('href')?.trim() ?? ''
  if (!raw || raw.startsWith('#')) return ''
  try {
    const parsed = new URL(raw, window.location.href)
    if (!SAFE_LINK_PROTOCOLS.has(parsed.protocol)) return ''
    return parsed.href
  } catch {
    return ''
  }
}

function resolveTableCellText(target: Element): string {
  if (target.closest('button, a, .row-actions, .el-switch, .el-checkbox')) return ''
  const cell = target.closest('.el-table__cell .cell, .el-descriptions__content')
  if (!cell) return ''
  const text = (cell.textContent ?? '').replace(/\s+/g, ' ').trim()
  if (!text || text === '—' || text === '-') return ''
  return text
}

const MAX_CONTEXT_SNIPPET = 400

function clipSnippet(raw: string, maxLen = MAX_CONTEXT_SNIPPET): string {
  const normalized = raw.replace(/\s+/g, ' ').trim()
  if (normalized.length <= maxLen) return normalized
  return `${normalized.slice(0, maxLen)}…`
}

const REGION_CONTAINER_SELECTOR =
  'article, section, .el-dialog, .el-drawer, .el-card, [class*="card"], [class*="kpi"], [class*="panel"], [class*="stat"], [class*="summary"]'

const REGION_HEADING_SELECTOR =
  'h1, h2, h3, h4, .el-card__header, .el-dialog__title, .el-drawer__title, header[class*="__head"], [class*="__title"], [class*="-title"], [class*="__label"]'

function resolveAreaLabel(target: Element | null): string {
  if (!target) return ''
  const formItem = target.closest('.el-form-item')
  const formLabel = formItem?.querySelector('.el-form-item__label')?.textContent?.trim()
  if (formLabel) return formLabel.slice(0, 60)

  const descCell = target.closest('.el-descriptions__cell')
  const descLabel = descCell?.previousElementSibling?.classList.contains('el-descriptions__label')
    ? descCell.previousElementSibling.textContent?.trim()
    : ''
  if (descLabel) return descLabel.slice(0, 60)

  const alertTitle = target
    .closest('.el-alert')
    ?.querySelector('.el-alert__title')
    ?.textContent?.trim()
  if (alertTitle) return alertTitle.slice(0, 60)

  let cursor: Element | null = target
  while (cursor && cursor !== document.body) {
    const container: Element | null = cursor.closest(REGION_CONTAINER_SELECTOR)
    if (!container || container === document.body) break
    const heading = Array.from(container.querySelectorAll(REGION_HEADING_SELECTOR)).find(
      (el) => !el.matches('form, .query-form, .el-form') && !el.closest('.query-form, form'),
    )
    const headingText = heading?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
    if (headingText) return headingText.slice(0, 40)
    cursor = container.parentElement
  }
  return ''
}

function resolveRegionSnippet(target: Element | null): string {
  if (!target) return ''
  const prioritySelectors = [
    '.el-alert',
    'tr.el-table__row',
    '.el-descriptions__cell',
    '.el-form-item',
    '[class*="kpi"]',
    '[class*="metric"]',
    '[class*="stat"]',
    'article',
    '.el-card',
    '[class*="card"]',
    'section',
  ]
  for (const selector of prioritySelectors) {
    const matched = target.closest(selector)
    if (!matched || matched.classList.contains('workspace-card')) continue
    const text = clipSnippet(matched.textContent ?? '')
    if (text.length >= 2) return text
  }
  const fallbackBlock = target.closest('p, li, pre, code, dd, td, th, span, div')
  const fallbackText = clipSnippet(fallbackBlock?.textContent ?? '')
  return fallbackText.length >= 2 ? fallbackText : ''
}

/**
 * 根据右键目标智能识别上下文类型，决定顶部情境动作与带入 AI 助手的区域上下文。
 */
export function resolveContextMenuTarget(event: MouseEvent): ContextMenuTargetInfo {
  const target = event.target instanceof Element ? event.target : null
  const areaLabel = resolveAreaLabel(target)
  const regionSnippet = resolveRegionSnippet(target)

  if (target) {
    const editableEl = resolveEditableElement(target)
    if (editableEl) {
      const editableSel = readEditableSelection(editableEl)
      return {
        kind: 'editable',
        selectedText: editableSel,
        href: '',
        cellText: '',
        areaLabel,
        contextSnippet: clipSnippet(editableSel || editableEl.value || regionSnippet),
        editableEl,
        editableReadonly: editableEl.readOnly || editableEl.disabled,
      }
    }
  }

  const selectedText = readSelectionText()
  if (selectedText) {
    return {
      kind: 'selection',
      selectedText,
      href: '',
      cellText: '',
      areaLabel,
      contextSnippet: clipSnippet(selectedText),
      editableEl: null,
      editableReadonly: false,
    }
  }
  if (target) {
    const href = resolveAnchorHref(target)
    if (href) {
      const linkText = target.closest('a[href]')?.textContent?.trim() ?? ''
      return {
        kind: 'link',
        selectedText: '',
        href,
        cellText: '',
        areaLabel,
        contextSnippet: clipSnippet(linkText ? `${linkText} (${href})` : href),
        editableEl: null,
        editableReadonly: false,
      }
    }
    const cellText = resolveTableCellText(target)
    if (cellText) {
      return {
        kind: 'cell',
        selectedText: '',
        href: '',
        cellText,
        areaLabel,
        contextSnippet: clipSnippet(regionSnippet || cellText),
        editableEl: null,
        editableReadonly: false,
      }
    }
  }
  return {
    kind: 'page',
    selectedText: '',
    href: '',
    cellText: '',
    areaLabel,
    contextSnippet: regionSnippet,
    editableEl: null,
    editableReadonly: false,
  }
}

/**
 * 将右键菜单坐标约束在当前视口内，防止右侧或底部被裁切。
 */
export function clampMenuPosition(
  x: number,
  y: number,
  menuWidth: number,
  menuHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 8,
): { left: number; top: number } {
  const maxLeft = Math.round(Math.max(margin, viewportWidth - menuWidth - margin))
  const maxTop = Math.round(Math.max(margin, viewportHeight - menuHeight - margin))
  const clampedLeft = Math.max(margin, Math.round(x))
  const clampedTop = Math.max(margin, Math.round(y))
  return {
    left: Math.min(clampedLeft, maxLeft),
    top: Math.min(clampedTop, maxTop),
  }
}

/**
 * 将顶部引用胶囊中的摘录与用户输入合并为最终发给 AI 的提问文本（避免污染编辑区）。
 */
export function mergeQuoteIntoPrompt(
  userPrompt: string,
  quote: string | undefined,
  scopeLabel: string,
  fallbackWithSnippet: string,
): string {
  const trimmedQuote = quote?.trim() ?? ''
  const trimmedPrompt = userPrompt.trim()
  if (!trimmedQuote) return trimmedPrompt
  if (!trimmedPrompt) return fallbackWithSnippet
  return `[${scopeLabel}]\n> ${trimmedQuote}\n\n${trimmedPrompt}`
}

export function consumeReferenceQuote(
  prompt: { value: string },
  store: { activeReference: { quote?: string; label: string } | null; clearReference: () => void },
  formatFallback: (params: { scope: string; snippet: string }) => string,
): void {
  const refObj = store.activeReference
  if (!refObj?.quote) return
  prompt.value = mergeQuoteIntoPrompt(
    prompt.value,
    refObj.quote,
    refObj.label,
    formatFallback({ scope: refObj.label, snippet: refObj.quote }),
  )
  store.clearReference()
}

export { resolveAreaLabel, clipSnippet }
