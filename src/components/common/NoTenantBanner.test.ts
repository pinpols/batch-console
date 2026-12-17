// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useTenantStore } from '@/stores/tenant'
import NoTenantBanner from './NoTenantBanner.vue'

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    isLoggedIn: true,
    userInfo: { username: 'admin', permissions: ['ROLE_ADMIN'] },
    hasPermission: () => true,
    fetchMe: vi.fn().mockResolvedValue(undefined),
  }),
}))

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/ops/summary' }),
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('@/api/tenants', () => ({
  listTenants: vi.fn().mockResolvedValue({
    items: [
      { tenantId: 'ta', name: 'Tenant A' },
      { tenantId: 'tb', name: 'Tenant B' },
    ],
    pageNo: 1,
    pageSize: 50,
    total: 2,
  }),
}))

vi.mock('@/composables/useTenantSwitch', () => ({
  useTenantSwitch: () => ({ switchTenant: vi.fn().mockResolvedValue(true) }),
}))

describe('NoTenantBanner', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('手动关闭横幅后，选定租户再清空租户时横幅重新出现', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('')

    const wrapper = mount(NoTenantBanner, {
      global: {
        stubs: {
          ElButton: {
            props: ['disabled'],
            emits: ['click'],
            template:
              '<button type="button" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
          },
          AutoDismissBannerActions: {
            emits: ['dismiss'],
            template:
              '<div><slot /><button type="button" data-testid="dismiss-btn" @click="$emit(\'dismiss\')">close</button></div>',
          },
        },
      },
    })
    await flushPromises()

    expect(wrapper.find('.no-tenant-banner').exists()).toBe(true)

    await wrapper.get('[data-testid="dismiss-btn"]').trigger('click')
    expect(wrapper.find('.no-tenant-banner').exists()).toBe(false)

    // 先选定租户，再清空租户
    tenant.setTenantId('ta')
    await flushPromises()
    expect(wrapper.find('.no-tenant-banner').exists()).toBe(false)

    tenant.setTenantId('')
    await flushPromises()
    expect(wrapper.find('.no-tenant-banner').exists()).toBe(true)

    wrapper.unmount()
  })
})
