import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

export interface AiSelectionQuoteState {
  text: string
  top: number
  left: number
}

const MAX_SELECTION_LENGTH = 280
const MIN_SELECTION_LENGTH = 2

function normalizeSelectionText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function closestElement(node: Node | null): Element | null {
  if (!node) return null
  return node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
}

/**
 * 将引用的回答片段与用户的追问正文安全拼接为标准 Markdown 引用提问。
 */
export function formatQuotedAiPrompt(quote: string, prompt: string): string {
  const cleanQuote = normalizeSelectionText(quote).slice(0, MAX_SELECTION_LENGTH)
  const cleanPrompt = prompt.trim()
  if (!cleanQuote) return cleanPrompt
  const quotedLines = cleanQuote
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n')
  return cleanPrompt ? `${quotedLines}\n\n${cleanPrompt}` : quotedLines
}

/**
 * 桌面端助手回复划词「引用追问」浮动定位器（对标 Claude / ChatGPT Web）：
 * - 仅监听容器内带 `[data-ai-quotable="true"]` 的助手正文选区，不误触发按钮或输入框文本；
 * - 移动端显式禁用，避免与 iOS / Android 原生选词菜单冲突。
 */
export function useAiSelectionQuote(
  containerRef: Ref<HTMLElement | null>,
  options: { disabled?: Ref<boolean> } = {},
) {
  const selectionQuote = ref<AiSelectionQuoteState | null>(null)

  function clearSelectionQuote() {
    selectionQuote.value = null
  }

  function inspectSelection() {
    if (options.disabled?.value) {
      selectionQuote.value = null
      return
    }
    const container = containerRef.value
    if (!container || typeof window === 'undefined') {
      selectionQuote.value = null
      return
    }
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      selectionQuote.value = null
      return
    }
    const anchorEl = closestElement(selection.anchorNode)
    const focusEl = closestElement(selection.focusNode)
    if (!anchorEl || !focusEl || !container.contains(anchorEl) || !container.contains(focusEl)) {
      selectionQuote.value = null
      return
    }
    if (
      !anchorEl.closest('[data-ai-quotable="true"]') ||
      !focusEl.closest('[data-ai-quotable="true"]')
    ) {
      selectionQuote.value = null
      return
    }
    const normalized = normalizeSelectionText(selection.toString())
    if (normalized.length < MIN_SELECTION_LENGTH) {
      selectionQuote.value = null
      return
    }
    const rect = selection.getRangeAt(0).getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) {
      selectionQuote.value = null
      return
    }
    const viewportWidth = window.innerWidth || 1280
    const left = Math.min(Math.max(rect.left + rect.width / 2, 72), viewportWidth - 72)
    const top = Math.max(rect.top - 40, 12)
    selectionQuote.value = {
      text: normalized.slice(0, MAX_SELECTION_LENGTH),
      top,
      left,
    }
  }

  function onDocumentMouseDown(event: MouseEvent) {
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest('[data-ai-quote-popover="true"]')) return
    clearSelectionQuote()
  }

  function onDocumentKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && selectionQuote.value) {
      clearSelectionQuote()
    }
  }

  onMounted(() => {
    if (typeof document === 'undefined') return
    document.addEventListener('mousedown', onDocumentMouseDown)
    document.addEventListener('keydown', onDocumentKeyDown)
  })

  onBeforeUnmount(() => {
    if (typeof document === 'undefined') return
    document.removeEventListener('mousedown', onDocumentMouseDown)
    document.removeEventListener('keydown', onDocumentKeyDown)
  })

  return {
    selectionQuote,
    inspectSelection,
    clearSelectionQuote,
  }
}
