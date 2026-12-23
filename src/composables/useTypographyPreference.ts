import { ref } from 'vue'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { readLocalStorageRaw, writeLocalStorageRaw } from '@/utils/safeStorage'

export type FontFamilyPreference = 'system' | 'cjk' | 'mono'
export type FontScalePreference = 'compact' | 'default' | 'comfortable'
export type SidebarDefaultPreference = 'expanded' | 'collapsed'

function normalizeFontFamily(raw: string | null): FontFamilyPreference {
  if (raw === 'cjk' || raw === 'mono') return raw
  return 'system'
}

function normalizeFontScale(raw: string | null): FontScalePreference {
  if (raw === 'compact' || raw === 'comfortable') return raw
  return 'default'
}

function normalizeSidebarDefault(raw: string | null): SidebarDefaultPreference {
  return raw === 'collapsed' ? 'collapsed' : 'expanded'
}

export function readSidebarDefault(): SidebarDefaultPreference {
  return normalizeSidebarDefault(readLocalStorageRaw(STORAGE_KEYS.sidebarDefault))
}

const fontFamily = ref<FontFamilyPreference>(
  normalizeFontFamily(readLocalStorageRaw(STORAGE_KEYS.fontFamily)),
)
const fontScale = ref<FontScalePreference>(
  normalizeFontScale(readLocalStorageRaw(STORAGE_KEYS.fontScale)),
)
const sidebarDefault = ref<SidebarDefaultPreference>(readSidebarDefault())

export function applyTypographyToDocument(): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (fontFamily.value === 'system') {
    delete root.dataset.fontFamily
  } else {
    root.dataset.fontFamily = fontFamily.value
  }
  if (fontScale.value === 'default') {
    delete root.dataset.fontScale
  } else {
    root.dataset.fontScale = fontScale.value
  }
}

export function setFontFamilyPreference(value: FontFamilyPreference): void {
  fontFamily.value = value
  writeLocalStorageRaw(STORAGE_KEYS.fontFamily, value)
  applyTypographyToDocument()
}

export function setFontScalePreference(value: FontScalePreference): void {
  fontScale.value = value
  writeLocalStorageRaw(STORAGE_KEYS.fontScale, value)
  applyTypographyToDocument()
}

export function setSidebarDefaultPreference(value: SidebarDefaultPreference): void {
  sidebarDefault.value = value
  writeLocalStorageRaw(STORAGE_KEYS.sidebarDefault, value)
}

/** 供 usePersonalizationSync 跨标签页同步调用。 */
export function syncTypographyFromStorage(): void {
  fontFamily.value = normalizeFontFamily(readLocalStorageRaw(STORAGE_KEYS.fontFamily))
  fontScale.value = normalizeFontScale(readLocalStorageRaw(STORAGE_KEYS.fontScale))
  sidebarDefault.value = readSidebarDefault()
  applyTypographyToDocument()
}

export function useTypographyPreference() {
  return {
    fontFamily,
    fontScale,
    sidebarDefault,
    setFontFamilyPreference,
    setFontScalePreference,
    setSidebarDefaultPreference,
    applyTypographyToDocument,
  }
}
