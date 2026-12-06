import { ElMessage } from 'element-plus'
import { useI18n } from 'vue-i18n'

export interface DiagnosticSharePayload {
  title: string
  lines: Array<string | null | undefined>
  url?: string
}

/**
 * 格式化移动端排障纯文本摘要（过滤空行，仅携带定位元信息与受登录态保护的直达链接）。
 */
export function formatDiagnosticSummary(payload: DiagnosticSharePayload): string {
  const body = payload.lines
    .map((line) => line?.trim() ?? '')
    .filter(Boolean)
    .join('\n')
  return [payload.title.trim(), body].filter(Boolean).join('\n')
}

/**
 * 轻量排障摘要分享：
 * - 支持 Web Share API 时优先拉起 iOS / 移动端原生系统分享面板；
 * - 用户主动取消（AbortError）静默返回；
 * - 不支持或失败时自动降级为复制到剪贴板。
 */
export function useMobileShare() {
  const { t } = useI18n({ useScope: 'global' })

  async function copyFallback(fullText: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(fullText)
      ElMessage.success(t('mobile.common.shareCopied'))
      return
    }
    ElMessage.warning(t('mobile.common.shareFailed'))
  }

  async function shareDiagnosticSummary(payload: DiagnosticSharePayload) {
    const text = formatDiagnosticSummary(payload)
    const url = payload.url ?? (typeof window !== 'undefined' ? window.location.href : '')
    const fullText = url ? `${text}\n${url}` : text

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: payload.title, text, url: url || undefined })
        return
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') return
      }
    }

    try {
      await copyFallback(fullText)
    } catch {
      ElMessage.warning(t('mobile.common.shareFailed'))
    }
  }

  return { shareDiagnosticSummary }
}
