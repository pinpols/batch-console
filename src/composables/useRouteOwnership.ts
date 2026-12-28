import {
  computed,
  getCurrentInstance,
  onActivated,
  onDeactivated,
  ref,
  type ComputedRef,
  type Ref,
} from 'vue'
import type { RouteLocationNormalizedLoaded } from 'vue-router'

/**
 * 共享的 KeepAlive 路由归属守卫：
 * 同时校验页面激活态（onActivated / onDeactivated）与当前 `route.path` 归属。
 * 离开页面时全局 `route` 会先于 `onDeactivated` 变更，因此双重校验可彻底阻断
 * 缓存页在离页或失活期间读取他页 `route.query.tab`、触发多余加载或回写覆盖目标页 URL；
 * 返回缓存页时可通过监听 `isOwnedActive` 在 `onActivated` 后主动重新同步目标查询参数。
 */
export function useRouteOwnership(
  route: Pick<RouteLocationNormalizedLoaded, 'path'>,
  ownedPaths: string | readonly string[] | ((path: string) => boolean),
): {
  isOwnedRouteActive: () => boolean
  active: Ref<boolean>
  isOwnedActive: ComputedRef<boolean>
} {
  const active = ref(true)
  if (getCurrentInstance()) {
    onActivated(() => {
      active.value = true
    })
    onDeactivated(() => {
      active.value = false
    })
  }

  function matchesPath(path: string): boolean {
    if (!path) return true
    if (typeof ownedPaths === 'function') return ownedPaths(path)
    if (Array.isArray(ownedPaths)) return ownedPaths.includes(path)
    return path === ownedPaths
  }

  const isOwnedActive = computed(() => active.value && matchesPath(route.path))

  function isOwnedRouteActive(): boolean {
    return isOwnedActive.value
  }

  return { isOwnedRouteActive, active, isOwnedActive }
}
