/**
 * 剪贴板写入工具：优先使用 Clipboard API，非安全上下文或异常时安全返回 false，由调用方决定提示文案。
 */
export async function copyText(text: string): Promise<boolean> {
  if (!text) return false
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      return false
    }
  }
  return false
}
