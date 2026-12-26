import { STORAGE_KEYS } from '@/constants/storageKeys'

export type LoginMethodHint = 'password' | 'passkey' | 'oidc' | ''

export function readLastLoginMethod(): LoginMethodHint {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.lastLoginMethod)
    return saved === 'password' || saved === 'passkey' || saved === 'oidc' ? saved : ''
  } catch {
    return ''
  }
}

export function writeLastLoginMethod(method: Exclude<LoginMethodHint, ''>): void {
  try {
    localStorage.setItem(STORAGE_KEYS.lastLoginMethod, method)
  } catch {
    // 隐私/无痕模式写存储失败时静默忽略
  }
}

export function isAlreadyToastedAxiosError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const candidate = error as { isAxiosError?: unknown; silenced?: unknown }
  return candidate.isAxiosError === true && candidate.silenced !== true
}

export function isCaptchaRequiredError(error: unknown): boolean {
  const err = error as { captchaRequired?: boolean }
  return err?.captchaRequired === true
}

export function resolveSafeRedirect(raw: unknown): string {
  if (typeof raw !== 'string') return '/'
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/'
  if (trimmed === '/login' || trimmed.startsWith('/login?') || trimmed.startsWith('/login/')) {
    return '/'
  }
  return trimmed
}
