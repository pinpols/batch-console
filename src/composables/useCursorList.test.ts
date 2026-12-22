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

function deferredCursor<T>() {
  let resolve: (value: T) => void = () => undefined
  let reject: (reason: unknown) => void = () => undefined
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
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

  it('租户切换或清空时立即失效在途请求并清空行、游标历史与错误', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const { result: list, stop } = runInScope(() =>
      useCursorList<{ id: string }, Query>({ initialQuery: { keyword: '' } }),
    )
    const onResult = (resp: CursorResponse) =>
      list.applyResult({
        rows: resp.items,
        total: resp.total,
        nextCursor: resp.nextCursor,
        hasMore: resp.hasMore,
      })
    await list.load(
      () => Promise.resolve({ items: [{ id: 'a1' }], total: 2, nextCursor: 'A2', hasMore: true }),
      onResult,
    )
    expect(list.nextPage()).toBe(true)
    const pending = deferredCursor<CursorResponse>()
    const inFlight = list.load(
      () =>
        new Promise<CursorResponse>((resolve, reject) => {
          pending.promise.then(resolve, reject)
        }),
      onResult,
    )
    expect(list.loading.value).toBe(true)
    expect(list.rows.value).toEqual([{ id: 'a1' }])
    expect(list.hasPrev.value).toBe(true)

    tenant.setTenantId('tenant-b')
    expect(list.rows.value).toEqual([])
    expect(list.total.value).toBe(0)
    expect(list.cursor.value).toBeNull()
    expect(list.nextCursor.value).toBeNull()
    expect(list.hasPrev.value).toBe(false)
    expect(list.hasMore.value).toBe(false)
    expect(list.pageNo.value).toBe(1)
    expect(list.loading.value).toBe(false)
    expect(list.error.value).toBeNull()
    pending.resolve({ items: [{ id: 'a2' }], total: 2, nextCursor: 'A3', hasMore: true })
    await expect(inFlight).resolves.toBe(false)
    expect(list.rows.value).toEqual([])

    await expect(list.load(() => Promise.reject(new Error('boom')), onResult)).rejects.toThrow(
      'boom',
    )
    expect(list.error.value).toBeInstanceOf(Error)
    tenant.setTenantId('')
    expect(list.error.value).toBeNull()
    expect(list.rows.value).toEqual([])
    expect(list.pageNo.value).toBe(1)
    stop()
  })
})
