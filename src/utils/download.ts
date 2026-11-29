/**
 * 浏览器端文件下载工具：统一 ObjectURL 创建、触发下载与回收，避免各页面重复样板和内存泄漏。
 */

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
