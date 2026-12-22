import { computed, ref } from 'vue'
import type {
  CursorPageParams,
  OffsetPageParams,
  PagedResult,
  PageParams,
  PaginationMode,
} from '@/api/pagination'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'

/**
 * 双轨分页 composable(ADR-031)。
 *
 * 用法:
 * ```ts
 * const pager = usePagination({ mode: 'page' })
 * async function load() {
 *   const result = await api.list({ ...query, ...pager.apiParams.value })
 *   pager.applyResponse(result)
 * }
 * watch(pager.apiParams, load)  // 翻页时自动重载
 * ```
 *
 * 游标模式下当前游标(`cursor`)只由翻页动作推进，`applyResponse` 仅更新下一页游标
 * (`nextCursor`)与分页元数据；历史栈直接保存前页游标（含 null 首页），避免回退错位。
 */
export function usePagination(options?: { mode?: PaginationMode; pageSize?: number }) {
  const mode = ref<PaginationMode>(options?.mode ?? 'page')
  const pageSize = ref(options?.pageSize ?? DEFAULT_PAGE_SIZE)
  const pageNo = ref(1)
  /** 当前请求使用的游标；首页为 null */
  const cursor = ref<string | null>(null)
  /** 最后一次响应返回的下一页游标；未响应或已前进时为 null */
  const nextCursor = ref<string | null>(null)
  /** Cursor 模式下保留前页游标栈(含首页 null)，支持「上一页」 */
  const prevCursors = ref<Array<string | null>>([])
  const total = ref<number | null>(null)
  const hasMore = ref(false)
  const hasPrev = computed(() => prevCursors.value.length > 0)

  const apiParams = computed<PageParams>(() => {
    if (mode.value === 'cursor') {
      return { cursor: cursor.value, pageSize: pageSize.value } satisfies CursorPageParams
    }
    return { pageNo: pageNo.value, pageSize: pageSize.value } satisfies OffsetPageParams
  })

  function applyResponse<T>(r: PagedResult<T>) {
    total.value = r.total
    hasMore.value = r.hasMore
    if (mode.value === 'cursor') {
      // 只记录下一页游标，不推进当前游标，避免响应到达即改变请求位置
      nextCursor.value = r.nextCursor ?? null
    }
  }

  function reset() {
    pageNo.value = 1
    cursor.value = null
    nextCursor.value = null
    prevCursors.value = []
    total.value = null
    hasMore.value = false
  }

  function nextPage() {
    if (mode.value === 'cursor') {
      if (!hasMore.value || nextCursor.value === null) return
      prevCursors.value.push(cursor.value)
      cursor.value = nextCursor.value
      // 新页响应到达前不允许重复前进，避免把同一 nextCursor 重复压栈
      nextCursor.value = null
      hasMore.value = false
    } else {
      pageNo.value += 1
    }
  }

  function prevPage() {
    if (mode.value === 'cursor') {
      if (prevCursors.value.length === 0) return
      const prev = prevCursors.value.pop()
      const current = cursor.value
      cursor.value = prev ?? null
      // 返回上一页后，下一页游标即离开的当前页游标
      nextCursor.value = current
      hasMore.value = current !== null
    } else {
      pageNo.value = Math.max(1, pageNo.value - 1)
    }
  }

  function gotoPage(n: number) {
    if (mode.value === 'cursor') return // cursor 模式不支持跳页
    pageNo.value = Math.max(1, n)
  }

  function setPageSize(n: number) {
    pageSize.value = n
    reset()
  }

  function setMode(m: PaginationMode) {
    mode.value = m
    reset()
  }

  return {
    mode,
    pageSize,
    pageNo,
    cursor,
    nextCursor,
    total,
    hasMore,
    hasPrev,
    apiParams,
    applyResponse,
    reset,
    nextPage,
    prevPage,
    gotoPage,
    setPageSize,
    setMode,
  }
}
