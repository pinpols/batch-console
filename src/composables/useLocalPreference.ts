import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { parseJsonSafe } from '@/utils/safeJson'

/** 本地表单/向导草稿默认有效期（7 天）。 */
export const DEFAULT_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000
/** 草稿信封协议版本号；结构升级后旧版草稿自动淘汰。 */
export const DEFAULT_DRAFT_SCHEMA_VERSION = 1
/** 同一前缀下最多保留的草稿条目数（超出按 savedAt 淘汰最旧项）。 */
export const MAX_DRAFTS_PER_PREFIX = 20

const USER_SCOPED_DRAFT_PREFIXES: readonly string[] = [
  STORAGE_KEYS.designerLocalDraftPrefix,
  STORAGE_KEYS.jobWizardDraftPrefix,
  STORAGE_KEYS.fileTemplateDraftPrefix,
  STORAGE_KEYS.tenantPackageDraftPrefix,
]

const USER_SCOPED_EXACT_KEYS: readonly string[] = [
  STORAGE_KEYS.initialSetupDraft,
  STORAGE_KEYS.commandRecentPages,
]

/** 安全读取 localStorage 字符串，隐私模式或禁用存储时返回 null。 */
export function readLocalStorageRaw(key: string): string | null {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** 安全写入 localStorage，配额超限或隐私模式时静默降级为内存态。 */
export function writeLocalStorageRaw(key: string, value: string): boolean {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return false
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

/** 安全移除 localStorage 指定键。 */
export function removeLocalStorageRaw(key: string): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return
  try {
    localStorage.removeItem(key)
  } catch {
    // 隐私模式或存储受限时忽略清理异常
  }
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

/**
 * 持久化布尔偏好（如自动刷新、自动轮询、面板折叠态）。
 */
export function useLocalBooleanPreference(key: string, defaultValue: boolean): Ref<boolean> {
  const raw = readLocalStorageRaw(key)
  const initial = raw === 'true' ? true : raw === 'false' ? false : defaultValue
  const state = ref(initial)
  watch(state, (next) => {
    writeLocalStorageRaw(key, String(next))
  })
  return state
}

/**
 * 持久化枚举偏好（如表格/泳道视图、树形/原文模式），仅放行合法白名单值。
 */
export function useLocalEnumPreference<T extends string>(
  key: string,
  allowedValues: readonly T[],
  defaultValue: T,
): Ref<T> {
  const raw = readLocalStorageRaw(key)
  const initial =
    raw && (allowedValues as readonly string[]).includes(raw) ? (raw as T) : defaultValue
  const state = ref(initial) as Ref<T>
  watch(state, (next) => {
    if (allowedValues.includes(next)) {
      writeLocalStorageRaw(key, next)
    }
  })
  return state
}

export interface StoredFormDraft<T> {
  version?: number
  savedAt: number
  expiresAt?: number
  data: T
}

function collectStorageKeys(predicate: (key: string) => boolean): string[] {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return []
  const keys: string[] = []
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && predicate(key)) keys.push(key)
    }
  } catch {
    return []
  }
  return keys
}

function isDraftExpiredOrIncompatible(
  record: Record<string, unknown>,
  now: number,
  expectedVersion: number,
): boolean {
  if (typeof record.savedAt !== 'number' || !Number.isFinite(record.savedAt)) return true
  if (record.version != null && record.version !== expectedVersion) return true
  const expiresAt =
    typeof record.expiresAt === 'number' && Number.isFinite(record.expiresAt)
      ? record.expiresAt
      : record.savedAt + DEFAULT_DRAFT_TTL_MS
  return now > expiresAt
}

/** 清理单个前缀下已过期或超出 LRU 上限的草稿条目。 */
export function pruneDraftPrefix(
  prefix: string,
  maxEntries = MAX_DRAFTS_PER_PREFIX,
  expectedVersion = DEFAULT_DRAFT_SCHEMA_VERSION,
): void {
  const now = Date.now()
  const keys = collectStorageKeys((k) => k.startsWith(prefix))
  const survivors: Array<{ key: string; savedAt: number }> = []
  for (const key of keys) {
    const raw = readLocalStorageJson<unknown>(key)
    if (!raw || typeof raw !== 'object') {
      removeLocalStorageRaw(key)
      continue
    }
    const record = raw as Record<string, unknown>
    if (isDraftExpiredOrIncompatible(record, now, expectedVersion)) {
      removeLocalStorageRaw(key)
      continue
    }
    survivors.push({ key, savedAt: record.savedAt as number })
  }
  if (survivors.length <= maxEntries) return
  survivors.sort((a, b) => b.savedAt - a.savedAt)
  for (const stale of survivors.slice(maxEntries)) {
    removeLocalStorageRaw(stale.key)
  }
}

/** 扫描并清理所有业务草稿前缀中的过期条目（用于配额不足兜底或初始化清扫）。 */
export function pruneAllExpiredDrafts(): void {
  for (const prefix of USER_SCOPED_DRAFT_PREFIXES) {
    pruneDraftPrefix(prefix)
  }
  const setupRaw = readLocalStorageJson<unknown>(STORAGE_KEYS.initialSetupDraft)
  if (
    setupRaw &&
    typeof setupRaw === 'object' &&
    isDraftExpiredOrIncompatible(
      setupRaw as Record<string, unknown>,
      Date.now(),
      DEFAULT_DRAFT_SCHEMA_VERSION,
    )
  ) {
    removeLocalStorageRaw(STORAGE_KEYS.initialSetupDraft)
  }
}

/**
 * 登出时清理所有与当前账号/业务相关的本地草稿与最近访问记录，
 * 保留纯展示偏好（主题、语言、密度、侧栏折叠、视图模式等），避免多账号共用浏览器串数据。
 */
export function clearUserScopedBrowserCache(): void {
  for (const exactKey of USER_SCOPED_EXACT_KEYS) {
    removeLocalStorageRaw(exactKey)
  }
  const matchedKeys = collectStorageKeys((key) =>
    USER_SCOPED_DRAFT_PREFIXES.some((prefix) => key.startsWith(prefix)),
  )
  for (const key of matchedKeys) {
    removeLocalStorageRaw(key)
  }
}

export function readFormDraft<T>(
  key: string,
  validate?: (data: unknown) => data is T,
  options?: { expectedVersion?: number },
): StoredFormDraft<T> | null {
  const expectedVersion = options?.expectedVersion ?? DEFAULT_DRAFT_SCHEMA_VERSION
  const raw = readLocalStorageJson<unknown>(key)
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Record<string, unknown>
  if (isDraftExpiredOrIncompatible(record, Date.now(), expectedVersion)) {
    removeLocalStorageRaw(key)
    return null
  }
  if (validate && !validate(record.data)) {
    removeLocalStorageRaw(key)
    return null
  }
  return {
    version: expectedVersion,
    savedAt: record.savedAt as number,
    expiresAt:
      typeof record.expiresAt === 'number'
        ? record.expiresAt
        : (record.savedAt as number) + DEFAULT_DRAFT_TTL_MS,
    data: record.data as T,
  }
}

export function writeFormDraft<T>(
  key: string,
  data: T,
  options?: { ttlMs?: number; schemaVersion?: number; maxEntriesPerPrefix?: number },
): boolean {
  const now = Date.now()
  const ttlMs = options?.ttlMs ?? DEFAULT_DRAFT_TTL_MS
  const schemaVersion = options?.schemaVersion ?? DEFAULT_DRAFT_SCHEMA_VERSION
  const payload: StoredFormDraft<T> = {
    version: schemaVersion,
    savedAt: now,
    expiresAt: now + ttlMs,
    data,
  }
  const matchedPrefix = USER_SCOPED_DRAFT_PREFIXES.find((prefix) => key.startsWith(prefix))
  if (matchedPrefix) {
    pruneDraftPrefix(
      matchedPrefix,
      options?.maxEntriesPerPrefix ?? MAX_DRAFTS_PER_PREFIX,
      schemaVersion,
    )
  }
  if (writeLocalStorageJson(key, payload)) return true
  // 配额不足时先清扫所有过期草稿再重试一次
  pruneAllExpiredDrafts()
  return writeLocalStorageJson(key, payload)
}

/**
 * 通用长表单/向导本地草稿管理：
 * - 自动防抖暂存非敏感表单状态到 localStorage；
 * - 重新进入时检测与当前基线不同的草稿，供 DraftRecoveryBanner 一键恢复或丢弃；
 * - 提交成功后调用 clearDraft() 清理。
 */
export function useFormLocalDraft<T>(options: {
  storageKey: Ref<string>
  capture: () => T
  apply: (data: T) => void
  isEmpty?: (data: T) => boolean
  validate?: (data: unknown) => data is T
  autoSaveSource?: () => unknown
  canAutoSave?: () => boolean
  debounceMs?: number
}) {
  const {
    storageKey,
    capture,
    apply,
    isEmpty,
    validate,
    autoSaveSource,
    canAutoSave,
    debounceMs = 600,
  } = options
  const pendingDraft = ref<StoredFormDraft<T> | null>(null) as Ref<StoredFormDraft<T> | null>
  const pendingSavedAt = computed(() => pendingDraft.value?.savedAt ?? null)
  let timer: ReturnType<typeof setTimeout> | null = null
  let suppressAutoSave = false

  function cancelTimer() {
    if (timer != null) {
      clearTimeout(timer)
      timer = null
    }
  }

  function saveDraft(): boolean {
    cancelTimer()
    const data = capture()
    if (isEmpty?.(data)) return false
    return writeFormDraft(storageKey.value, data)
  }

  function checkDraft() {
    const stored = readFormDraft<T>(storageKey.value, validate)
    if (!stored || isEmpty?.(stored.data)) {
      pendingDraft.value = null
      return
    }
    const currentJson = JSON.stringify(capture())
    const draftJson = JSON.stringify(stored.data)
    if (currentJson === draftJson) {
      removeLocalStorageRaw(storageKey.value)
      pendingDraft.value = null
      return
    }
    pendingDraft.value = stored
  }

  function restoreDraft(): boolean {
    const draft = pendingDraft.value
    if (!draft) return false
    suppressAutoSave = true
    try {
      apply(draft.data)
      pendingDraft.value = null
    } finally {
      suppressAutoSave = false
    }
    return true
  }

  function discardDraft() {
    cancelTimer()
    removeLocalStorageRaw(storageKey.value)
    pendingDraft.value = null
  }

  function clearDraft() {
    discardDraft()
  }

  if (autoSaveSource) {
    watch(
      autoSaveSource,
      () => {
        if (suppressAutoSave) return
        // 草稿待决期间不自动暂存：否则新输入会覆盖旧草稿，提示仍在但“恢复”已无意义
        if (pendingDraft.value) return
        if (canAutoSave && !canAutoSave()) return
        cancelTimer()
        timer = setTimeout(() => {
          saveDraft()
        }, debounceMs)
      },
      { deep: true },
    )
  }

  onBeforeUnmount(cancelTimer)

  return {
    pendingDraft,
    pendingSavedAt,
    checkDraft,
    saveDraft,
    restoreDraft,
    discardDraft,
    clearDraft,
  }
}
