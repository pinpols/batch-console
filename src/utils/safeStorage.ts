import { parseJsonSafe } from '@/utils/safeJson'

/** 安全读取 localStorage 字符串，隐私模式或禁用存储时返回 null。 */
export function readLocalStorageRaw(key: string): string | null {
  if (typeof localStorage === 'undefined') return null
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** 安全写入 localStorage，配额超限或隐私模式时静默降级为内存态。 */
export function writeLocalStorageRaw(key: string, value: string): boolean {
  if (typeof localStorage === 'undefined') return false
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

/** 安全移除 localStorage 指定键。 */
export function removeLocalStorageRaw(key: string): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.removeItem(key)
  } catch {
    // 隐私模式或存储受限时忽略清理异常
  }
}

/** 列出当前 localStorage 的全部键；存储不可用时返回空数组。 */
export function listLocalStorageKeys(): string[] {
  if (typeof localStorage === 'undefined') return []
  const keys: string[] = []
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (key) keys.push(key)
    }
  } catch {
    return []
  }
  return keys
}

/** 删除指定前缀的所有 localStorage 键，返回被删除的键列表。 */
export function removeLocalStorageKeysByPrefix(prefix: string): string[] {
  if (!prefix) return []
  const removed: string[] = []
  for (const key of listLocalStorageKeys()) {
    if (!key.startsWith(prefix)) continue
    removeLocalStorageRaw(key)
    removed.push(key)
  }
  return removed
}

/** 安全读取 JSON 持久化对象（使用 parseJsonSafe 保留大整数精度）。 */
export function readLocalStorageJson<T>(
  key: string,
  guard?: (value: unknown) => value is T,
): T | null {
  const raw = readLocalStorageRaw(key)
  if (!raw) return null
  try {
    const parsed: unknown = parseJsonSafe(raw)
    if (guard) return guard(parsed) ? parsed : null
    return parsed as T
  } catch {
    return null
  }
}

/** 安全写入 JSON 持久化对象。 */
export function writeLocalStorageJson(key: string, value: unknown): boolean {
  try {
    return writeLocalStorageRaw(key, JSON.stringify(value))
  } catch {
    return false
  }
}
