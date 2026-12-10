// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { useTenantStore } from '@/stores/tenant'
import SelfServiceQuotaTab from './SelfServiceQuotaTab.vue'

const mocks = vi.hoisted(() => ({
  getTenantQuota: vi.fn(),
  getTenantUsage: vi.fn(),
}))

vi.mock('@/api/tenantSelfService', () => ({
  getTenantQuota: mocks.getTenantQuota,
  getTenantUsage: mocks.getTenantUsage,
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

enableAutoUnmount(afterEach)

describe('SelfServiceQuotaTab loading transition', () => {
  it('首帧加载与切换租户期间不在 v-loading 下提前闪出空态', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const tenant = useTenantStore()
    tenant.tenantId = 'tenant-a'

    mocks.getTenantQuota.mockReset().mockReturnValue(new Promise(() => {}))
    mocks.getTenantUsage.mockReset().mockReturnValue(new Promise(() => {}))

    const wrapper = mount(SelfServiceQuotaTab, {
      global: {
        plugins: [pinia],
        directives: { loading: () => {} },
        stubs: {
          ElButton: { template: '<button><slot /></button>' },
          JsonPreview: { template: '<pre data-json="true" />' },
          EmptyState: {
            props: ['description'],
            template: '<div data-empty="true">{{ description }}</div>',
          },
        },
      },
    })

    expect(wrapper.find('[data-empty="true"]').exists()).toBe(false)

    tenant.tenantId = 'tenant-b'
    await nextTick()
    expect(wrapper.find('[data-empty="true"]').exists()).toBe(false)
  })
})
