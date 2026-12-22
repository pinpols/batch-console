import { computed, ref, toValue, type MaybeRefOrGetter } from 'vue'
import { toPageResult } from '@/api/adapters'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'

export interface UseLocalListOptions {
  pageSize?: number
}

/**
 * 本地列表分页：对过滤/排序后的集合切片，不触发远端请求。
 * 页码与条数偏好由本组合函数持有，ProTable 继续管理分页控件与条数偏好持久化。
 */
export function useLocalList<T>(
  source: MaybeRefOrGetter<readonly T[]>,
  options?: UseLocalListOptions,
) {
  const page = ref(1)
  const pageSize = ref(options?.pageSize ?? DEFAULT_PAGE_SIZE)
  const result = computed(() => toPageResult(toValue(source), page.value, pageSize.value))
  const rows = computed(() => result.value.records)
  const total = computed(() => result.value.total)

  function resetPage(): void {
    page.value = 1
  }

  function goToPage(next: number): void {
    page.value = Math.max(1, next)
  }

  function changePageSize(next: number): void {
    pageSize.value = next
    page.value = 1
  }

  return {
    page,
    pageSize,
    rows,
    total,
    resetPage,
    goToPage,
    changePageSize,
  }
}
