import { STORAGE_KEYS } from './storageKeys'
import { readLocalStorageRaw } from '@/utils/safeStorage'

export const CONTENT_DENSITY_STORAGE_KEY = STORAGE_KEYS.contentDensity

export type ContentDensityMode = 'comfortable' | 'compact'

export function readStoredContentDensity(): ContentDensityMode {
  const v = readLocalStorageRaw(CONTENT_DENSITY_STORAGE_KEY)
  return v === 'compact' ? 'compact' : 'comfortable'
}

export function applyContentDensityToDocument(mode: ContentDensityMode) {
  document.documentElement.dataset.density = mode
}
