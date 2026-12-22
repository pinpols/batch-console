import { ref, shallowRef, watch, type Ref } from 'vue'
import { usePagination } from '@/composables/usePagination'
import { useLatestListLoad, type LatestListLoadConfig } from '@/composables/useLatestListLoad'
import { useTenantStore } from '@/stores/tenant'

export interface CursorLoadContext<Q extends object> {
  tenantId: string
  query: Readonly<Q>
  pageNo: number
  pageSize: number
  cursor: string | null
}

export interface UseCursorListOptions<Q extends object> {
  /** 初始生效查询快照 */
  initialQuery: Q
  initialPageSize?: number
  /** 默认 true；平台级列表传 false */
  tenantScoped?: boolean
}

export interface CursorListLoadConfig extends LatestListLoadConfig {
  /** 当前请求失败时清空行、总数与下一页元数据，默认 false */
  clearOnError?: boolean
}

export interface CursorListResult<T> {
  rows: T[]
  total: number | null
  nextCursor: string | null
  hasMore: boolean
}

/**
 * 游标列表公共状态与加载逻辑。
 *
 * 基于 usePagination 的游标模式维护当前游标/下一页游标/历史栈，并由
 * useLatestListLoad 统一处理租户作用域、请求版本、错误与加载态。
 * 收到响应只更新下一页元数据，不自动翻页。
 */
export function useCursorList<T, Q extends object>(options: UseCursorListOptions<Q>) {
  const tenantScoped = options.tenantScoped ?? true
  const latest = useLatestListLoad({ tenantScoped })
  const { loading, error } = latest
  const tenant = tenantScoped ? useTenantStore() : null
  const pager = usePagination({ mode: 'cursor', pageSize: options.initialPageSize })
  const query = shallowRef<Q>({ ...options.initialQuery }) as Ref<Q>
  const pageNo = ref(1)
  const rows = ref<T[]>([]) as Ref<T[]>

  function setQuery(next: Q): void {
    query.value = { ...next }
  }

  function patchQuery(patch: Partial<Q>): void {
    query.value = { ...query.value, ...patch }
  }

  /** 提交一次响应：行、总数与下一页元数据整体更新，不推进当前游标 */
  function applyResult(result: CursorListResult<T>): void {
    rows.value = result.rows
    pager.applyResponse({
      items: result.rows,
      total: result.total,
      pageNo: null,
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    })
  }

  function reset(): void {
    pager.reset()
    pageNo.value = 1
  }

  function clearResponse(): void {
    rows.value = []
    pager.applyResponse({
      items: [],
      total: 0,
      pageNo: null,
      nextCursor: null,
      hasMore: false,
    })
  }

  /** 租户切换时立即失效在途请求并清空行、游标历史与加载/错误状态 */
  function clear(): void {
    latest.invalidate()
    rows.value = []
    pager.reset()
    pageNo.value = 1
    clearResponse()
    error.value = null
  }

  function nextPage(): boolean {
    if (!pager.hasMore.value || pager.nextCursor.value === null) return false
    pager.nextPage()
    pageNo.value += 1
    return true
  }

  function prevPage(): boolean {
    if (!pager.hasPrev.value) return false
    pager.prevPage()
    pageNo.value = Math.max(1, pageNo.value - 1)
    return true
  }

  if (tenant) {
    watch(
      () => tenant.tenantId,
      () => {
        clear()
      },
      { flush: 'sync' },
    )
  }

  async function load<R>(
    fetcher: (context: CursorLoadContext<Q>) => Promise<R>,
    onResult: (result: R) => void,
    config?: CursorListLoadConfig,
  ): Promise<boolean> {
    const context: CursorLoadContext<Q> = {
      tenantId: '',
      query: { ...query.value },
      pageNo: pageNo.value,
      pageSize: pager.pageSize.value,
      cursor: pager.cursor.value,
    }
    return latest.load(({ tenantId }) => fetcher({ ...context, tenantId }), onResult, {
      rethrow: config?.rethrow ?? true,
      onError: (err) => {
        if (config?.clearOnError) clearResponse()
        config?.onError?.(err)
      },
    })
  }

  return {
    loading,
    error,
    query,
    pageNo,
    pageSize: pager.pageSize,
    cursor: pager.cursor,
    nextCursor: pager.nextCursor,
    rows,
    total: pager.total,
    hasMore: pager.hasMore,
    hasPrev: pager.hasPrev,
    setQuery,
    patchQuery,
    applyResult,
    clearResponse,
    clear,
    invalidate: latest.invalidate,
    reset,
    nextPage,
    prevPage,
    load,
  }
}
