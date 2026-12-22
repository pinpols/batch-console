import { describe, expect, it, vi, beforeEach } from 'vitest'
import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useTenantStore } from '@/stores/tenant'
import { stubLocalStorage } from '@/test-utils/localStorage'
import { useLatestListLoad } from './useLatestListLoad'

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

describe('useLatestListLoad', () => {
  beforeEach(() => {
    storage.clear()
    setActivePinia(createPinia())
  })

  it('租户列表仅提交最新请求结果并忽略迟到成功与失败', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const { result, stop } = runInScope(() => useLatestListLoad())
    const { loading, error, load } = result
    const rows = { value: [] as string[] }
    const old = deferred<string>()
    const current = deferred<string>()

    const first = load(
      () => old.promise,
      (value) => rows.value.push(value),
    )
    tenant.setTenantId('tenant-b')
    const second = load(
      () => current.promise,
      (value) => {
        rows.value = [value]
      },
    )
    current.resolve('new')
    await expect(second).resolves.toBe(true)
    expect(rows.value).toEqual(['new'])
    expect(loading.value).toBe(false)
    expect(error.value).toBeNull()

    old.resolve('old')
    await expect(first).resolves.toBe(false)
    expect(rows.value).toEqual(['new'])

    const staleFailure = deferred<string>()
    tenant.setTenantId('tenant-a')
    const third = load(
      () => staleFailure.promise,
      () => undefined,
    )
    tenant.setTenantId('tenant-b')
    staleFailure.reject(new Error('stale'))
    await expect(third).resolves.toBe(false)
    expect(error.value).toBeNull()
    expect(loading.value).toBe(false)
    stop()
  })

  it('空租户不发请求也不改变加载状态', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('')
    const { result, stop } = runInScope(() => useLatestListLoad())
    const request = vi.fn().mockResolvedValue('x')

    await expect(result.load(request, () => undefined)).resolves.toBe(false)
    expect(request).not.toHaveBeenCalled()
    expect(result.loading.value).toBe(false)
    stop()
  })

  it('当前请求失败写入错误并按配置抛出或吞掉', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const { result, stop } = runInScope(() => useLatestListLoad({ tenantScoped: false }))
    const boom = new Error('boom')

    await expect(
      result.load(
        () => Promise.reject(boom),
        () => undefined,
      ),
    ).rejects.toBe(boom)
    expect(result.error.value).toBe(boom)
    expect(result.loading.value).toBe(false)

    const onError = vi.fn()
    await expect(
      result.load(
        () => Promise.reject(boom),
        () => undefined,
        {
          rethrow: false,
          onError,
        },
      ),
    ).resolves.toBe(false)
    expect(onError).toHaveBeenCalledWith(boom)
    stop()
  })

  it('主动失效会丢弃在途请求并释放加载态', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const { result, stop } = runInScope(() => useLatestListLoad())
    const pending = deferred<string>()
    const commit = vi.fn()
    const running = result.load(() => pending.promise, commit)
    expect(result.loading.value).toBe(true)
    result.invalidate()
    expect(result.loading.value).toBe(false)
    pending.resolve('late')
    await expect(running).resolves.toBe(false)
    expect(commit).not.toHaveBeenCalled()
    stop()
  })

  it('平台级列表在无当前租户时仍可加载，卸载后结果失效', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('')
    const { result, stop } = runInScope(() => useLatestListLoad({ tenantScoped: false }))
    const pending = deferred<string>()
    const commit = vi.fn()
    const running = result.load(() => pending.promise, commit)
    stop()
    pending.resolve('late')
    await expect(running).resolves.toBe(false)
    expect(commit).not.toHaveBeenCalled()
  })
})
