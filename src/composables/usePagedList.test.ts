import { describe, expect, it, beforeEach } from 'vitest'
import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useTenantStore } from '@/stores/tenant'
import { stubLocalStorage } from '@/test-utils/localStorage'
import { usePagedList } from './usePagedList'

const storage = stubLocalStorage()

function runInScope<T>(fn: () => T): { result: T; stop: () => void } {
  const scope = effectScope()
  const result = scope.run(fn)
  if (result === undefined) throw new Error('effect scope did not run')
  return { result, stop: () => scope.stop() }
}

function deferred<T>() {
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

describe('usePagedList', () => {
  beforeEach(() => {
    storage.clear()
    setActivePinia(createPinia())
  })

  it('提交查询时冻结快照，翻页与条数变化使用唯一分页状态', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const { result: paged, stop } = runInScope(() =>
      usePagedList<{ id: string }, Query>({ initialQuery: { keyword: '' }, initialPageSize: 15 }),
    )
    const calls: Array<{ tenantId: string; keyword: string; pageNo: number; pageSize: number }> = []
    const fetcher = (ctx: {
      tenantId: string
      query: Readonly<Query>
      pageNo: number
      pageSize: number
    }) => {
      calls.push({
        tenantId: ctx.tenantId,
        keyword: ctx.query.keyword,
        pageNo: ctx.pageNo,
        pageSize: ctx.pageSize,
      })
      return Promise.resolve({ items: [{ id: `${ctx.pageNo}` }], total: 42 })
    }
    const onResult = (r: { items: Array<{ id: string }>; total: number }) => {
      paged.rows.value = r.items
      paged.total.value = r.total
    }

    paged.setQuery({ keyword: 'draft-applied' })
    await paged.load(fetcher, onResult)
    expect(calls.at(-1)).toEqual({
      tenantId: 'tenant-a',
      keyword: 'draft-applied',
      pageNo: 1,
      pageSize: 15,
    })

    paged.goToPage(3)
    await paged.load(fetcher, onResult)
    expect(calls.at(-1)).toEqual({
      tenantId: 'tenant-a',
      keyword: 'draft-applied',
      pageNo: 3,
      pageSize: 15,
    })

    paged.changePageSize(50)
    expect(paged.pageNo.value).toBe(1)
    expect(paged.pageSize.value).toBe(50)
    await paged.load(fetcher, onResult)
    expect(calls.at(-1)).toEqual({
      tenantId: 'tenant-a',
      keyword: 'draft-applied',
      pageNo: 1,
      pageSize: 50,
    })
    expect(paged.total.value).toBe(42)
    stop()
  })

  it('旧请求迟到不覆盖新结果，当前失败可按配置清空或抛出', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const { result: paged, stop } = runInScope(() =>
      usePagedList<{ id: string }, Query>({ initialQuery: { keyword: '' } }),
    )
    const old = deferred<{ items: Array<{ id: string }>; total: number }>()
    const current = deferred<{ items: Array<{ id: string }>; total: number }>()
    let round = 0
    const fetcher = () => {
      round += 1
      return round === 1 ? old.promise : current.promise
    }
    const onResult = (r: { items: Array<{ id: string }>; total: number }) => {
      paged.rows.value = r.items
      paged.total.value = r.total
    }

    const first = paged.load(fetcher, onResult)
    const second = paged.load(fetcher, onResult)
    current.resolve({ items: [{ id: 'new' }], total: 1 })
    await expect(second).resolves.toBe(true)
    old.resolve({ items: [{ id: 'old' }], total: 9 })
    await expect(first).resolves.toBe(false)
    expect(paged.rows.value).toEqual([{ id: 'new' }])
    expect(paged.total.value).toBe(1)

    const boom = new Error('boom')
    await expect(
      paged.load(() => Promise.reject(boom), onResult, { clearOnError: true, rethrow: false }),
    ).resolves.toBe(false)
    expect(paged.rows.value).toEqual([])
    expect(paged.total.value).toBe(0)
    expect(paged.error.value).toBe(boom)
    expect(paged.loading.value).toBe(false)

    await expect(paged.load(() => Promise.reject(boom), onResult)).rejects.toBe(boom)
    stop()
  })

  it('平台级列表无当前租户时仍使用请求版本保护', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('')
    const { result: paged, stop } = runInScope(() =>
      usePagedList<{ id: string }, Query>({
        initialQuery: { keyword: '' },
        tenantScoped: false,
      }),
    )
    const pending = deferred<{ items: Array<{ id: string }>; total: number }>()
    const onResult = (r: { items: Array<{ id: string }>; total: number }) => {
      paged.rows.value = r.items
      paged.total.value = r.total
    }
    const running = paged.load((ctx) => {
      expect(ctx.tenantId).toBe('')
      return pending.promise
    }, onResult)
    pending.resolve({ items: [{ id: 'platform' }], total: 1 })
    await expect(running).resolves.toBe(true)
    expect(paged.rows.value).toEqual([{ id: 'platform' }])
    stop()
  })
})
