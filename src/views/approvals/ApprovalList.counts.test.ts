// @vitest-environment jsdom
import { reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import ApprovalList from './ApprovalList.vue'

const mocks = vi.hoisted(() => ({
  general: vi.fn(),
  catchUp: vi.fn(),
  tenant: null as unknown as { tenantId: string },
}))
vi.mock('@/api/approvals', () => ({
  queryApprovalsPage: mocks.general,
  queryCatchUpApprovalsPage: mocks.catchUp,
}))
vi.mock('./components/GeneralApprovalsTab.vue', () => ({
  default: { name: 'GeneralApprovalsTab', template: '<div />' },
}))
vi.mock('./components/CatchUpApprovalsTab.vue', () => ({
  default: { name: 'CatchUpApprovalsTab', template: '<div />' },
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/composables/useTenantReload', async () => {
  const { watch } = await import('vue')
  return {
    useTenantReload: (load: () => unknown) => {
      watch(
        () => mocks.tenant.tenantId,
        () => {
          void load()
        },
      )
      void load()
    },
  }
})
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ replace: vi.fn() }),
}))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))

enableAutoUnmount(afterEach)
beforeEach(() => {
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.general.mockReset().mockResolvedValue({ total: 2, items: [] })
  mocks.catchUp.mockReset().mockResolvedValue({ total: 3, items: [] })
})

describe('ApprovalList', () => {
  it('普通页签计数排除补跑，补跑页签仍使用独立查询', async () => {
    const wrapper = shallowMount(ApprovalList, {
      global: {
        stubs: {
          PageContainer: { template: '<div><slot /></div>' },
          ElTabs: { template: '<div><slot /></div>' },
          ElTabPane: { template: '<div><slot name="label" /><slot /></div>' },
        },
      },
    })
    await flushPromises()
    expect(mocks.general).toHaveBeenCalledWith('tenant-a', 1, 1, {
      approvalStatus: 'PENDING',
      excludeApprovalTypes: 'CATCH_UP',
    })
    expect(mocks.catchUp).toHaveBeenCalledWith('tenant-a', 1, 1)
    expect(wrapper.findAll('.ap-tab__count').map((count) => count.text())).toEqual(['2', '3'])
  })

  it('切换租户立即清空并拒绝旧租户迟到计数覆盖（H15）', async () => {
    let resolveOld!: (value: { total: number; items: never[] }) => void
    mocks.general.mockImplementation((tenantId: string) => {
      if (tenantId === 'tenant-a') {
        return new Promise((resolve) => {
          resolveOld = resolve
        })
      }
      return Promise.resolve({ total: 2, items: [] })
    })
    mocks.catchUp.mockImplementation((tenantId: string) =>
      Promise.resolve({ total: tenantId === 'tenant-b' ? 4 : 7, items: [] }),
    )
    const wrapper = shallowMount(ApprovalList, {
      global: {
        stubs: {
          PageContainer: { template: '<div><slot /></div>' },
          ElTabs: { template: '<div><slot /></div>' },
          ElTabPane: { template: '<div><slot name="label" /><slot /></div>' },
        },
      },
    })
    await flushPromises()
    expect(wrapper.findAll('.ap-tab__count').map((count) => count.text())).toEqual([])
    mocks.tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(wrapper.findAll('.ap-tab__count').map((count) => count.text())).toEqual(['2', '4'])
    resolveOld({ total: 47, items: [] })
    await flushPromises()
    expect(wrapper.findAll('.ap-tab__count').map((count) => count.text())).toEqual(['2', '4'])
  })

  it('子表审批完成后同步刷新两项徽章计数（H15）', async () => {
    mocks.general.mockResolvedValue({ total: 2, items: [] })
    mocks.catchUp.mockResolvedValue({ total: 3, items: [] })
    const wrapper = shallowMount(ApprovalList, {
      global: {
        stubs: {
          PageContainer: { template: '<div><slot /></div>' },
          ElTabs: { template: '<div><slot /></div>' },
          ElTabPane: { template: '<div><slot name="label" /><slot /></div>' },
        },
      },
    })
    await flushPromises()
    expect(mocks.general).toHaveBeenCalledTimes(1)
    wrapper.findComponent({ name: 'GeneralApprovalsTab' }).vm.$emit('changed')
    await flushPromises()
    expect(mocks.general).toHaveBeenCalledTimes(2)
  })
})
