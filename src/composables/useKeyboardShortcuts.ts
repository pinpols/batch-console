import { onScopeDispose, ref } from 'vue'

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

/** 将内部快捷键表达式拆分为独立按键胶囊数组，供速查弹窗渲染多个 <kbd> */
export function formatShortcutTokens(combo: string, mac = isMacPlatform()): string[] {
  const parts = combo
    .toLowerCase()
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean)
  const out: string[] = []
  for (const part of parts) {
    if (part === 'mod') {
      out.push(mac ? '⌘' : 'Ctrl')
    } else if (part === 'alt') {
      out.push(mac ? '⌥' : 'Alt')
    } else if (part === 'shift') {
      out.push(mac ? '⇧' : 'Shift')
    } else if (part === 'enter') {
      out.push(mac ? '↵' : 'Enter')
    } else if (part === 'escape' || part === 'esc') {
      out.push('Esc')
    } else if (part === 'backspace') {
      out.push(mac ? '⌫' : 'Backspace')
    } else if (part.length === 1) {
      out.push(part.toUpperCase())
    } else {
      out.push(part)
    }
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

function parseCombo(combo: string): ParsedCombo {
  const parts = combo
    .toLowerCase()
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
  return { mod, alt, shift, key }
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

  // macOS Option+字母会产生特殊字符（如 Option+N → ˜），同时兼容 event.code 匹配
  if (parsed.alt && /^[a-z]$/.test(parsed.key)) {
    return eventKey === parsed.key || event.code === `Key${parsed.key.toUpperCase()}`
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
  if (event.isComposing || event.keyCode === 229) return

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
    if (typing && !item.allowInInput) continue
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

export function toggleShortcutModal() {
  shortcutModalOpen.value = !shortcutModalOpen.value
}

export function triggerAiLauncherToggle() {
  aiLauncherToggleSeq.value += 1
}

export function triggerNotificationToggle() {
  notificationToggleSeq.value += 1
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
  const overlays = Array.from(
    document.querySelectorAll<HTMLElement>(
      '.el-overlay:not([style*="display: none"]) .el-dialog:not(.command-palette), .el-overlay:not([style*="display: none"]):not(.is-penetrable) .el-drawer:not(.ai-assistant-drawer)',
    ),
  ).filter((el) => isElementVisible(el))
  const topOverlay = overlays.at(-1)
  if (!topOverlay) return false
  const primaryBtn = topOverlay.querySelector<HTMLButtonElement>(
    '.el-dialog__footer button.el-button--primary:not([disabled]):not(.is-loading), .el-drawer__footer button.el-button--primary:not([disabled]):not(.is-loading)',
  )
  if (!primaryBtn || !isElementVisible(primaryBtn)) return false
  primaryBtn.click()
  return true
}
