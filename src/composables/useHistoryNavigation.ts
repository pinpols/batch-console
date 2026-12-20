import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

interface HistoryNavState {
  back?: string | null
  forward?: string | null
}

function readHistoryState(): HistoryNavState {
  if (typeof window === 'undefined' || !window.history?.state) return {}
  const state = window.history.state as HistoryNavState
  return {
    back: typeof state.back === 'string' && state.back.trim() ? state.back : null,
    forward: typeof state.forward === 'string' && state.forward.trim() ? state.forward : null,
  }
}

/**
 * 基于浏览器原生 history.state（Vue Router 4 自动维护的 back / forward 路径缓存），
 * 为全局顶栏返回/前进按钮提供可用态与目标页面悬浮提示。
 */
export function useHistoryNavigation() {
  const route = useRoute()
  const router = useRouter()
  const { t, te } = useI18n({ useScope: 'global' })

  const backPath = ref<string | null>(null)
  const forwardPath = ref<string | null>(null)

  function syncFromHistory() {
    const state = readHistoryState()
    backPath.value = state.back ?? null
    forwardPath.value = state.forward ?? null
  }

  function resolvePathTitle(rawPath: string | null): string {
    if (!rawPath) return ''
    try {
      const resolved = router.resolve(rawPath)
      const meta = resolved.meta ?? {}
      const pathKey = typeof meta.pathKey === 'string' ? meta.pathKey : ''
      let title = ''
      if (pathKey && te(`page.${pathKey}.title`)) {
        title = t(`page.${pathKey}.title`)
      } else if (typeof meta.titleKey === 'string' && te(meta.titleKey)) {
        title = t(meta.titleKey)
      } else if (typeof meta.title === 'string' && meta.title.trim()) {
        title = meta.title.trim()
      }
      if (!title) return resolved.path || rawPath

      const paramId =
        resolved.params?.id ??
        resolved.params?.instanceId ??
        resolved.params?.runId ??
        resolved.params?.jobCode
      const idStr = Array.isArray(paramId) ? paramId[0] : paramId
      return idStr ? `${title} #${idStr}` : title
    } catch {
      return rawPath
    }
  }

  const canGoBack = computed(() => Boolean(backPath.value))
  const canGoForward = computed(() => Boolean(forwardPath.value))

  const backTargetLabel = computed(() => resolvePathTitle(backPath.value))
  const forwardTargetLabel = computed(() => resolvePathTitle(forwardPath.value))

  const backTooltip = computed(() =>
    backTargetLabel.value
      ? t('nav.backTo', { target: backTargetLabel.value })
      : t('nav.noBackHistory'),
  )
  const forwardTooltip = computed(() =>
    forwardTargetLabel.value
      ? t('nav.forwardTo', { target: forwardTargetLabel.value })
      : t('nav.noForwardHistory'),
  )

  function goBack() {
    if (!canGoBack.value) return
    router.back()
  }

  function goForward() {
    if (!canGoForward.value) return
    router.forward()
  }

  watch(() => route.fullPath, syncFromHistory, { immediate: true })

  onMounted(() => {
    syncFromHistory()
    window.addEventListener('popstate', syncFromHistory)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('popstate', syncFromHistory)
  })

  return {
    backPath,
    forwardPath,
    canGoBack,
    canGoForward,
    backTargetLabel,
    forwardTargetLabel,
    backTooltip,
    forwardTooltip,
    goBack,
    goForward,
  }
}
