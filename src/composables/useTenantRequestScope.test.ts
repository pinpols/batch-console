import { describe, expect, it, vi } from 'vitest'
import { effectScope, reactive } from 'vue'
import { useTenantRequestScope } from './useTenantRequestScope'
const state = vi.hoisted(() => ({ tenant: null as unknown as { tenantId: string } }))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => state.tenant }))

describe('租户请求生命周期', () => {
  function setup() {
    state.tenant = reactive({ tenantId: 'tenant-a' })
    const owner = effectScope()
    const requests = owner.run(() => useTenantRequestScope())!
    return { owner, requests }
  }

  it('同租户后发请求使旧结果失效', () => {
    const { owner, requests } = setup()
    const first = requests.begin()
    const second = requests.begin()
    expect(requests.isCurrent(first)).toBe(false)
    expect(requests.isCurrent(second)).toBe(true)
    owner.stop()
  })

  it('同步经历 A 到 B 再回 A 后也不接受原请求', () => {
    const { owner, requests } = setup()
    const first = requests.begin()
    state.tenant.tenantId = 'tenant-b'
    state.tenant.tenantId = 'tenant-a'
    expect(requests.isCurrent(first)).toBe(false)
    owner.stop()
  })

  it('组件作用域结束后丢弃结果', () => {
    const { owner, requests } = setup()
    const request = requests.begin()
    owner.stop()
    expect(requests.isCurrent(request)).toBe(false)
  })

  it('空租户不能成为有效请求目标', () => {
    const { owner, requests } = setup()
    state.tenant.tenantId = ''
    expect(requests.isCurrent(requests.begin())).toBe(false)
    owner.stop()
  })
})

describe('独立动作作用域', () => {
  function setup() {
    state.tenant = reactive({ tenantId: 'tenant-a' })
    const owner = effectScope()
    const requests = owner.run(() => useTenantRequestScope())!
    return { owner, requests }
  }

  it('不同 key 互不作废，同 key 后发请求严格作废旧请求', () => {
    const { owner, requests } = setup()
    const a = requests.begin('approval:A')
    const b = requests.begin('approval:B')
    expect(requests.isCurrent(a)).toBe(true)
    expect(requests.isCurrent(b)).toBe(true)
    const a2 = requests.begin('approval:A')
    expect(requests.isCurrent(a)).toBe(false)
    expect(requests.isCurrent(b)).toBe(true)
    expect(requests.isCurrent(a2)).toBe(true)
    owner.stop()
  })

  it('key 作用域仍受租户切换、A→B→A 与作用域销毁保护', () => {
    const { owner, requests } = setup()
    const a = requests.begin('approval:A')
    state.tenant.tenantId = 'tenant-b'
    state.tenant.tenantId = 'tenant-a'
    expect(requests.isCurrent(a)).toBe(false)
    const current = requests.begin('approval:A')
    expect(requests.isCurrent(current)).toBe(true)
    owner.stop()
    expect(requests.isCurrent(current)).toBe(false)
  })

  it('非 key 作用域保持整组最新请求生效，且不影响 key 作用域', () => {
    const { owner, requests } = setup()
    const keyed = requests.begin('approval:A')
    const first = requests.begin()
    const second = requests.begin()
    expect(requests.isCurrent(first)).toBe(false)
    expect(requests.isCurrent(second)).toBe(true)
    expect(requests.isCurrent(keyed)).toBe(true)
    owner.stop()
  })
})
