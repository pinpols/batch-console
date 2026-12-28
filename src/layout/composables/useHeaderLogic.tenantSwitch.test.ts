// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, reactive } from 'vue'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { stubLocalStorage } from '@/test-utils/localStorage'

const mocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  fetchMe: vi.fn(),
  replace: vi.fn(),
  route: { path: '/', fullPath: '/', matched: [], meta: {}, query: {} as Record<string, string> },
}))

vi.mock('element-plus', () => ({
  ElMessageBox: { confirm: mocks.confirm },
  ElMessage: { success: mocks.success, warning: mocks.warning, error: vi.fn() },
}))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key, te: () => false }) }))
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ resolve: vi.fn(), push: vi.fn(), replace: mocks.replace }),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ userInfo: { permissions: [] }, fetchMe: mocks.fetchMe }),
}))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({}) }))
vi.mock('@/stores/permission', () => ({ usePermissionStore: () => ({ visibleGroups: [] }) }))
vi.mock('@/stores/tabs', () => ({ useTabsStore: () => ({ clear: vi.fn() }) }))

import { useTenantStore } from '@/stores/tenant'
import { useHeaderLogic } from './useHeaderLogic'
import { useDirtyForm } from '@/composables/useDirtyForm'

const storage = stubLocalStorage()

beforeEach(() => {
  storage.clear()
  setActivePinia(createPinia())
  mocks.confirm.mockReset()
  mocks.success.mockReset()
  mocks.warning.mockReset()
  mocks.fetchMe.mockReset().mockResolvedValue(undefined)
  mocks.replace.mockReset().mockResolvedValue(undefined)
  mocks.route.path = '/'
  mocks.route.fullPath = '/'
  mocks.route.query = {}
})

describe('顶栏租户切换', () => {
  it('确认期间草稿发生 ABA 时保留租户并提示重新确认', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    const scope = effectScope()
    const form = reactive({ name: 'initial' })
    let header!: ReturnType<typeof useHeaderLogic>
    scope.run(() => {
      useDirtyForm(() => form)
      header = useHeaderLogic()
    })
    form.name = 'draft'
    let finish!: (value: string) => void
    mocks.confirm.mockReturnValueOnce(
      new Promise<string>((resolve) => {
        finish = resolve
      }),
    )
    const switching = header.handleTenantSwitch('tenant-b')
    form.name = 'changed'
    form.name = 'draft'
    finish('confirm')
    await switching
    expect(tenant.tenantId).toBe('tenant-a')
    expect(mocks.warning).toHaveBeenCalledWith('dirtyForm.tenantSwitchDraftChanged')
    expect(mocks.fetchMe).not.toHaveBeenCalled()
    scope.stop()
  })
  it('取消时保留租户、选择值和资料；确认后才切换并刷新资料', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    tenant.registerTenantChangeGuard(() => true)
    const scope = effectScope()
    const header = scope.run(() => useHeaderLogic())!
    mocks.confirm.mockRejectedValueOnce('cancel').mockResolvedValueOnce('confirm')

    await header.handleTenantSwitch('tenant-b')
    expect(tenant.tenantId).toBe('tenant-a')
    expect(header.tenantIdInput.value).toBe('tenant-a')
    expect(storage.get(STORAGE_KEYS.tenantId)).toBe('tenant-a')
    expect(mocks.fetchMe).not.toHaveBeenCalled()
    expect(mocks.success).not.toHaveBeenCalled()

    await header.handleTenantSwitch('tenant-b')
    expect(tenant.tenantId).toBe('tenant-b')
    expect(storage.get(STORAGE_KEYS.tenantId)).toBe('tenant-b')
    expect(mocks.fetchMe).toHaveBeenCalledTimes(1)
    // 普通成功切换静默完成（顶栏租户变化本身即反馈），不弹冗余成功 Toast
    expect(mocks.success).not.toHaveBeenCalled()
    scope.stop()
  })

  it('详情页切换租户先于 tenantId 变更执行路由回落，避免用旧实例 ID 查询新租户', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    mocks.route.path = '/monitor/job-instances/1001'
    mocks.route.fullPath = '/monitor/job-instances/1001'
    let tenantDuringReplace = ''
    mocks.replace.mockImplementationOnce(async () => {
      tenantDuringReplace = tenant.tenantId
    })
    const scope = effectScope()
    const header = scope.run(() => useHeaderLogic())!

    await header.handleTenantSwitch('tenant-b')
    expect(tenantDuringReplace).toBe('tenant-a')
    expect(tenant.tenantId).toBe('tenant-b')
    expect(mocks.fetchMe).toHaveBeenCalledTimes(1)
    expect(mocks.replace).toHaveBeenCalledWith({ path: '/monitor/job-instances', query: {} })
    scope.stop()
  })

  it('权限刷新失败时记录恢复状态，支持重试或回退原租户', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    mocks.fetchMe.mockRejectedValueOnce(new Error('500'))
    const scope = effectScope()
    const header = scope.run(() => useHeaderLogic())!

    await header.handleTenantSwitch('tenant-b')
    expect(tenant.tenantId).toBe('tenant-b')
    expect(tenant.tenantSwitchError).toEqual({
      targetTenantId: 'tenant-b',
      previousTenantId: 'tenant-a',
    })
    expect(mocks.warning).toHaveBeenCalledWith('nav.switchTenantRefreshFailed')
    scope.stop()
  })

  it('路由导航被取消时中止租户切换并完整保留原租户', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('tenant-a')
    mocks.route.path = '/workflow/designer/42'
    mocks.route.fullPath = '/workflow/designer/42'
    mocks.replace.mockResolvedValueOnce({ type: 8, message: 'Navigation aborted' })
    const scope = effectScope()
    const header = scope.run(() => useHeaderLogic())!

    await header.handleTenantSwitch('tenant-b')
    expect(tenant.tenantId).toBe('tenant-a')
    expect(tenant.tenantSwitching).toBe(false)
    expect(mocks.fetchMe).not.toHaveBeenCalled()
    scope.stop()
  })
})
