import type { InternalAxiosRequestConfig } from 'axios'
import { createIdempotencyKey } from '@/utils/idempotency'

const IDEMPOTENCY_REUSE_WINDOW_MS = 2000
const IDEMPOTENCY_PENDING_MAX_MS = 60000
const IDEMPOTENCY_CACHE_MAX = 500

type AutoIdempotencyEntry = {
  key: string
  expiresAt: number
  pendingUntil: number
  activeCount: number
}

const autoIdempotencyKeys = new Map<string, AutoIdempotencyEntry>()

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    value != null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
  )
}

function normalizeFormDataValue(value: FormDataEntryValue): unknown {
  if (typeof File !== 'undefined' && value instanceof File) {
    return {
      kind: 'file',
      name: value.name,
      size: value.size,
      type: value.type,
      lastModified: value.lastModified,
    }
  }
  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    return { kind: 'blob', size: value.size, type: value.type }
  }
  return value
}

function normalizeForIdempotency(value: unknown): unknown {
  if (value == null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => normalizeForIdempotency(item))
  if (typeof URLSearchParams !== 'undefined' && value instanceof URLSearchParams) {
    return Array.from(value.entries()).sort(([a], [b]) => a.localeCompare(b))
  }
  if (typeof FormData !== 'undefined' && value instanceof FormData) {
    const formEntries = Array.from(value.entries())
    const normalizedEntries = formEntries.map(
      ([key, entry]) => [key, normalizeFormDataValue(entry)] as const,
    )
    return normalizedEntries.sort(([a], [b]) => a.localeCompare(b))
  }
  if (isRecord(value)) {
    const sortedKeys = Object.keys(value).sort()
    return sortedKeys.reduce<Record<string, unknown>>((acc, key) => {
      const normalizedProperty = normalizeForIdempotency(value[key])
      acc[key] = normalizedProperty
      return acc
    }, {})
  }
  return String(value)
}

function stableStringifyForIdempotency(value: unknown): string {
  try {
    const normalizedValue = normalizeForIdempotency(value)
    return JSON.stringify(normalizedValue)
  } catch {
    return String(value)
  }
}

function pruneAutoIdempotencyKeys(now = Date.now()): void {
  for (const [signature, entry] of autoIdempotencyKeys) {
    if (now > entry.expiresAt && now > entry.pendingUntil) {
      autoIdempotencyKeys.delete(signature)
    }
  }
  while (autoIdempotencyKeys.size > IDEMPOTENCY_CACHE_MAX) {
    const oldest = autoIdempotencyKeys.keys().next().value
    if (!oldest) break
    autoIdempotencyKeys.delete(oldest)
  }
}

/** 按会话、方法、路径、租户与归一化载荷构造写请求幂等签名。 */
export function resolveMutationSignature(
  config: InternalAxiosRequestConfig,
  method: string,
  tenantId: string,
  authSession: number,
): string {
  return [
    authSession,
    method,
    config.baseURL ?? '',
    config.url ?? '',
    tenantId,
    stableStringifyForIdempotency(config.params),
    stableStringifyForIdempotency(config.data),
  ].join('\n')
}

/** 在短时复用窗口或在途窗口内返回同一自动幂等键，否则签发新键。 */
export function getAutoIdempotencyKey(signature: string): string {
  const now = Date.now()
  pruneAutoIdempotencyKeys(now)
  const existing = autoIdempotencyKeys.get(signature)
  if (existing && (now <= existing.pendingUntil || now <= existing.expiresAt)) {
    existing.activeCount += 1
    return existing.key
  }
  const key = createIdempotencyKey()
  autoIdempotencyKeys.set(signature, {
    key,
    expiresAt: now + IDEMPOTENCY_REUSE_WINDOW_MS,
    pendingUntil: now + IDEMPOTENCY_PENDING_MAX_MS,
    activeCount: 1,
  })
  return key
}

/** 请求结束后释放活跃计数，转入短时防连点复用窗口。 */
export function markAutoIdempotencyCompleted(signature?: string): void {
  if (!signature) return
  const entry = autoIdempotencyKeys.get(signature)
  if (!entry) return
  entry.activeCount = Math.max(0, entry.activeCount - 1)
  if (entry.activeCount === 0) {
    entry.expiresAt = Date.now() + IDEMPOTENCY_REUSE_WINDOW_MS
    entry.pendingUntil = 0
  }
}
