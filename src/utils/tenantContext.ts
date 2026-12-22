import { getActivePinia, type Pinia } from 'pinia'
import { STORAGE_KEYS } from '@/constants/storageKeys'

export type TenantContextSnapshot = { tenantId: string; revision: number | null }
export type TenantContextReader = (pinia: Pinia) => TenantContextSnapshot

let registeredReader: TenantContextReader | null = null

/** 由 stores/tenant 模块加载时注册，避免 utils 反向依赖 Pinia Store。 */
export function registerTenantContextReader(reader: TenantContextReader): void {
  registeredReader = reader
}

/** 当前标签的租户；尚未初始化 Pinia 时才读取持久化的默认值。 */
export function readActiveTenantId(): string {
  return readTenantContext().tenantId
}

/** 读取当前租户；读取异常返回 null，供配置恢复流程区分“读取失败”和“空租户”。 */
export function readActiveTenantIdOrNull(): string | null {
  try {
    return readActiveTenantId()
  } catch {
    return null
  }
}

/** revision 用于阻止异步重试跨越同一标签的租户切换，包括切回原租户。 */
export function readTenantContext(): TenantContextSnapshot {
  const pinia = getActivePinia()
  if (pinia) {
    if (registeredReader) {
      return registeredReader(pinia)
    }
    const rawState = (pinia.state.value as Record<string, unknown>).tenant as
      { tenantId?: unknown; revision?: unknown } | undefined
    if (rawState) {
      return {
        tenantId: typeof rawState.tenantId === 'string' ? rawState.tenantId : '',
        revision: typeof rawState.revision === 'number' ? rawState.revision : null,
      }
    }
  }
  return { tenantId: localStorage.getItem(STORAGE_KEYS.tenantId) ?? '', revision: null }
}
