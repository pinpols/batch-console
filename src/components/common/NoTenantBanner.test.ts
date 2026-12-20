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

  it('点击「选择租户」支持展开与收起，下拉已展开时不再二次重开闪烁', async () => {
    const tenant = useTenantStore()
    tenant.setTenantId('')

    const host = document.createElement('div')
    host.innerHTML =
      '<div data-onboarding="tenant"><div class="el-select__wrapper"></div></div>' +
      '<div class="tenant-select-popper--header" aria-hidden="true"></div>'
    document.body.appendChild(host)
    const trigger = host.querySelector<HTMLElement>('.el-select__wrapper')!
    const popper = host.querySelector<HTMLElement>('.tenant-select-popper--header')!
    const clickSpy = vi.fn(() => {
      popper.setAttribute('aria-hidden', 'false')
    })
    trigger.addEventListener('click', clickSpy)

    const wrapper = mount(NoTenantBanner, {
      global: {
        stubs: {
          ElButton: {
            props: ['disabled'],
            emits: ['click', 'mousedown'],
            template:
              '<button type="button" :disabled="disabled" @mousedown="$emit(\'mousedown\')" @click="$emit(\'click\')"><slot /></button>',
          },
          AutoDismissBannerActions: {
            emits: ['dismiss'],
            template: '<div><slot /></div>',
          },
        },
      },
    })
    await flushPromises()

    const selectBtn = wrapper.get('.no-tenant-banner__select')
    // 第一次点击：原本收起 -> 触发顶栏展开
    await selectBtn.trigger('mousedown')
    await selectBtn.trigger('click')
    expect(clickSpy).toHaveBeenCalledTimes(1)

    // 第二次点击：mousedown 时已展开，ClickOutside 将其收起，click 不应再重新打开
    await selectBtn.trigger('mousedown')
    popper.setAttribute('aria-hidden', 'true')
    await selectBtn.trigger('click')
    expect(clickSpy).toHaveBeenCalledTimes(1)

    wrapper.unmount()
    host.remove()
  })
})
