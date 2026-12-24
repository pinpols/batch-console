import { onMounted, onUnmounted } from 'vue'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { readThemeAccent, readThemePreference } from '@/constants/theme'
import { readLocalePreference } from '@/constants/locale'
import { syncDisplayTimezoneFromStorage } from '@/constants/timezone'
import { syncKeyboardPreferencesFromStorage } from '@/composables/keyboardPreferences'
import { syncFestivePreferenceFromStorage } from '@/composables/useFestivalAtmosphere'
import {
  readSidebarDefault,
  syncTypographyFromStorage,
} from '@/composables/useTypographyPreference'
import { setI18nLocale } from '@/locales'
import { useAppStore, type ContentDensity } from '@/stores/app'

function parseContentDensity(raw: string | null): ContentDensity {
  return raw === 'compact' ? 'compact' : 'comfortable'
}

/**
 * 跨标签页偏好实时同步：监听其他标签页的 localStorage 变更
 * （主题、主色、密度、侧栏、专注模式、语言、展示时区、键盘偏好与重置），
 * 仅更新展示偏好状态，绝不刷新页面或打断当前标签页的表单草稿。
 */
export function usePersonalizationSync() {
  const appStore = useAppStore()

  function syncByKey(key: string | null, newValue: string | null) {
    if (key === null || key === STORAGE_KEYS.theme) {
      appStore.setThemePreference(readThemePreference())
    }
    if (key === null || key === STORAGE_KEYS.themeAccent) {
      appStore.setThemeAccent(readThemeAccent())
    }
    if (key === null || key === STORAGE_KEYS.contentDensity) {
      appStore.setContentDensity(parseContentDensity(newValue))
    }
    if (key === null || key === STORAGE_KEYS.sidebarCollapsed) {
      appStore.setSidebarCollapsed(
        newValue == null ? readSidebarDefault() === 'collapsed' : newValue === '1',
      )
    }
    if (key === null || key === STORAGE_KEYS.focusMode) {
      appStore.setFocusMode(newValue === '1')
    }
    if (key === null || key === STORAGE_KEYS.locale) {
      setI18nLocale(readLocalePreference())
    }
    if (key === null || key === STORAGE_KEYS.displayTimezone) {
      syncDisplayTimezoneFromStorage()
    }
    if (
      key === null ||
      key === STORAGE_KEYS.keyboardSingleCharShortcuts ||
      key === STORAGE_KEYS.keyboardHoldPeek
    ) {
      syncKeyboardPreferencesFromStorage(key)
    }
    if (
      key === null ||
      key === STORAGE_KEYS.festiveAtmosphere ||
      key === STORAGE_KEYS.festiveTint
    ) {
      syncFestivePreferenceFromStorage()
    }
    if (
      key === null ||
      key === STORAGE_KEYS.fontFamily ||
      key === STORAGE_KEYS.fontScale ||
      key === STORAGE_KEYS.sidebarDefault
    ) {
      syncTypographyFromStorage()
    }
  }

  function onStorage(event: StorageEvent) {
    if (event.storageArea && event.storageArea !== window.localStorage) return
    syncByKey(event.key, event.newValue)
  }

  onMounted(() => {
    window.addEventListener('storage', onStorage)
  })

  onUnmounted(() => {
    window.removeEventListener('storage', onStorage)
  })
}
