import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick } from 'vue'
import { stubLocalStorage } from '@/test-utils/localStorage'
import { useTenantStore } from '@/stores/tenant'
import { useTenantReload } from './useTenantReload'

const storage = stubLocalStorage()

beforeEach(() => {
  storage.clear()
  setActivePinia(createPinia())
})

describe('useTenantReload', () => {
  it('A 切 B 权限失败期间不加载 B，返回原租户 A 成功后重新加载 A（R9-01）', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const loadedTenants: string[] = []
    const scope = effectScope()
    scope.run(() => {
      useTenantReload(() => {
        loadedTenants.push(tenant.tenantId)
      })
    })
    expect(loadedTenants).toEqual(['tenant-a'])

    // 切 B 过程中暂停，随后权限失败
    tenant.setTenantSwitching(true)
    tenant.setTenantId('tenant-b')
    await nextTick()
    tenant.setTenantSwitchError({ targetTenantId: 'tenant-b', previousTenantId: 'tenant-a' })
    tenant.setTenantSwitching(false)
    await nextTick()
    expect(loadedTenants).toEqual(['tenant-a'])

    // 返回原租户 A 且权限刷新成功：必须重新加载一次 A，不能因 tenantId 同为 tenant-a 而跳过
    tenant.setTenantSwitching(true)
    tenant.setTenantId('tenant-a')
    await nextTick()
    tenant.clearTenantSwitchError()
    tenant.setTenantSwitching(false)
    await nextTick()
    expect(loadedTenants).toEqual(['tenant-a', 'tenant-a'])
    scope.stop()
  })

  it('回退原租户再次失败后点重试成功，仍补拉一次目标数据', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const loadedTenants: string[] = []
    const scope = effectScope()
    scope.run(() => {
      useTenantReload(() => {
        loadedTenants.push(tenant.tenantId)
      })
    })
    expect(loadedTenants).toEqual(['tenant-a'])

    tenant.setTenantSwitching(true)
    tenant.setTenantId('tenant-b')
    tenant.setTenantSwitchError({ targetTenantId: 'tenant-b', previousTenantId: 'tenant-a' })
    tenant.setTenantSwitching(false)
    await nextTick()

    // 回退 A 再次失败
    tenant.setTenantSwitching(true)
    tenant.setTenantId('tenant-a')
    tenant.setTenantSwitchError({ targetTenantId: 'tenant-a', previousTenantId: '' })
    tenant.setTenantSwitching(false)
    await nextTick()
    expect(loadedTenants).toEqual(['tenant-a'])

    // 重试成功
    tenant.setTenantSwitching(true)
    tenant.clearTenantSwitchError()
    tenant.setTenantSwitching(false)
    await nextTick()
    expect(loadedTenants).toEqual(['tenant-a', 'tenant-a'])
    scope.stop()
  })
})
