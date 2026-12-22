/**
 * 仅尝试原生 Clipboard API 写入，不做降级。
 * 供原本没有降级逻辑的调用方复用，避免静默增加新的复制行为。
 */
export async function writeClipboardText(text: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** 兼容老 webview / 非安全上下文：临时只读 textarea + execCommand('copy')。 */
function copyTextWithTextarea(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.top = '0'
  textarea.style.left = '-9999px'
  textarea.style.opacity = '0'
  textarea.style.fontSize = '16px'
  document.body.appendChild(textarea)
  try {
    textarea.focus({ preventScroll: true })
    textarea.select()
    textarea.setSelectionRange(0, text.length)
    return typeof document.execCommand === 'function' && document.execCommand('copy')
  } catch {
    return false
  } finally {
    document.body.removeChild(textarea)
  }
}

/**
 * 剪贴板写入工具：优先使用 Clipboard API；在非 HTTPS 局域网等非安全上下文中
 * 自动降级为临时只读 textarea + execCommand('copy')（兼容 iOS Safari）。
 */
export async function copyText(text: string): Promise<boolean> {
  if (!text) return false
  if (await writeClipboardText(text)) return true
  return copyTextWithTextarea(text)
}
