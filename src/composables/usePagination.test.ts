import { describe, expect, it } from 'vitest'
import { usePagination } from './usePagination'
import type { PagedResult } from '@/api/pagination'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'

function cursorResponse<T>(
  nextCursor: string | null,
  hasMore: boolean,
  items: T[] = [],
): PagedResult<T> {
  return { items, total: null, pageNo: null, nextCursor, hasMore }
}

describe('usePagination', () => {
  it('uses the project default page size', () => {
    const pager = usePagination()

    expect(pager.pageSize.value).toBe(DEFAULT_PAGE_SIZE)
    expect(pager.apiParams.value).toEqual({ pageNo: 1, pageSize: DEFAULT_PAGE_SIZE })
  })

  it('allows callers to override page size explicitly', () => {
    const pager = usePagination({ pageSize: 30 })

    expect(pager.pageSize.value).toBe(30)
    expect(pager.apiParams.value).toEqual({ pageNo: 1, pageSize: 30 })
  })

  it('keeps page mode behavior unchanged', () => {
    const pager = usePagination({ mode: 'page', pageSize: 15 })

    pager.applyResponse({
      items: [1],
      total: 40,
      pageNo: 1,
      nextCursor: null,
      hasMore: true,
    })
    expect(pager.total.value).toBe(40)
    expect(pager.hasMore.value).toBe(true)
    expect(pager.pageNo.value).toBe(1)

    pager.nextPage()
    expect(pager.apiParams.value).toEqual({ pageNo: 2, pageSize: 15 })
    pager.gotoPage(3)
    expect(pager.pageNo.value).toBe(3)
    pager.gotoPage(0)
    expect(pager.pageNo.value).toBe(1)
    pager.prevPage()
    expect(pager.pageNo.value).toBe(1)
    pager.gotoPage(3)
    pager.setPageSize(30)
    expect(pager.pageNo.value).toBe(1)
    expect(pager.pageSize.value).toBe(30)
    expect(pager.total.value).toBeNull()
    expect(pager.hasMore.value).toBe(false)
  })
})

describe('usePagination cursor mode', () => {
  it('does not advance cursor on applyResponse', () => {
    const pager = usePagination({ mode: 'cursor', pageSize: 20 })

    pager.applyResponse(cursorResponse('B', true))

    expect(pager.cursor.value).toBeNull()
    expect(pager.apiParams.value).toEqual({ cursor: null, pageSize: 20 })
    expect(pager.total.value).toBeNull()
    expect(pager.hasMore.value).toBe(true)
  })

  it('walks null -> B -> C -> B -> null with history stack including null', () => {
    const pager = usePagination({ mode: 'cursor', pageSize: 20 })
    pager.applyResponse(cursorResponse('B', true))

    pager.nextPage()
    expect(pager.apiParams.value).toEqual({ cursor: 'B', pageSize: 20 })
    pager.applyResponse(cursorResponse('C', true))

    pager.nextPage()
    expect(pager.apiParams.value).toEqual({ cursor: 'C', pageSize: 20 })
    pager.applyResponse(cursorResponse('D', true))

    pager.prevPage()
    expect(pager.apiParams.value).toEqual({ cursor: 'B', pageSize: 20 })

    pager.prevPage()
    expect(pager.apiParams.value).toEqual({ cursor: null, pageSize: 20 })
  })

  it('ignores navigation beyond first and last page', () => {
    const pager = usePagination({ mode: 'cursor' })

    // 首页尚无响应，前进无效
    pager.nextPage()
    expect(pager.cursor.value).toBeNull()

    // 末页 hasMore=false，前进无效
    pager.applyResponse(cursorResponse(null, false))
    pager.nextPage()
    expect(pager.cursor.value).toBeNull()

    // 首页历史为空，后退无效
    pager.prevPage()
    expect(pager.cursor.value).toBeNull()
    expect(pager.apiParams.value).toEqual({ cursor: null, pageSize: DEFAULT_PAGE_SIZE })
  })

  it('can navigate forward again after returning to a previous page', () => {
    const pager = usePagination({ mode: 'cursor', pageSize: 20 })
    pager.applyResponse(cursorResponse('B', true))
    pager.nextPage()
    pager.applyResponse(cursorResponse('C', true))
    pager.nextPage()
    pager.applyResponse(cursorResponse('D', true))

    pager.prevPage()
    expect(pager.cursor.value).toBe('B')
    // 返回后保留下一页入口，可重新进入 B 的下一页
    pager.nextPage()
    expect(pager.cursor.value).toBe('C')
    expect(pager.apiParams.value).toEqual({ cursor: 'C', pageSize: 20 })
  })

  it('does not auto page on duplicated responses', () => {
    const pager = usePagination({ mode: 'cursor', pageSize: 20 })

    pager.applyResponse(cursorResponse('B', true))
    pager.applyResponse(cursorResponse('B', true))

    expect(pager.cursor.value).toBeNull()
    pager.nextPage()
    pager.applyResponse(cursorResponse('C', true))
    pager.applyResponse(cursorResponse('C', true))

    expect(pager.cursor.value).toBe('B')
    pager.prevPage()
    expect(pager.cursor.value).toBeNull()
    // 重复响应未重复压栈，一次后退即回到首页
    expect(pager.apiParams.value).toEqual({ cursor: null, pageSize: 20 })
  })

  it('keeps last successful position and history when a page request fails for retry', () => {
    const pager = usePagination({ mode: 'cursor', pageSize: 20 })
    pager.applyResponse(cursorResponse('B', true))
    pager.nextPage()
    pager.applyResponse(cursorResponse('C', true))
    pager.nextPage()

    // 第三页请求失败：不调用 applyResponse，当前位置与历史保持不变，可直接重试
    expect(pager.apiParams.value).toEqual({ cursor: 'C', pageSize: 20 })
    pager.applyResponse(cursorResponse('D', true))
    expect(pager.cursor.value).toBe('C')

    pager.prevPage()
    expect(pager.apiParams.value).toEqual({ cursor: 'B', pageSize: 20 })
    pager.prevPage()
    expect(pager.apiParams.value).toEqual({ cursor: null, pageSize: 20 })
  })

  it('resets current cursor, next cursor and history for query reset and tenant switch', () => {
    const pager = usePagination({ mode: 'cursor', pageSize: 20 })
    pager.applyResponse(cursorResponse('B', true))
    pager.nextPage()
    pager.applyResponse(cursorResponse('C', true))

    pager.reset()

    expect(pager.apiParams.value).toEqual({ cursor: null, pageSize: 20 })
    expect(pager.nextCursor.value).toBeNull()
    expect(pager.total.value).toBeNull()
    expect(pager.hasMore.value).toBe(false)
    pager.prevPage()
    expect(pager.cursor.value).toBeNull()

    // 重置后的新响应从头开始，不回退到旧租户的历史游标
    pager.applyResponse(cursorResponse('B2', true))
    pager.nextPage()
    expect(pager.apiParams.value).toEqual({ cursor: 'B2', pageSize: 20 })
  })

  it('resets cursor state when page size changes', () => {
    const pager = usePagination({ mode: 'cursor', pageSize: 20 })
    pager.applyResponse(cursorResponse('B', true))
    pager.nextPage()
    pager.applyResponse(cursorResponse('C', true))

    pager.setPageSize(50)

    expect(pager.pageSize.value).toBe(50)
    expect(pager.cursor.value).toBeNull()
    expect(pager.nextCursor.value).toBeNull()
    expect(pager.hasMore.value).toBe(false)
    expect(pager.apiParams.value).toEqual({ cursor: null, pageSize: 50 })
  })
})
