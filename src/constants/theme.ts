import { STORAGE_KEYS } from './storageKeys'
import { readLocalStorageRaw } from '@/utils/safeStorage'
import { BRAND_OTTER_FAVICON_PNG_BASE64 } from './brandFaviconData'

export const THEME_STORAGE_KEY = STORAGE_KEYS.theme
export const THEME_ACCENT_STORAGE_KEY = STORAGE_KEYS.themeAccent

/** 实际应用到页面的明暗值 */
export type ThemeMode = 'light' | 'dark'

/** 用户选择：固定浅色 / 固定深色 / 跟随系统 */
export type ThemePreference = ThemeMode | 'system'

/** 精选企业主色预设（避开成功绿/告警黄/错误红等语义状态色，深浅模式均保持清晰对比度） */
export const THEME_ACCENTS = ['blue', 'teal', 'violet', 'berry'] as const
export type ThemeAccent = (typeof THEME_ACCENTS)[number]

export function readThemeAccent(): ThemeAccent {
  const value = readLocalStorageRaw(THEME_ACCENT_STORAGE_KEY)
  if (value === 'teal' || value === 'violet' || value === 'berry') return value
  // 兼容旧版 sky / terracotta / graphite 持久化值，平滑迁移至新四色预设
  if (value === 'sky') return 'teal'
  if (value === 'terracotta' || value === 'graphite') return 'berry'
  return 'blue'
}

/** 品牌标志底色：与 tokens-handoff.css 中各主色预设的 --button-primary-bg 保持一致 */
export const THEME_ACCENT_BRAND_COLORS: Record<ThemeAccent, string> = {
  blue: '#4a73b8',
  teal: '#0e7490',
  violet: '#7c3aed',
  berry: '#be185d',
}

/** 生成与水獭品牌图标一致的动态主色 + 明暗双模 SVG 数据地址，供浏览器标签图标随主色与暗黑模式同步切换 */
export function buildBrandMarkFavicon(accent: ThemeAccent, isDark = false): string {
  const color = THEME_ACCENT_BRAND_COLORS[accent] ?? THEME_ACCENT_BRAND_COLORS.blue
  const baseFill = isDark
    ? '<linearGradient id="base" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0" stop-color="#243348"/>' +
      '<stop offset="1" stop-color="#131b29"/>' +
      '</linearGradient>'
    : ''
  const bgOpacityStart = isDark ? '0.26' : '0.18'
  const bgOpacityEnd = isDark ? '0.12' : '0.36'
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">' +
    '<defs>' +
    '<clipPath id="o"><rect width="64" height="64" rx="16"/></clipPath>' +
    baseFill +
    '<linearGradient id="bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">' +
    `<stop offset="0" stop-color="${color}" stop-opacity="${bgOpacityStart}"/>` +
    `<stop offset="1" stop-color="${color}" stop-opacity="${bgOpacityEnd}"/>` +
    '</linearGradient>' +
    '</defs>' +
    `<rect width="64" height="64" rx="16" fill="${isDark ? 'url(#base)' : '#f7f9fc'}"/>` +
    '<rect width="64" height="64" rx="16" fill="url(#bg)"/>' +
    `<image href="data:image/png;base64,${BRAND_OTTER_FAVICON_PNG_BASE64}" width="64" height="64" clip-path="url(#o)"/>` +
    `<rect x="2" y="2" width="60" height="60" rx="14" stroke="${color}" stroke-width="3.5"/>` +
    '</svg>'
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

function readCurrentDocumentAccent(): ThemeAccent {
  const attr = document.documentElement.getAttribute('data-accent')
  if (attr === 'teal' || attr === 'violet' || attr === 'berry') return attr
  return 'blue'
}

/** 同步标签页 favicon，使浏览器图标与侧栏品牌标志一起跟随主色预设及明暗主题 */
export function applyThemeAccentFavicon(accent: ThemeAccent, isDark?: boolean): void {
  const icons = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')
  if (icons.length === 0) return
  const dark = isDark ?? document.documentElement.classList.contains('dark')
  const href = buildBrandMarkFavicon(accent, dark)
  icons.forEach((icon) => {
    icon.type = 'image/svg+xml'
    icon.setAttribute('sizes', 'any')
    icon.href = href
  })
}

export function applyThemeAccentToDocument(accent: ThemeAccent): void {
  if (accent === 'blue') {
    document.documentElement.removeAttribute('data-accent')
  } else {
    document.documentElement.setAttribute('data-accent', accent)
  }
  applyThemeAccentFavicon(accent)
}

export type ApplyThemeOptions = {
  /**
   * 使用 View Transitions API 做整页过渡（不支持或用户开启「减少动效」时回退为瞬切）
   */
  viewTransition?: boolean
}

export function getSystemIsDark(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

/** 保留用户已保存的偏好；没有有效设置时跟随系统。 */
export function readThemePreference(): ThemePreference {
  const v = readLocalStorageRaw(THEME_STORAGE_KEY)
  if (v === 'dark' || v === 'light' || v === 'system') return v
  return 'system'
}

export function resolveEffectiveTheme(
  preference: ThemePreference,
  systemIsDark: boolean,
): ThemeMode {
  if (preference === 'light') return 'light'
  if (preference === 'dark') return 'dark'
  return systemIsDark ? 'dark' : 'light'
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  )
}

export function applyThemeToDocument(mode: ThemeMode, options?: ApplyThemeOptions): void {
  const apply = () => {
    const isDark = mode === 'dark'
    document.documentElement.classList.toggle('dark', isDark)
    // 手动切换明暗主题时同步浏览器状态栏 theme-color 与标签页 favicon
    const color = isDark ? '#161c26' : '#e9edf1'
    const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    metas.forEach((meta) => {
      meta.content = color
    })
    applyThemeAccentFavicon(readCurrentDocumentAccent(), isDark)
  }

  const useVt = options?.viewTransition === true && !prefersReducedMotion()
  const startVt = document.startViewTransition?.bind(document)

  if (!useVt || typeof startVt !== 'function') {
    apply()
    return
  }

  startVt(apply)
}
