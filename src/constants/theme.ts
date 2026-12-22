import { STORAGE_KEYS } from './storageKeys'
import { readLocalStorageRaw } from '@/utils/safeStorage'

export const THEME_STORAGE_KEY = STORAGE_KEYS.theme
export const THEME_ACCENT_STORAGE_KEY = STORAGE_KEYS.themeAccent

/** 实际应用到页面的明暗值 */
export type ThemeMode = 'light' | 'dark'

/** 用户选择：固定浅色 / 固定深色 / 跟随系统 */
export type ThemePreference = ThemeMode | 'system'

/** 精选企业主色预设（避开成功绿/告警黄/错误红等语义状态色，深浅模式均保持清晰对比度） */
export const THEME_ACCENTS = ['blue', 'sky', 'violet', 'terracotta'] as const
export type ThemeAccent = (typeof THEME_ACCENTS)[number]

export function readThemeAccent(): ThemeAccent {
  const value = readLocalStorageRaw(THEME_ACCENT_STORAGE_KEY)
  if (value === 'sky' || value === 'violet' || value === 'terracotta') return value
  return 'blue'
}

export function applyThemeAccentToDocument(accent: ThemeAccent): void {
  if (accent === 'blue') {
    document.documentElement.removeAttribute('data-accent')
    return
  }
  document.documentElement.setAttribute('data-accent', accent)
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
    document.documentElement.classList.toggle('dark', mode === 'dark')
    // 手动切换明暗主题时同步浏览器状态栏 theme-color，避免 PWA/移动端状态栏滞留系统色
    const color = mode === 'dark' ? '#161c26' : '#e9edf1'
    const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    metas.forEach((meta) => {
      meta.content = color
    })
  }

  const useVt = options?.viewTransition === true && !prefersReducedMotion()
  const startVt = document.startViewTransition?.bind(document)

  if (!useVt || typeof startVt !== 'function') {
    apply()
    return
  }

  startVt(apply)
}
