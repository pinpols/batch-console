import { onMounted, onUnmounted } from 'vue'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { readThemeAccent, readThemePreference } from '@/constants/theme'
import { readLocalePreference } from '@/constants/locale'
import { setI18nLocale } from '@/locales'
import { useAppStore, type ContentDensity } from '@/stores/app'

function parseContentDensity(raw: string | null): ContentDensity {
  return raw === 'compact' ? 'compact' : 'comfortable'
}

/**
 * 跨标签页偏好实时同步：监听其他标签页的 localStorage 变更（主题、主色、密度、侧栏、语言与重置），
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
      appStore.setSidebarCollapsed(newValue == null ? true : newValue === '1')
    }
    if (key === null || key === STORAGE_KEYS.locale) {
      setI18nLocale(readLocalePreference())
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
