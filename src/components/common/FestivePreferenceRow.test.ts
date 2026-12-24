// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import { i18n } from '@/locales'
import { useAuthStore } from '@/stores/auth'
import { AUTHORITY_ROLES } from '@/constants/role'

const getFestiveConfigMock = vi.fn()

vi.mock('@/api/system.festive', () => ({
  getFestiveConfig: (...args: unknown[]) => getFestiveConfigMock(...args),
  updateFestiveConfig: vi.fn(),
}))

import FestivePreferenceRow from './FestivePreferenceRow.vue'
import {
  loadPlatformFestiveConfig,
  refreshFestivalClock,
  setFestivePreview,
  setFestiveTintEnabled,
  setLocalFestiveEnabled,
} from '@/composables/useFestivalAtmosphere'

function setWebdriver(value: boolean) {
  Object.defineProperty(navigator, 'webdriver', {
    configurable: true,
    value,
  })
}

describe('FestivePreferenceRow 管理员与普通租户偏好视角', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-15T12:00:00+08:00'))
    localStorage.clear()
    setWebdriver(false)
    setActivePinia(createPinia())
    getFestiveConfigMock.mockReset()
    setFestivePreview(null)
    setLocalFestiveEnabled(true)
    setFestiveTintEnabled(false)
    refreshFestivalClock()
  })

  afterEach(() => {
    setFestivePreview(null)
    setLocalFestiveEnabled(true)
    setFestiveTintEnabled(false)
    localStorage.clear()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('平台管理员看到 13 节日预览网格且可切换预览项，不显示普通租户状态面板', async () => {
    getFestiveConfigMock.mockResolvedValue({ enabled: true, updatedBy: 'admin', updatedAt: null })
    await loadPlatformFestiveConfig(true)

    const auth = useAuthStore()
    vi.spyOn(auth, 'hasPermission').mockImplementation((role) => role === AUTHORITY_ROLES.ADMIN)

    const wrapper = mount(FestivePreferenceRow, {
      global: { plugins: [ElementPlus, i18n] },
    })
    await flushPromises()

    expect(wrapper.find('.festive-grid').exists()).toBe(true)
    expect(wrapper.find('.festive-status-panel').exists()).toBe(false)
    // 1 个「自动识别」 + 13 个节日
    const chips = wrapper.findAll('.festive-chip')
    expect(chips).toHaveLength(14)

    await wrapper.find('.festive-chip--spring').trigger('click')
    expect(wrapper.find('.festive-chip--spring').classes()).toContain('is-selected')
    wrapper.unmount()
  })

  it('普通租户隐藏 13 节日预览网格，工作日展示默认状态面板，主开关关闭时染色开关禁用', async () => {
    getFestiveConfigMock.mockResolvedValue({ enabled: true, updatedBy: 'admin', updatedAt: null })
    await loadPlatformFestiveConfig(true)

    const auth = useAuthStore()
    vi.spyOn(auth, 'hasPermission').mockReturnValue(false)

    const wrapper = mount(FestivePreferenceRow, {
      global: { plugins: [ElementPlus, i18n] },
    })
    await flushPromises()

    expect(wrapper.find('.festive-grid').exists()).toBe(false)
    expect(wrapper.find('.festive-status-panel').exists()).toBe(true)
    expect(wrapper.find('.festive-status-panel__idle').exists()).toBe(true)

    // 关闭本地节日总开关后，染色开关必须禁用
    setLocalFestiveEnabled(false)
    await flushPromises()
    const switches = wrapper.findAllComponents({ name: 'ElSwitch' })
    expect(switches).toHaveLength(2)
    expect(switches[1]?.props('disabled')).toBe(true)
    wrapper.unmount()
  })

  it('全站总开关被管理员关闭时，普通租户两个开关均处于禁用态', async () => {
    getFestiveConfigMock.mockResolvedValue({ enabled: false, updatedBy: 'admin', updatedAt: null })
    await loadPlatformFestiveConfig(true)

    const auth = useAuthStore()
    vi.spyOn(auth, 'hasPermission').mockReturnValue(false)

    const wrapper = mount(FestivePreferenceRow, {
      global: { plugins: [ElementPlus, i18n] },
    })
    await flushPromises()

    const switches = wrapper.findAllComponents({ name: 'ElSwitch' })
    expect(switches[0]?.props('disabled')).toBe(true)
    expect(switches[1]?.props('disabled')).toBe(true)
    wrapper.unmount()
  })
})
