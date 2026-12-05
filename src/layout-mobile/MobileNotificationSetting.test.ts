// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import MobileNotificationSetting from './MobileNotificationSetting.vue'

const mocks = vi.hoisted(() => ({
  isPushSupported: vi.fn(),
  isPushSubscribed: vi.fn(),
  requestPushPermission: vi.fn(),
  unsubscribePush: vi.fn(),
}))

vi.mock('@/composables/useWebPush', () => ({
  isPushSupported: mocks.isPushSupported,
  isPushSubscribed: mocks.isPushSubscribed,
  requestPushPermission: mocks.requestPushPermission,
  unsubscribePush: mocks.unsubscribePush,
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

const bindingKey = `${STORAGE_KEYS.devicePushBinding}:${JSON.stringify(['tenant-a', 'alice'])}`

enableAutoUnmount(afterEach)

function setPermission(permission: NotificationPermission) {
  vi.stubGlobal('Notification', { permission })
}

function setup(props: { tenantId?: string; username?: string } = {}) {
  return mount(MobileNotificationSetting, {
    props: { tenantId: 'tenant-a', username: 'alice', ...props },
  })
}

beforeEach(() => {
  localStorage.clear()
  mocks.isPushSupported.mockReset().mockReturnValue(true)
  mocks.isPushSubscribed.mockReset().mockResolvedValue(false)
  mocks.requestPushPermission.mockReset().mockResolvedValue('granted')
  mocks.unsubscribePush.mockReset().mockResolvedValue(undefined)
  setPermission('default')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('MobileNotificationSetting', () => {
  it('marks push as unavailable when the browser cannot subscribe', async () => {
    mocks.isPushSupported.mockReturnValue(false)
    const wrapper = setup()
    await flushPromises()

    expect(wrapper.text()).toContain('mobile.appBar.pushState.unsupported')
  })

  it('shows the blocked state when notification permission was denied', async () => {
    setPermission('denied')
    const wrapper = setup()
    await flushPromises()

    expect(wrapper.text()).toContain('mobile.appBar.pushState.denied')
  })

  it('shows the on state only for a bound and subscribed device', async () => {
    setPermission('granted')
    localStorage.setItem(bindingKey, '1')
    mocks.isPushSubscribed.mockResolvedValue(true)
    const wrapper = setup()
    await flushPromises()

    expect(wrapper.text()).toContain('mobile.appBar.pushState.on')
  })

  it('keeps the off state when the device binding is missing', async () => {
    setPermission('granted')
    mocks.isPushSubscribed.mockResolvedValue(true)
    const wrapper = setup()
    await flushPromises()

    expect(wrapper.text()).toContain('mobile.appBar.pushState.off')
  })

  it('binds the device after the permission is granted', async () => {
    const wrapper = setup()
    await flushPromises()

    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(mocks.requestPushPermission).toHaveBeenCalled()
    expect(localStorage.getItem(bindingKey)).toBe('1')
    expect(wrapper.text()).toContain('mobile.appBar.pushState.on')
  })

  it('reports denial when the native prompt is rejected', async () => {
    mocks.requestPushPermission.mockResolvedValue('denied')
    const wrapper = setup()
    await flushPromises()

    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('mobile.appBar.pushState.denied')
    expect(wrapper.text()).toContain('mobile.appBar.pushHint.denied')
  })

  it('explains unavailable environments without changing state', async () => {
    mocks.requestPushPermission.mockResolvedValue('no-worker')
    const wrapper = setup()
    await flushPromises()

    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('mobile.appBar.pushState.off')
    expect(wrapper.text()).toContain('mobile.appBar.pushHint.no-worker')
  })

  it('unbinds the device and turns notifications off', async () => {
    setPermission('granted')
    localStorage.setItem(bindingKey, '1')
    mocks.isPushSubscribed.mockResolvedValue(true)
    const wrapper = setup()
    await flushPromises()

    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(mocks.unsubscribePush).toHaveBeenCalled()
    expect(localStorage.getItem(bindingKey)).toBeNull()
    expect(wrapper.text()).toContain('mobile.appBar.pushState.off')
  })

  it('surfaces service errors as a retryable hint', async () => {
    mocks.requestPushPermission.mockRejectedValue(new Error('boom'))
    const wrapper = setup()
    await flushPromises()

    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('mobile.appBar.pushHint.error')
  })

  it('does not request permission again when the browser already blocks it', async () => {
    setPermission('denied')
    const wrapper = setup()
    await flushPromises()

    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(mocks.requestPushPermission).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('mobile.appBar.pushHint.denied')
  })

  it('disables the control without tenant or account context', async () => {
    const wrapper = setup({ username: '' })
    await flushPromises()

    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
  })
})
