import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/vue-query'

export interface ConsoleQueryOptions<TData> {
  /** 业务域键前缀，如 ['jobs', 'list'] 或 ['workers', 'overview']。 */
  scope: readonly unknown[]
  /** 当前租户 ID（响应式）；传入后自动并入缓存键，切换租户时避免跨租户旧缓存串用。 */
  tenantId?: MaybeRefOrGetter<string | undefined | null>
  /** 查询参数对象（响应式）；任意字段变化自动触发去重与缓存键更新。 */
  params?: MaybeRefOrGetter<unknown>
  /** 当为 true 时，仅在 tenantId 非空时发起请求。 */
  requireTenant?: boolean
  /** 额外启用开关（响应式）。 */
  enabled?: MaybeRefOrGetter<boolean>
  /** 数据保鲜时长（毫秒），默认 15 秒。 */
  staleTime?: number
  /** 实际拉取函数，接收 AbortSignal 便于切页/切租户自动取消。 */
  queryFn: (context: { signal: AbortSignal; tenantId: string | undefined }) => Promise<TData>
}

export interface ConsoleQueryResult<TData> {
  data: ComputedRef<TData | undefined>
  loading: ComputedRef<boolean>
  refreshing: ComputedRef<boolean>
  error: ComputedRef<Error | null>
  queryKey: ComputedRef<QueryKey>
  refresh: () => Promise<void>
  invalidate: () => Promise<void>
}

/** 构造带租户维度的统一 Console Query Key。 */
export function buildConsoleQueryKey(
  scope: readonly unknown[],
  tenantId?: string | null,
  params?: unknown,
): QueryKey {
  const normalizedTenant = tenantId?.trim() || '__global__'
  return params === undefined
    ? [...scope, normalizedTenant]
    : [...scope, normalizedTenant, params]
}

/**
 * ARCH-20261113-06：统一的 Console 只读数据查询 composable。
 *
 * <p>基于 {@code @tanstack/vue-query} 收敛手写 {@code loading.value = true}、并发去重、
 * 切租户取消与缓存失效；不改变后端契约与鉴权语义。
 */
export function useConsoleQuery<TData>(
  options: ConsoleQueryOptions<TData>,
): ConsoleQueryResult<TData> {
  const queryClient = useQueryClient()
  const resolvedTenant = computed(() => {
    const raw = options.tenantId === undefined ? undefined : toValue(options.tenantId)
    const trimmed = typeof raw === 'string' ? raw.trim() : ''
    return trimmed || undefined
  })

  const queryKey = computed<QueryKey>(() =>
    buildConsoleQueryKey(
      options.scope,
      resolvedTenant.value,
      options.params === undefined ? undefined : toValue(options.params),
    ),
  )

  const enabled = computed(() => {
    if (options.requireTenant && !resolvedTenant.value) return false
    if (options.enabled !== undefined && !toValue(options.enabled)) return false
    return true
  })

  const query = useQuery<TData, Error>({
    queryKey,
    enabled,
    staleTime: options.staleTime ?? 15_000,
    queryFn: ({ signal }) => options.queryFn({ signal, tenantId: resolvedTenant.value }),
  })

  return {
    data: computed(() => query.data.value),
    loading: computed(() => query.isPending.value && enabled.value),
    refreshing: computed(() => query.isFetching.value && !query.isPending.value),
    error: computed(() => query.error.value ?? null),
    queryKey,
    refresh: async () => {
      await query.refetch()
    },
    invalidate: async () => {
      await queryClient.invalidateQueries({ queryKey: [...options.scope] })
    },
  }
}
