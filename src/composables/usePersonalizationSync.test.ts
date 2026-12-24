// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { displayTimezone } from '@/constants/timezone'
import { holdPeekEnabled, singleCharShortcutsEnabled } from '@/composables/keyboardPreferences'
import { useFestivalAtmosphere } from '@/composables/useFestivalAtmosphere'
import { useTypographyPreference } from '@/composables/useTypographyPreference'
import { useAppStore } from '@/stores/app'
import { i18n } from '@/locales'
import { usePersonalizationSync } from './usePersonalizationSync'

function mountHost() {
  const Host = defineComponent({
    setup() {
      usePersonalizationSync()
      return {}
    },
    template: '<div />',
  })
  return mount(Host)
}

describe('usePersonalizationSync 多标签页偏好实时同步', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('其他标签页切换主题、主色、密度与语言时实时同步当前页状态', () => {
    const wrapper = mountHost()
    const appStore = useAppStore()

    localStorage.setItem(STORAGE_KEYS.theme, 'dark')
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.theme, newValue: 'dark' }))
    expect(appStore.themePreference).toBe('dark')

    localStorage.setItem(STORAGE_KEYS.themeAccent, 'violet')
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.themeAccent, newValue: 'violet' }),
    )
    expect(appStore.themeAccent).toBe('violet')

    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.contentDensity, newValue: 'compact' }),
    )
    expect(appStore.contentDensity).toBe('compact')

    localStorage.setItem(STORAGE_KEYS.locale, 'en-US')
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.locale, newValue: 'en-US' }),
    )
    expect(i18n.global.locale.value).toBe('en-US')

    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.focusMode, newValue: '1' }),
    )
    expect(appStore.focusMode).toBe(true)

    localStorage.setItem(STORAGE_KEYS.displayTimezone, 'UTC')
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.displayTimezone, newValue: 'UTC' }),
    )
    expect(displayTimezone.value).toBe('UTC')

    localStorage.setItem(STORAGE_KEYS.keyboardSingleCharShortcuts, '0')
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: STORAGE_KEYS.keyboardSingleCharShortcuts,
        newValue: '0',
      }),
    )
    expect(singleCharShortcutsEnabled.value).toBe(false)

    localStorage.setItem(STORAGE_KEYS.keyboardHoldPeek, '0')
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.keyboardHoldPeek, newValue: '0' }),
    )
    expect(holdPeekEnabled.value).toBe(false)

    wrapper.unmount()
  })

  it('收到非法密度或清空重置事件时安全回退默认展示偏好', () => {
    const wrapper = mountHost()
    const appStore = useAppStore()
    appStore.setContentDensity('compact')

    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.contentDensity, newValue: 'broken' }),
    )
    expect(appStore.contentDensity).toBe('comfortable')

    localStorage.clear()
    window.dispatchEvent(new StorageEvent('storage', { key: null, newValue: null }))
    expect(appStore.contentDensity).toBe('comfortable')
    // 清空偏好后按系统默认 sidebarDefault='expanded' 展开侧栏
    expect(appStore.sidebarCollapsed).toBe(false)

    wrapper.unmount()
  })

  it('组件卸载后移除 storage 监听器不产生残留监听', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    const wrapper = mountHost()
    wrapper.unmount()
    expect(removeSpy).toHaveBeenCalledWith('storage', expect.any(Function))
  })

  it('其他标签页切换字体、字号、侧栏默认态与节日开关时实时同步当前页', () => {
    const wrapper = mountHost()
    const { fontFamily, fontScale, sidebarDefault } = useTypographyPreference()
    const { localEnabled, tintEnabled } = useFestivalAtmosphere()

    localStorage.setItem(STORAGE_KEYS.fontFamily, 'mono')
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.fontFamily, newValue: 'mono' }),
    )
    expect(fontFamily.value).toBe('mono')

    localStorage.setItem(STORAGE_KEYS.fontScale, 'compact')
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.fontScale, newValue: 'compact' }),
    )
    expect(fontScale.value).toBe('compact')

    localStorage.setItem(STORAGE_KEYS.sidebarDefault, 'collapsed')
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.sidebarDefault, newValue: 'collapsed' }),
    )
    expect(sidebarDefault.value).toBe('collapsed')

    localStorage.setItem(STORAGE_KEYS.festiveAtmosphere, '0')
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.festiveAtmosphere, newValue: '0' }),
    )
    expect(localEnabled.value).toBe(false)

    localStorage.setItem(STORAGE_KEYS.festiveTint, '1')
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.festiveTint, newValue: '1' }),
    )
    expect(tintEnabled.value).toBe(true)

    wrapper.unmount()
  })
})
