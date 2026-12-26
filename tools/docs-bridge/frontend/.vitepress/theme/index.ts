import DefaultTheme from 'vitepress/theme'
import { useData } from 'vitepress'
import { nextTick, onMounted, onUnmounted, watch } from 'vue'
import { publicationRedirect } from './publicationNavigation.mjs'
import DocsPlatformNav from './DocsPlatformNav.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  enhanceApp(ctx) {
    DefaultTheme.enhanceApp?.(ctx)
    ctx.app.component('DocsPlatformNav', DocsPlatformNav)
  },
  setup() {
    const { frontmatter, isDark } = useData()
    const resolveThemeValue = (val: string | null): 'dark' | 'light' | null => {
      if (val === 'dark' || val === 'light') return val
      if (val === 'auto' || val === 'system') {
        return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
      }
      return null
    }
    const applyResolvedTheme = (resolved: 'dark' | 'light') => {
      try {
        localStorage.setItem('batch-console:docs-theme', resolved)
      } catch {
        // 隐私模式下忽略存储异常
      }
      document.documentElement.classList.toggle('dark', resolved === 'dark')
      isDark.value = resolved === 'dark'
    }
    const syncThemeFromConsole = () => {
      if (typeof window === 'undefined') return
      const param = new URLSearchParams(window.location.search).get('theme')
      const fromParam = resolveThemeValue(param)
      if (fromParam) {
        applyResolvedTheme(fromParam)
        return
      }
      try {
        const fromConsole = resolveThemeValue(localStorage.getItem('batch-console:theme'))
        if (fromConsole) applyResolvedTheme(fromConsole)
      } catch {
        // 忽略存储读取异常
      }
    }
    const onStorageChange = (e: StorageEvent) => {
      if (e.key !== 'batch-console:theme') return
      const resolved = resolveThemeValue(e.newValue)
      if (resolved) applyResolvedTheme(resolved)
    }
    const redirect = () => {
      if (typeof window === 'undefined') return
      const target = publicationRedirect(
        frontmatter.value.publicationRedirects,
        window.location.pathname,
        window.location.hash,
        window.location.search,
      )
      if (target) window.location.replace(new URL(target, window.location.href).href)
    }
    let mediaQuery: MediaQueryList | null = null
    const onMediaChange = () => {
      const param = new URLSearchParams(window.location.search).get('theme')
      if (param === 'light' || param === 'dark') return
      let consolePref: string | null = null
      try {
        consolePref = localStorage.getItem('batch-console:theme')
      } catch {
        consolePref = null
      }
      const mode = consolePref || param
      if (mode === 'auto' || mode === 'system') {
        const resolved = resolveThemeValue(mode)
        if (resolved) applyResolvedTheme(resolved)
      }
    }
    onMounted(() => {
      syncThemeFromConsole()
      redirect()
      window.addEventListener('hashchange', redirect)
      window.addEventListener('storage', onStorageChange)
      if (typeof window.matchMedia === 'function') {
        mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
        mediaQuery.addEventListener('change', onMediaChange)
      }
    })
    onUnmounted(() => {
      window.removeEventListener('hashchange', redirect)
      window.removeEventListener('storage', onStorageChange)
      mediaQuery?.removeEventListener('change', onMediaChange)
    })
    watch(
      () => frontmatter.value.publicationRedirects,
      () => {
        void nextTick(redirect)
      },
      { flush: 'post' },
    )
  },
}
