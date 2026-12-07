export const API_KEY_EXPIRING_SOON_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

export type ApiKeyExpiryInfo =
  | { state: 'none' }
  | { state: 'expired'; daysOverdue: number }
  | { state: 'expiringToday' }
  | { state: 'expiringSoon'; daysLeft: number }
  | { state: 'valid'; daysLeft: number }

/** 计算 API Key 的过期状态与剩余天数；已吊销或未设置过期时间的密钥返回 none。 */
export function classifyApiKeyExpiry(
  expiresAt: unknown,
  revoked: boolean,
  nowMs: number = Date.now(),
): ApiKeyExpiryInfo {
  if (revoked || expiresAt == null) return { state: 'none' }
  const text = String(expiresAt).trim()
  if (!text) return { state: 'none' }
  const targetMs = Date.parse(text)
  if (!Number.isFinite(targetMs)) return { state: 'none' }
  const diffMs = targetMs - nowMs
  if (diffMs <= 0) {
    return { state: 'expired', daysOverdue: Math.max(1, Math.floor(-diffMs / DAY_MS)) }
  }
  if (diffMs < DAY_MS) {
    return { state: 'expiringToday' }
  }
  const daysLeft = Math.ceil(diffMs / DAY_MS)
  if (daysLeft <= API_KEY_EXPIRING_SOON_DAYS) {
    return { state: 'expiringSoon', daysLeft }
  }
  return { state: 'valid', daysLeft }
}

export function summarizeApiKeyExpiry(
  rows: Record<string, unknown>[],
  isRevokedFn: (row: Record<string, unknown>) => boolean,
  nowMs: number = Date.now(),
): { expiredCount: number; expiringSoonCount: number } {
  let expiredCount = 0
  let expiringSoonCount = 0
  for (const row of rows) {
    const info = classifyApiKeyExpiry(row.expiresAt, isRevokedFn(row), nowMs)
    if (info.state === 'expired') expiredCount++
    else if (info.state === 'expiringToday' || info.state === 'expiringSoon') expiringSoonCount++
  }
  return { expiredCount, expiringSoonCount }
}
