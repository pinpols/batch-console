/**
 * HTTP 文件下载响应头工具：统一解析 Content-Disposition 文件名。
 *
 * 优先级：
 * 1) RFC 5987 扩展参数 `filename*=UTF-8''...`（支持中文及非 ASCII 字符）；
 * 2) 常规 `filename="..."` 或未加引号的 `filename=...`；
 * 3) 回退到调用方提供的 fallback。
 */

function sanitizeFilename(raw: string): string {
  // 去除路径分隔符与控制字符，避免异常响应头污染本地下载文件名
  const cleaned = raw
    .replace(/[\r\n\t\0]/g, '')
    .replace(/^.*[/\\]/, '')
    .trim()
  return cleaned
}

/** 从 Content-Disposition 响应头解析下载文件名，优先 RFC 5987 UTF-8 `filename*`。 */
export function parseContentDispositionFilename(
  header: string | null | undefined,
  fallback: string,
): string {
  if (!header) return fallback

  // 1) 优先匹配 RFC 5987: filename*=utf-8''... 或 filename*="utf-8''..."
  const extMatch = header.match(/filename\*\s*=\s*(?:"([^"]+)"|([^;\r\n]+))/i)
  if (extMatch) {
    const rawExt = (extMatch[1] ?? extMatch[2] ?? '').trim()
    const encoded = rawExt.replace(/^[^']*'[^']*'/, '')
    if (encoded) {
      try {
        const decoded = sanitizeFilename(decodeURIComponent(encoded))
        if (decoded) return decoded
      } catch {
        // 非法百分号转义时退回原始片段或普通 filename 参数
        const rawFallback = sanitizeFilename(encoded)
        if (rawFallback) return rawFallback
      }
    }
  }

  // 2) 回退到标准 filename="..." 或 filename=...
  const plainMatch = header.match(/(?:^|;)\s*filename\s*=\s*(?:"([^"]+)"|([^;\r\n]+))/i)
  if (plainMatch) {
    const rawPlain = (plainMatch[1] ?? plainMatch[2] ?? '').trim()
    if (rawPlain) {
      try {
        const decoded = sanitizeFilename(decodeURIComponent(rawPlain))
        if (decoded) return decoded
      } catch {
        const cleaned = sanitizeFilename(rawPlain)
        if (cleaned) return cleaned
      }
    }
  }

  return fallback
}

/** 浏览器端文件下载工具：统一 ObjectURL 创建、触发下载与回收，避免各页面重复样板和内存泄漏。 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function downloadText(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  downloadBlob(new Blob([content], { type: mimeType }), filename)
}

export function downloadJson(payload: unknown, filename: string): void {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2)
  downloadText(serialized, filename, 'application/json;charset=utf-8')
}
