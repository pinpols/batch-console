// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { applyThemeAccentToDocument, buildBrandMarkFavicon } from './theme'

afterEach(() => {
  document.head.innerHTML = ''
  document.documentElement.removeAttribute('data-accent')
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
    expect(violet).toContain('fill="#7c3aed"')
    expect(violet).toContain('stroke="#fff"')
    expect(buildBrandMarkFavicon('violet')).toMatch(/^data:image\/svg\+xml,/)
    expect(decodeURIComponent(buildBrandMarkFavicon('terracotta'))).toContain('fill="#c45d3c"')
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
      expect(decodeURIComponent(icon.href)).toContain('fill="#7c3aed"')
    })
  })

  it('切回默认主色时移除 data-accent 并恢复默认品牌色', () => {
    addIconLinks()
    applyThemeAccentToDocument('sky')
    applyThemeAccentToDocument('blue')
    expect(document.documentElement.hasAttribute('data-accent')).toBe(false)
    const icons = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')
    icons.forEach((icon) => {
      expect(decodeURIComponent(icon.href)).toContain('fill="#4a73b8"')
    })
  })
})
