import { ref, shallowRef, type Ref } from 'vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { useLatestListLoad, type LatestListLoadConfig } from '@/composables/useLatestListLoad'

export interface PagedLoadContext<Q extends object> {
  tenantId: string
  query: Readonly<Q>
  pageNo: number
  pageSize: number
}

export interface UsePagedListOptions<Q extends object> {
  /** 初始生效查询快照 */
  initialQuery: Q
  initialPageSize?: number
  /** 默认 true；平台级列表传 false */
  tenantScoped?: boolean
}

export interface PagedListLoadConfig extends LatestListLoadConfig {
  /** 当前请求失败时清空行与总数，默认 false */
  clearOnError?: boolean
}

/**
 * 服务端页码列表公共状态与加载逻辑。
 *
 * - 编辑值留在页面，生效查询以快照形式保存在本组合函数；请求前冻结查询与分页位置
 * - 翻页、条数变化、提交/重置通过方法或直接赋值更新唯一状态来源
 * - 请求有效性、结果提交、错误与加载态由 useLatestListLoad 统一处理
 * - 只负责数据与状态，ProTable 分页控件和条数偏好仍由页面/ProTable 管理
 */
export function usePagedList<T, Q extends object>(options: UsePagedListOptions<Q>) {
  const latest = useLatestListLoad({ tenantScoped: options.tenantScoped })
  const { loading, error, invalidate } = latest
  const query = shallowRef<Q>({ ...options.initialQuery }) as Ref<Q>
  const pageNo = ref(1)
  const pageSize = ref(options.initialPageSize ?? DEFAULT_PAGE_SIZE)
  const total = ref(0)
  const rows = ref<T[]>([]) as Ref<T[]>

  function setQuery(next: Q): void {
    query.value = { ...next }
  }

  function patchQuery(patch: Partial<Q>): void {
    query.value = { ...query.value, ...patch }
  }

  function resetPage(): void {
    pageNo.value = 1
  }

  function goToPage(next: number): void {
    pageNo.value = Math.max(1, next)
  }

  function changePageSize(next: number): void {
    pageSize.value = next
    pageNo.value = 1
  }

  async function load<R>(
    fetcher: (context: PagedLoadContext<Q>) => Promise<R>,
    onResult: (result: R) => void,
    config?: PagedListLoadConfig,
  ): Promise<boolean> {
    const context: PagedLoadContext<Q> = {
      tenantId: '',
      query: { ...query.value },
      pageNo: pageNo.value,
      pageSize: pageSize.value,
    }
    return latest.load(({ tenantId }) => fetcher({ ...context, tenantId }), onResult, {
      rethrow: config?.rethrow ?? true,
      onError: (err) => {
        if (config?.clearOnError) {
          rows.value = []
          total.value = 0
        }
        config?.onError?.(err)
      },
    })
  }

  return {
    loading,
    error,
    query,
    pageNo,
    pageSize,
    total,
    rows,
    setQuery,
    patchQuery,
    resetPage,
    goToPage,
    changePageSize,
    load,
    invalidate,
  }
}
