import { ref, watch, type Ref } from 'vue'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import {
  listLocalStorageKeys,
  readLocalStorageRaw,
  removeLocalStorageRaw,
  writeLocalStorageRaw,
} from '@/utils/safeStorage'
import { parseJsonSafe } from '@/utils/safeJson'

/** 一组已保存的筛选条件(对应某个列表页的一套 query 快照)。 */
export interface SavedFilterSet<T> {
  id: string
  name: string
  filters: T
  createdAt: number
}

export interface UseSavedFiltersOptions<T> {
  /** 列表页唯一标识(通常用 route.path 或显式短名),决定 localStorage 分桶。 */
  pageKey: string
  /** 取当前筛选条件快照(会被深拷贝存储)。 */
  getCurrent: () => T
  /** 应用一组筛选条件到当前页(由调用方写回各 ref/reactive)。 */
  apply: (filters: T) => void
  /** 可选:当前用户标识,用于按用户隔离;不传则用 'anon'。 */
  userId?: () => string | undefined
  /** 可选:当前租户标识,用于按租户隔离;不传则归入 default 桶。 */
  tenantId?: () => string | undefined
}

export interface UseSavedFiltersHandle<T> {
  /** 当前页已保存的筛选集(响应式,按 createdAt 倒序)。 */
  sets: Ref<SavedFilterSet<T>[]>
  /** 以当前筛选条件保存为一组,返回新建的集合;name 为空或重名(覆盖)处理。 */
  save: (name: string) => SavedFilterSet<T> | null
  /** 应用指定集合的筛选条件;找不到则忽略。 */
  applySet: (id: string) => void
  /** 删除指定集合。 */
  remove: (id: string) => void
  /** 重命名指定集合。 */
  rename: (id: string, name: string) => void
  /** 导出当前页全部集合为 JSON 字符串(便于跨环境/分享)。 */
  exportSets: () => string
  /** 从 JSON 字符串导入集合(追加,跳过解析失败),返回成功导入条数。 */
  importSets: (json: string) => number
}

const LEGACY_PREFIX = STORAGE_KEYS.savedFiltersLegacyPrefix
const SCOPED_PREFIX = STORAGE_KEYS.savedFiltersScopedPrefix
const LEGACY_OWNER_PREFIX = STORAGE_KEYS.savedFiltersLegacyOwnerPrefix
const RESET_PREFIX = STORAGE_KEYS.savedFiltersResetPrefix

interface SavedFilterScope {
  tenant: string
  user: string
  page: string
}

function encodePart(value: string): string {
  return encodeURIComponent(value)
}

function legacyStorageKey(user: string, page: string): string {
  // 旧版本原始拼接格式不做编码，保证升级后能读回既有数据。
  return `${LEGACY_PREFIX}:${user}:${page}`
}

function scopedStorageKey(scope: SavedFilterScope): string {
  return `${SCOPED_PREFIX}:${encodePart(scope.tenant)}:${encodePart(scope.user)}:${encodePart(scope.page)}`
}

function legacyOwnerKey(user: string, page: string): string {
  return `${LEGACY_OWNER_PREFIX}:${encodePart(user)}:${encodePart(page)}`
}

function resetMarkerKey(tenant: string, user: string): string {
  return `${RESET_PREFIX}:${encodePart(tenant)}:${encodePart(user)}`
}

function genId(): string {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  } catch {
    /* crypto 不可用 — 退回时间戳 */
  }
  const timestamp = Date.now()
  const randomSuffix = Math.floor(Math.random() * 1e6)
  return `sf_${timestamp}_${randomSuffix}`
}

/** 深拷贝快照,避免存进去的对象与页面 reactive 共享引用导致后续被改写。 */
function snapshot<T>(value: T): T {
  const serializedValue = JSON.stringify(value)
  if (serializedValue === undefined) return value
  return parseJsonSafe(serializedValue) as T
}

function isSavedFilterSet<T>(value: unknown): value is SavedFilterSet<T> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === 'string' &&
    typeof record.name === 'string' &&
    typeof record.createdAt === 'number' &&
    'filters' in record &&
    typeof record.filters === 'object' &&
    record.filters !== null
  )
}

function parseSavedFilterSets<T>(raw: string | null): SavedFilterSet<T>[] {
  if (!raw) return []
  try {
    const parsed = parseJsonSafe(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is SavedFilterSet<T> => isSavedFilterSet<T>(item))
  } catch {
    // 损坏的 JSON / localStorage 不可用 — 视为空集
    return []
  }
}

/**
 * 读取当前租户 + 用户 + 页面的筛选集：
 * - 新键存在（包括显式空数组）时直接采用，避免重置后旧值回流；
 * - 已重置作用域不再迁移旧格式；
 * - 旧格式按用户 + 页面首次迁移到新键并登记归属租户，重复执行幂等且保留旧键供回退。
 */
function readScopedSavedFilters<T>(scope: SavedFilterScope): SavedFilterSet<T>[] {
  const scopedKey = scopedStorageKey(scope)
  const scopedRaw = readLocalStorageRaw(scopedKey)
  if (scopedRaw !== null) return parseSavedFilterSets<T>(scopedRaw)
  if (readLocalStorageRaw(resetMarkerKey(scope.tenant, scope.user)) === '1') return []

  const legacyRaw = readLocalStorageRaw(legacyStorageKey(scope.user, scope.page))
  if (legacyRaw === null) return []

  const ownerKey = legacyOwnerKey(scope.user, scope.page)
  const owner = readLocalStorageRaw(ownerKey)
  if (owner && owner !== scope.tenant) return []

  const migrated = parseSavedFilterSets<T>(legacyRaw)
  writeLocalStorageRaw(scopedKey, JSON.stringify(migrated))
  if (!owner) writeLocalStorageRaw(ownerKey, scope.tenant)
  return migrated
}

/**
 * 清除指定租户与用户的已保存筛选，并登记重置标记防止旧格式重新迁入。
 * 不删除旧格式键、草稿、其他租户或其他用户的数据。
 */
export function resetSavedFiltersForScope(tenantId: string, userId: string): boolean {
  const tenant = tenantId.trim()
  const user = userId.trim()
  if (!tenant || !user) return false
  writeLocalStorageRaw(resetMarkerKey(tenant, user), '1')
  const prefix = `${SCOPED_PREFIX}:${encodePart(tenant)}:${encodePart(user)}:`
  for (const key of listLocalStorageKeys()) {
    if (key.startsWith(prefix)) removeLocalStorageRaw(key)
  }
  return true
}

/**
 * 列表页「保存的筛选器」。客户端实现(localStorage,按 租户 + 用户 + 页面 分桶),
 * 无需后端用户偏好接口。适配 ListPageQueryBar 的 #prepend 槽 + SavedFiltersMenu。
 *
 * 关键设计:
 * - 新存储 key = `bc:saved-filters:v1:{tenant}:{userId|anon}:{pageKey}`,切租户/用户/页天然隔离。
 * - 旧 key `bc:saved-filters:{userId|anon}:{pageKey}` 首次读取迁移并保留原值，跨租户只归属一次。
 * - 存取均深拷贝,杜绝与页面 reactive 共享引用。
 * - localStorage 不可用(隐身/配额)时静默降级:内存态仍可用,只是不持久化。
 */
export function useSavedFilters<T extends Record<string, unknown>>(
  options: UseSavedFiltersOptions<T>,
): UseSavedFiltersHandle<T> {
  const { pageKey, getCurrent, apply, userId, tenantId } = options

  function currentScope(): SavedFilterScope {
    return {
      tenant: tenantId?.()?.trim() || 'default',
      user: userId?.()?.trim() || 'anon',
      page: pageKey,
    }
  }

  function read(): SavedFilterSet<T>[] {
    return readScopedSavedFilters<T>(currentScope()).sort((a, b) => b.createdAt - a.createdAt)
  }

  function write(list: SavedFilterSet<T>[]) {
    sets.value = [...list].sort((a, b) => b.createdAt - a.createdAt)
    writeLocalStorageRaw(scopedStorageKey(currentScope()), JSON.stringify(sets.value))
  }

  const initialSets = read()
  const sets = ref(initialSets) as Ref<SavedFilterSet<T>[]>

  // 切租户或切换账号后重新加载当前作用域的筛选集，避免 KeepAlive 页面沿用旧桶。
  watch(
    () => [tenantId?.(), userId?.(), pageKey] as const,
    () => {
      sets.value = read()
    },
  )

  function save(name: string): SavedFilterSet<T> | null {
    const trimmed = name.trim()
    if (!trimmed) return null
    const currentFilters = getCurrent()
    const filters = snapshot(currentFilters)
    const existing = sets.value.find((s) => s.name === trimmed)
    if (existing) {
      // 同名覆盖:更新 filters + 刷新时间戳(置顶)
      const updated: SavedFilterSet<T> = { ...existing, filters, createdAt: Date.now() }
      write(sets.value.map((s) => (s.id === existing.id ? updated : s)))
      return updated
    }
    const created: SavedFilterSet<T> = {
      id: genId(),
      name: trimmed,
      filters,
      createdAt: Date.now(),
    }
    write([...sets.value, created])
    return created
  }

  function applySet(id: string) {
    const target = sets.value.find((s) => s.id === id)
    if (!target) return
    const copiedFilters = snapshot(target.filters)
    apply(copiedFilters)
  }

  function remove(id: string) {
    write(sets.value.filter((s) => s.id !== id))
  }

  function rename(id: string, name: string) {
    const trimmed = name.trim()
    if (!trimmed) return
    write(sets.value.map((s) => (s.id === id ? { ...s, name: trimmed } : s)))
  }

  function exportSets(): string {
    return JSON.stringify(sets.value, null, 2)
  }

  function importSets(json: string): number {
    let incoming: unknown
    try {
      incoming = parseJsonSafe(json)
    } catch {
      return 0
    }
    if (!Array.isArray(incoming)) return 0
    const valid = incoming.filter(
      (s): s is SavedFilterSet<T> =>
        s && typeof s.name === 'string' && 'filters' in s && typeof s.filters === 'object',
    )
    if (!valid.length) return 0
    // 重新分配 id + 时间戳,避免与现有冲突
    const now = Date.now()
    const normalized = valid.map((s, i) => {
      const id = genId()
      const rawName = String(s.name)
      const trimmedName = rawName.trim()
      const name = trimmedName || `import-${i + 1}`
      const filters = s.filters
      const createdAt = now + i
      return { id, name, filters, createdAt }
    })
    write([...sets.value, ...normalized])
    return normalized.length
  }

  return { sets, save, applySet, remove, rename, exportSets, importSets }
}
