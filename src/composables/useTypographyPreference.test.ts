// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import {
  applyTypographyToDocument,
  readSidebarDefault,
  setFontFamilyPreference,
  setFontScalePreference,
  setSidebarDefaultPreference,
  syncTypographyFromStorage,
  useTypographyPreference,
} from './useTypographyPreference'

describe('useTypographyPreference 字体、字号与侧栏默认状态偏好', () => {
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.fontFamily
    delete document.documentElement.dataset.fontScale
    syncTypographyFromStorage()
  })

  afterEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.fontFamily
    delete document.documentElement.dataset.fontScale
    syncTypographyFromStorage()
  })

  it('切换字体、字号与侧栏默认状态时同步写入 storage 与 document dataset，恢复默认时清除 dataset', () => {
    const { fontFamily, fontScale, sidebarDefault } = useTypographyPreference()

    setFontFamilyPreference('mono')
    setFontScalePreference('comfortable')
    setSidebarDefaultPreference('collapsed')

    expect(fontFamily.value).toBe('mono')
    expect(fontScale.value).toBe('comfortable')
    expect(sidebarDefault.value).toBe('collapsed')
    expect(readSidebarDefault()).toBe('collapsed')
    expect(localStorage.getItem(STORAGE_KEYS.fontFamily)).toBe('mono')
    expect(localStorage.getItem(STORAGE_KEYS.fontScale)).toBe('comfortable')
    expect(localStorage.getItem(STORAGE_KEYS.sidebarDefault)).toBe('collapsed')
    expect(document.documentElement.dataset.fontFamily).toBe('mono')
    expect(document.documentElement.dataset.fontScale).toBe('comfortable')

    setFontFamilyPreference('system')
    setFontScalePreference('default')
    setSidebarDefaultPreference('expanded')
    expect(document.documentElement.dataset.fontFamily).toBeUndefined()
    expect(document.documentElement.dataset.fontScale).toBeUndefined()
    expect(readSidebarDefault()).toBe('expanded')
  })

  it('本地存储存在非法或损坏值时安全回退默认值而不抛错', () => {
    localStorage.setItem(STORAGE_KEYS.fontFamily, 'comic-sans')
    localStorage.setItem(STORAGE_KEYS.fontScale, 'huge')
    localStorage.setItem(STORAGE_KEYS.sidebarDefault, 'unknown')

    syncTypographyFromStorage()
    applyTypographyToDocument()

    const { fontFamily, fontScale, sidebarDefault } = useTypographyPreference()
    expect(fontFamily.value).toBe('system')
    expect(fontScale.value).toBe('default')
    expect(sidebarDefault.value).toBe('expanded')
    expect(document.documentElement.dataset.fontFamily).toBeUndefined()
    expect(document.documentElement.dataset.fontScale).toBeUndefined()
  })

  it('syncTypographyFromStorage 响应跨标签页写入与清空重置', () => {
    localStorage.setItem(STORAGE_KEYS.fontFamily, 'cjk')
    localStorage.setItem(STORAGE_KEYS.fontScale, 'compact')
    localStorage.setItem(STORAGE_KEYS.sidebarDefault, 'collapsed')

    syncTypographyFromStorage()
    const { fontFamily, fontScale, sidebarDefault } = useTypographyPreference()
    expect(fontFamily.value).toBe('cjk')
    expect(fontScale.value).toBe('compact')
    expect(sidebarDefault.value).toBe('collapsed')
    expect(document.documentElement.dataset.fontFamily).toBe('cjk')
    expect(document.documentElement.dataset.fontScale).toBe('compact')

    localStorage.clear()
    syncTypographyFromStorage()
    expect(fontFamily.value).toBe('system')
    expect(fontScale.value).toBe('default')
    expect(sidebarDefault.value).toBe('expanded')
    expect(document.documentElement.dataset.fontFamily).toBeUndefined()
    expect(document.documentElement.dataset.fontScale).toBeUndefined()
  })
})
