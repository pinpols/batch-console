import { ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

export interface UseRouteTabOptions<T extends string> {
  /** 允许的页签列表，支持响应权限变化动态增减 */
  tabs: MaybeRefOrGetter<readonly T[]>
  /** 当 URL 未指定或指定无效页签时的回退值，缺省取 tabs[0] */
  defaultTab?: MaybeRefOrGetter<T>
  /** URL 查询参数键名，默认 tab */
  queryKey?: string
  /** 默认页签是否省略写入 URL（仅在 query 本身无值时生效） */
  omitDefault?: boolean
}

/**
 * 统一管理多页签页面的 URL ?tab= 双向同步与权限回退。
 * 替代各中心页重复手写的 resolveTab + 双 watch 样板代码。
 */
export function useRouteTab<T extends string>(options: UseRouteTabOptions<T>): Ref<T> {
  const route = useRoute()
  const router = useRouter()
  const queryKey = options.queryKey ?? 'tab'

  function resolveTab(value: unknown): T {
    const allowed = toValue(options.tabs)
    const requested = typeof value === 'string' ? (value as T) : undefined
    if (requested && allowed.includes(requested)) return requested
    const fallback = options.defaultTab ? toValue(options.defaultTab) : allowed[0]
    return (fallback && allowed.includes(fallback) ? fallback : allowed[0]) as T
  }

  const activeTab = ref(resolveTab(route.query[queryKey])) as Ref<T>
  // KeepAlive 缓存多页签页时记住宿主路径，离开该页后不再响应其他路由的 query 变化或改写其 URL
  const ownerPath = typeof route.path === 'string' ? route.path : ''
  const isOnOwnerRoute = () => !ownerPath || route.path === ownerPath

  watch(
    () => [route.path, route.query[queryKey]] as const,
    ([, rawTab]) => {
      if (!isOnOwnerRoute()) return
      const next = resolveTab(rawTab)
      if (next !== undefined && next !== activeTab.value) {
        activeTab.value = next
      }
    },
  )

  watch(
    () => toValue(options.tabs).join(','),
    () => {
      if (!isOnOwnerRoute()) return
      const allowed = toValue(options.tabs)
      if (allowed.length > 0 && !allowed.includes(activeTab.value)) {
        activeTab.value = resolveTab(route.query[queryKey])
      }
    },
  )

  watch(activeTab, (tab) => {
    if (!isOnOwnerRoute() || typeof router?.replace !== 'function') return
    const current = route.query[queryKey]
    const fallback = options.defaultTab ? toValue(options.defaultTab) : toValue(options.tabs)[0]
    if (options.omitDefault && tab === fallback && !current) return
    if (current === tab) return
    void router.replace({
      query: {
        ...route.query,
        [queryKey]: options.omitDefault && tab === fallback ? undefined : tab,
      },
    })
  })

  return activeTab
}
