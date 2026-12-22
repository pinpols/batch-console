import {
  DISPLAY_PREFERENCE_STORAGE_KEYS,
  DISPLAY_PREFERENCE_STORAGE_PREFIXES,
} from '@/constants/personalization'
import {
  removeLocalStorageKeysByPrefix,
  removeLocalStorageRaw,
} from '@/utils/safeStorage'

/** 设置层级：系统默认、租户策略、用户偏好、页面覆盖。 */
export type PersonalizationLayer = 'system' | 'tenant' | 'user' | 'page'

export interface PersonalizationLayerValue<T> {
  value?: T
  /** 租户策略锁定后忽略用户与页面覆盖；非法锁定值按未锁定回退。 */
  locked?: boolean
}

export interface ResolvePersonalizationInput<T> {
  defaultValue: T
  isValid?: (value: unknown) => value is T
  tenant?: PersonalizationLayerValue<T> | null
  user?: PersonalizationLayerValue<T> | null
  page?: PersonalizationLayerValue<T> | null
}

function isUsableValue<T>(
  value: T | undefined,
  isValid?: (value: unknown) => value is T,
): value is T {
  if (value === undefined) return false
  return isValid ? isValid(value) : true
}

/**
 * 解析有效偏好值。
 *
 * 继承顺序：租户锁定 > 页面覆盖 > 用户偏好 > 租户默认值 > 系统默认。
 * 非法值不参与解析，避免损坏或旧版本数据破坏默认体验。
 */
export function resolvePersonalizationPreference<T>(
  input: ResolvePersonalizationInput<T>,
): T {
  const { defaultValue, isValid, tenant, user, page } = input
  if (tenant?.locked && isUsableValue(tenant.value, isValid)) return tenant.value
  if (page && isUsableValue(page.value, isValid)) return page.value
  if (user && isUsableValue(user.value, isValid)) return user.value
  if (tenant && isUsableValue(tenant.value, isValid)) return tenant.value
  return defaultValue
}

/**
 * 重置浏览器展示偏好到系统默认，返回被清除的键。
 *
 * 只清理展示与页面布局键，不触碰业务草稿、已保存筛选、最近访问、租户与认证信息。
 */
export function resetDisplayPreferences(): string[] {
  const removed: string[] = []
  for (const key of DISPLAY_PREFERENCE_STORAGE_KEYS) {
    removeLocalStorageRaw(key)
    removed.push(key)
  }
  for (const prefix of DISPLAY_PREFERENCE_STORAGE_PREFIXES) {
    removed.push(...removeLocalStorageKeysByPrefix(prefix))
  }
  return removed
}
