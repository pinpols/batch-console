import { computed, ref, watch, type Ref } from 'vue'

export interface MobileSheetGestureOptions {
  mobile: () => boolean
  open: Ref<boolean>
  visualViewportHeight: Ref<number | null>
  historyKey?: string
}

/** 移动端底部 Sheet 的手势拖拽、全屏切换、软键盘视口收紧与历史栈返回键拦截。 */
export function useMobileSheetGesture(options: MobileSheetGestureOptions) {
  const historyKey = options.historyKey ?? '__aiMobileSheet'
  const mobileFullscreen = ref(false)
  const mobileDragOffset = ref(0)
  let mobileDragStartY = 0
  let mobileDragging = false
  let mobileHistorySeq = 0
  let activeMobileHistoryToken = 0
  let closingFromPopState = false
  let closingForNavigation = false

  function pushMobileSheetHistory() {
    if (!options.mobile() || typeof window === 'undefined' || !window.history?.pushState) return
    const rawState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {}
    const { [historyKey]: _ignored, ...baseState } = rawState
    const token = ++mobileHistorySeq
    activeMobileHistoryToken = token
    window.history.pushState({ ...baseState, [historyKey]: token }, '', window.location.href)
  }

  function popMobileSheetHistory(): Promise<void> {
    if (
      !options.mobile() ||
      !activeMobileHistoryToken ||
      typeof window === 'undefined' ||
      (window.history.state as Record<string, unknown> | null)?.[historyKey] !==
        activeMobileHistoryToken
    ) {
      activeMobileHistoryToken = 0
      return Promise.resolve()
    }
    activeMobileHistoryToken = 0
    return new Promise((resolve) => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        window.removeEventListener('popstate', onPop)
        resolve()
      }
      const onPop = () => finish()
      window.addEventListener('popstate', onPop, { once: true })
      window.history.back()
      setTimeout(finish, 120)
    })
  }

  function onMobileSheetPopState() {
    if (!options.mobile()) return
    const stateToken = (window.history.state as Record<string, unknown> | null)?.[historyKey]
    if (
      options.open.value &&
      activeMobileHistoryToken > 0 &&
      stateToken !== activeMobileHistoryToken
    ) {
      activeMobileHistoryToken = 0
      closingFromPopState = true
      options.open.value = false
      closingFromPopState = false
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', onMobileSheetPopState)
  }

  watch(options.open, (isOpen, wasOpen) => {
    if (!options.mobile()) return
    if (isOpen && !wasOpen) {
      mobileFullscreen.value = false
      mobileDragOffset.value = 0
      pushMobileSheetHistory()
    } else if (!isOpen && wasOpen) {
      mobileFullscreen.value = false
      mobileDragOffset.value = 0
      if (!closingFromPopState && !closingForNavigation) {
        const token = activeMobileHistoryToken
        activeMobileHistoryToken = 0
        if (
          token > 0 &&
          typeof window !== 'undefined' &&
          (window.history.state as Record<string, unknown> | null)?.[historyKey] === token
        ) {
          window.history.back()
        }
      }
    }
  })

  const mobileSheetStyle = computed(() => {
    const style: Record<string, string> = {}
    const vvh = options.visualViewportHeight.value
    if (
      options.mobile() &&
      vvh &&
      vvh > 240 &&
      typeof window !== 'undefined' &&
      window.innerHeight - vvh > 80
    ) {
      const capped = `${Math.round(vvh)}px`
      style.height = capped
      style.maxHeight = capped
    }
    if (mobileDragOffset.value) {
      const y =
        mobileDragOffset.value > 0
          ? mobileDragOffset.value
          : Math.max(-32, mobileDragOffset.value * 0.35)
      style.transform = `translateY(${y}px)`
    }
    return Object.keys(style).length ? style : undefined
  })

  function onMobileSheetTouchStart(event: TouchEvent) {
    const target = event.target as HTMLElement | null
    if (target?.closest('button:not(.ai-mobile-sheet__handle-btn), a, input, textarea')) {
      mobileDragging = false
      return
    }
    const touch = event.touches[0]
    if (!touch) return
    mobileDragStartY = touch.clientY
    mobileDragging = true
    mobileDragOffset.value = 0
  }

  function onMobileSheetTouchMove(event: TouchEvent) {
    if (!mobileDragging) return
    const touch = event.touches[0]
    if (!touch) return
    const deltaY = touch.clientY - mobileDragStartY
    if (mobileFullscreen.value && deltaY < 0) {
      mobileDragOffset.value = 0
      return
    }
    if (Math.abs(deltaY) > 6) {
      event.preventDefault()
    }
    mobileDragOffset.value = deltaY
  }

  function onMobileSheetTouchEnd() {
    if (!mobileDragging) return
    mobileDragging = false
    const deltaY = mobileDragOffset.value
    mobileDragOffset.value = 0
    if (!mobileFullscreen.value && deltaY <= -36) {
      mobileFullscreen.value = true
      return
    }
    if (mobileFullscreen.value && deltaY >= 140) {
      mobileFullscreen.value = false
      options.open.value = false
      return
    }
    if (mobileFullscreen.value && deltaY >= 44) {
      mobileFullscreen.value = false
      return
    }
    if (!mobileFullscreen.value && deltaY >= 80) {
      options.open.value = false
    }
  }

  async function closeAndPopForNavigation() {
    if (!options.mobile()) return
    closingForNavigation = true
    options.open.value = false
    closingForNavigation = false
    await popMobileSheetHistory()
  }

  function closeOnRouteSwitch() {
    if (options.mobile() && options.open.value) {
      activeMobileHistoryToken = 0
      closingForNavigation = true
      options.open.value = false
      closingForNavigation = false
    }
  }

  function cleanupMobileSheetHistory() {
    if (typeof window === 'undefined') return
    window.removeEventListener('popstate', onMobileSheetPopState)
    if (
      options.mobile() &&
      activeMobileHistoryToken > 0 &&
      (window.history.state as Record<string, unknown> | null)?.[historyKey] ===
        activeMobileHistoryToken
    ) {
      const { [historyKey]: _ignored, ...rest } = window.history.state as Record<string, unknown>
      window.history.replaceState(rest, '', window.location.href)
    }
    activeMobileHistoryToken = 0
  }

  return {
    mobileFullscreen,
    mobileDragOffset,
    mobileSheetStyle,
    onMobileSheetTouchStart,
    onMobileSheetTouchMove,
    onMobileSheetTouchEnd,
    closeAndPopForNavigation,
    closeOnRouteSwitch,
    cleanupMobileSheetHistory,
  }
}
