const VERSION_CONFLICT_CODES = new Set(['CONFLICT', 'STATE_CONFLICT', 'VERSION_CONFLICT'])

/** 识别后端乐观锁版本冲突（HTTP 409 或 CONFLICT/STATE_CONFLICT 业务码），便于编辑态保留草稿并提示重读。 */
export function isVersionConflictError(error: unknown): boolean {
  const err = error as {
    status?: number
    code?: string
    response?: { status?: number; data?: { code?: string } }
  } | null
  if (!err) return false
  if (err.response?.status === 409 || err.status === 409) return true
  const rawCode = err.code ?? err.response?.data?.code ?? ''
  return VERSION_CONFLICT_CODES.has(String(rawCode).trim().toUpperCase())
}
