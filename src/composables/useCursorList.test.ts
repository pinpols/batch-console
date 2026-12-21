import { describe, expect, it, beforeEach } from 'vitest'
import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useTenantStore } from '@/stores/tenant'
import { stubLocalStorage } from '@/test-utils/localStorage'
import { useCursorList } from './useCursorList'

const storage = stubLocalStorage()

function runInScope<T>(fn: () => T): { result: T; stop: () => void } {
  const scope = effectScope()
  const result = scope.run(fn)
  if (result === undefined) throw new Error('effect scope did not run')
  return { result, stop: () => scope.stop() }
}

interface Query {
  keyword: string
}

interface CursorResponse {
  items: Array<{ id: string }>
  total: number
  nextCursor: string | null
  hasMore: boolean
}

describe('useCursorList', () => {
  beforeEach(() => {
    storage.clear()
    setActivePinia(createPinia())
  })

  it('支持往返翻页、查询快照与租户失效', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const { result: list, stop } = runInScope(() =>
      useCursorList<{ id: string }, Query>({ initialQuery: { keyword: 'first' } }),
    )
    const requests: Array<{ cursor: string | null; keyword: string; tenantId: string }> = []
    const responses: Record<string, CursorResponse> = {
      null: { items: [{ id: 'p1' }], total: 3, nextCursor: 'B', hasMore: true },
      B: { items: [{ id: 'p2' }], total: 3, nextCursor: 'C', hasMore: false },
      C: { items: [{ id: 'p3' }], total: 3, nextCursor: null, hasMore: false },
    }
    const fetcher = (ctx: {
      tenantId: string
      cursor: string | null
      query: Readonly<Query>
    }): Promise<CursorResponse> => {
      requests.push({ cursor: ctx.cursor, keyword: ctx.query.keyword, tenantId: ctx.tenantId })
      const key = ctx.cursor ?? 'null'
      return Promise.resolve(responses[key])
    }
    const onResult = (resp: CursorResponse) => {
      list.applyResult({
        rows: resp.items,
        total: resp.total,
        nextCursor: resp.nextCursor,
        hasMore: resp.hasMore,
      })
    }

    await list.load(fetcher, onResult)
    expect(requests.at(-1)).toEqual({ cursor: null, keyword: 'first', tenantId: 'tenant-a' })
    expect(list.cursor.value).toBeNull()

    expect(list.nextPage()).toBe(true)
    expect(list.nextPage()).toBe(false)
    await list.load(fetcher, onResult)
    expect(list.rows.value).toEqual([{ id: 'p2' }])

    list.setQuery({ keyword: 'second' })
    expect(list.prevPage()).toBe(true)
    expect(list.cursor.value).toBeNull()
    expect(list.pageNo.value).toBe(1)
    await list.load(fetcher, onResult)
    expect(requests.at(-1)).toEqual({ cursor: null, keyword: 'second', tenantId: 'tenant-a' })

    list.reset()
    list.patchQuery({ keyword: 'third' })
    tenant.setTenantId('tenant-b')
    const stale = list.load(fetcher, onResult)
    tenant.setTenantId('tenant-a')
    await expect(stale).resolves.toBe(false)
    stop()
  })

  it('失败时保留当前游标与历史，允许按原路径重试', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const { result: list, stop } = runInScope(() =>
      useCursorList<{ id: string }, Query>({ initialQuery: { keyword: '' } }),
    )
    let failTargetPage = true
    const fetcher = (ctx: { cursor: string | null }) => {
      if (ctx.cursor === 'B' && failTargetPage) {
        return Promise.reject(new Error('page failed'))
      }
      if (ctx.cursor === null) {
        return Promise.resolve({
          items: [{ id: 'p1' }],
          total: 3,
          nextCursor: 'B',
          hasMore: true,
        })
      }
      return Promise.resolve({
        items: [{ id: 'p2' }],
        total: 3,
        nextCursor: 'C',
        hasMore: true,
      })
    }
    const onResult = (resp: {
      items: Array<{ id: string }>
      total: number
      nextCursor: string | null
      hasMore: boolean
    }) =>
      list.applyResult({
        rows: resp.items,
        total: resp.total,
        nextCursor: resp.nextCursor,
        hasMore: resp.hasMore,
      })

    await list.load(fetcher, onResult)
    expect(list.nextPage()).toBe(true)
    expect(list.cursor.value).toBe('B')
    await expect(list.load(fetcher, onResult)).rejects.toThrow('page failed')
    expect(list.cursor.value).toBe('B')
    expect(list.hasPrev.value).toBe(true)

    failTargetPage = false
    await list.load(fetcher, onResult)
    expect(list.rows.value).toEqual([{ id: 'p2' }])
    expect(list.prevPage()).toBe(true)
    expect(list.cursor.value).toBeNull()
    expect(list.hasPrev.value).toBe(false)
    stop()
  })
})
