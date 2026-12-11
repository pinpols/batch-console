import { nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'

/**
 * AI 对话消息列表自动贴底滚动：
 * - 新提问或流式回答输出时自动平滑贴底，并保护程序滚动期间不被中间 scroll 事件误判为用户上滑；
 * - 用户主动上滑阅读历史时暂停跟随，暴露 `isAtBottom`、`isAtTop`、`canScroll` 以按需展示回顶/回底小图标。
 */
export function useAiAutoScroll(content: Ref<unknown>) {
  const element = ref<HTMLElement | null>(null)
  const following = ref(true)
  const isAtTop = ref(true)
  const canScroll = ref(false)
  let frame = 0
  let programmaticUntil = 0
  let resizeObserver: ResizeObserver | null = null

  function syncScrollMetrics(target: HTMLElement) {
    const scrollable = target.scrollHeight - target.clientHeight
    canScroll.value = scrollable > 80
    isAtTop.value = target.scrollTop <= 60
    const nearBottom = scrollable - target.scrollTop <= 64
    if (performance.now() < programmaticUntil) {
      if (nearBottom) following.value = true
      return
    }
    following.value = nearBottom
  }

  function onScroll() {
    const target = element.value
    if (!target) return
    syncScrollMetrics(target)
  }

  function scrollToBottomNow(smooth: boolean) {
    const target = element.value
    if (!target) return
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    programmaticUntil = performance.now() + (smooth && !prefersReduced ? 520 : 140)
    if (smooth && !prefersReduced && typeof target.scrollTo === 'function') {
      target.scrollTo({ top: target.scrollHeight, behavior: 'smooth' })
    } else {
      target.scrollTop = target.scrollHeight
    }
    syncScrollMetrics(target)
  }

  function follow(smooth = false) {
    following.value = true
    programmaticUntil = performance.now() + (smooth ? 520 : 180)
    void nextTick(() => {
      scrollToBottomNow(smooth)
    })
  }

  function scrollToTop(smooth = true) {
    const target = element.value
    if (!target) return
    following.value = false
    programmaticUntil = 0
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (smooth && !prefersReduced && typeof target.scrollTo === 'function') {
      target.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      target.scrollTop = 0
    }
    isAtTop.value = true
  }

  function scheduleFollowFrame() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      const target = element.value
      if (!target) return
      if (following.value) {
        programmaticUntil = performance.now() + 120
        target.scrollTop = target.scrollHeight
      }
      syncScrollMetrics(target)
    })
  }

  watch(
    content,
    () => {
      scheduleFollowFrame()
    },
    { flush: 'post' },
  )

  watch(element, (el) => {
    resizeObserver?.disconnect()
    resizeObserver = null
    if (!el) return
    syncScrollMetrics(el)
    if (typeof ResizeObserver === 'undefined') return
    resizeObserver = new ResizeObserver(() => {
      scheduleFollowFrame()
    })
    resizeObserver.observe(el)
    if (el.firstElementChild) {
      resizeObserver.observe(el.firstElementChild)
    }
  })

  onBeforeUnmount(() => {
    if (frame) cancelAnimationFrame(frame)
    resizeObserver?.disconnect()
    resizeObserver = null
  })

  return {
    element,
    isAtBottom: following,
    isAtTop,
    canScroll,
    onScroll,
    follow,
    scrollToTop,
  }
}
