// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import {
  applyThemeAccentToDocument,
  applyThemeToDocument,
  buildBrandMarkFavicon,
  readThemeAccent,
  THEME_ACCENT_STORAGE_KEY,
} from './theme'

afterEach(() => {
  document.head.innerHTML = ''
  document.documentElement.removeAttribute('data-accent')
  document.documentElement.classList.remove('dark')
})

function addIconLinks() {
  document.head.innerHTML = [
    '<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png" />',
    '<link rel="icon" type="image/svg+xml" href="/icons/batch-mark.svg" />',
  ].join('')
}

describe('主色预设与 favicon', () => {
  it('按主色生成品牌标志 SVG 数据地址', () => {
    const violet = decodeURIComponent(buildBrandMarkFavicon('violet'))
    expect(violet).toContain('stroke="#7c3aed"')
    expect(violet).toContain('data:image/png;base64,')
    expect(buildBrandMarkFavicon('violet')).toMatch(/^data:image\/svg\+xml,/)
    expect(decodeURIComponent(buildBrandMarkFavicon('teal'))).toContain('stroke="#0e7490"')
    expect(decodeURIComponent(buildBrandMarkFavicon('berry'))).toContain('stroke="#be185d"')
  })

  it('切换主色时同步更新全部标签图标', () => {
    addIconLinks()
    applyThemeAccentToDocument('violet')
    expect(document.documentElement.getAttribute('data-accent')).toBe('violet')
    const icons = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')
    expect(icons).toHaveLength(2)
    icons.forEach((icon) => {
      expect(icon.type).toBe('image/svg+xml')
      expect(icon.getAttribute('sizes')).toBe('any')
      expect(decodeURIComponent(icon.href)).toContain('stroke="#7c3aed"')
    })
  })

  it('切回默认主色时移除 data-accent 并恢复默认品牌色', () => {
    addIconLinks()
    applyThemeAccentToDocument('teal')
    applyThemeAccentToDocument('blue')
    expect(document.documentElement.hasAttribute('data-accent')).toBe(false)
    const icons = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')
    icons.forEach((icon) => {
      expect(decodeURIComponent(icon.href)).toContain('stroke="#4a73b8"')
    })
  })

  it('切换明暗主题时同步更新标签页 favicon 底色', () => {
    addIconLinks()
    applyThemeAccentToDocument('blue')
    applyThemeToDocument('dark')
    const icons = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')
    icons.forEach((icon) => {
      expect(decodeURIComponent(icon.href)).toContain('stop-color="#243348"')
    })
    applyThemeToDocument('light')
    icons.forEach((icon) => {
      expect(decodeURIComponent(icon.href)).toContain('fill="#f7f9fc"')
    })
  })

  it('兼容旧版 sky / terracotta / graphite 持久化值并平滑迁移到 teal / berry', () => {
    localStorage.setItem(THEME_ACCENT_STORAGE_KEY, 'sky')
    expect(readThemeAccent()).toBe('teal')
    localStorage.setItem(THEME_ACCENT_STORAGE_KEY, 'terracotta')
    expect(readThemeAccent()).toBe('berry')
    localStorage.setItem(THEME_ACCENT_STORAGE_KEY, 'graphite')
    expect(readThemeAccent()).toBe('berry')
    localStorage.removeItem(THEME_ACCENT_STORAGE_KEY)
  })
})
