import { onScopeDispose, watch } from 'vue'
import { useTenantStore } from '@/stores/tenant'

export interface TenantRequestScope {
  tenantId: string
  revision: number
  generation: number
  /** 传入 key 时按 key 独立作废，避免不同对象操作互相取消；不传按整组最新请求生效。 */
  key?: string
}

/** 将异步请求绑定到当前租户和组件生命周期；后续请求或租户切换会使旧结果失效。 */
export function useTenantRequestScope() {
  const tenant = useTenantStore()
  let revision = 0
  let generation = 0
  const keyRevisions = new Map<string, number>()
  function invalidate() {
    revision += 1
    generation += 1
  }
  watch(() => tenant.tenantId, invalidate, { flush: 'sync' })
  onScopeDispose(invalidate)

  function begin(key?: string): TenantRequestScope {
    if (key !== undefined) {
      const next = (keyRevisions.get(key) ?? 0) + 1
      keyRevisions.set(key, next)
      return { tenantId: tenant.tenantId, revision: next, generation, key }
    }
    revision += 1
    return { tenantId: tenant.tenantId, revision, generation }
  }

  function isCurrent(scope: TenantRequestScope) {
    if (!scope.tenantId || scope.tenantId !== tenant.tenantId) return false
    if (scope.generation !== generation) return false
    if (scope.key !== undefined) {
      return keyRevisions.get(scope.key) === scope.revision
    }
    return scope.revision === revision
  }

  return { begin, isCurrent }
}
