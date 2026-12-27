// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import MInstallHint from './MInstallHint.vue'
import { STORAGE_KEYS } from '@/constants/storageKeys'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

describe('MInstallHint', () => {
  const originalUa = navigator.userAgent

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    Object.defineProperty(navigator, 'userAgent', {
      value:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      configurable: true,
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
    Object.defineProperty(navigator, 'userAgent', {
      value: originalUa,
      configurable: true,
    })
  })

  it('延迟 12 秒展示并支持长期不再提示', async () => {
    const wrapper = mount(MInstallHint, {
      global: {
        stubs: {
          ElIcon: { template: '<span><slot /></span>' },
        },
      },
    })

    vi.advanceTimersByTime(5000)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.m-install-hint').exists()).toBe(false)

    vi.advanceTimersByTime(7000)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.m-install-hint').exists()).toBe(true)

    await wrapper.find('.m-install-hint__forever').trigger('click')
    expect(wrapper.find('.m-install-hint').exists()).toBe(false)
    expect(localStorage.getItem(STORAGE_KEYS.mobileInstallHintDismissedAt)).toBe('permanent')

    const second = mount(MInstallHint, {
      global: {
        stubs: {
          ElIcon: { template: '<span><slot /></span>' },
        },
      },
    })
    vi.advanceTimersByTime(20_000)
    await second.vm.$nextTick()
    expect(second.find('.m-install-hint').exists()).toBe(false)
  })
})
