import { nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'

/**
 * AI 对话消息列表自动贴底滚动：
 * - 新提问或流式回答输出时自动贴底，但任何用户主动上滚（滚轮、触控拖拽、拖动滚动条）都会在 0ms 内立即释放锁定，
 *   绝不与用户抢滚动条；
 * - 用户滑回底部阈值内（或点击回底按钮）后自动恢复跟随。
 */
export function useAiAutoScroll(content: Ref<unknown>) {
  const element = ref<HTMLElement | null>(null)
  const following = ref(true)
  const isAtTop = ref(true)
  const canScroll = ref(false)
  let frame = 0
  let smoothUntil = 0
  let lastScrollTop = 0
  let lastScrollHeight = 0
  let touchStartY = 0
  let resizeObserver: ResizeObserver | null = null
  let cleanupListeners: (() => void) | null = null

  function releaseFollow() {
    following.value = false
    smoothUntil = 0
  }

  function syncScrollMetrics(target: HTMLElement) {
    const currentHeight = target.scrollHeight
    const scrollable = currentHeight - target.clientHeight
    const currentTop = target.scrollTop
    const heightShrank = currentHeight < lastScrollHeight - 2
    lastScrollHeight = currentHeight

    canScroll.value = scrollable > 80
    isAtTop.value = currentTop <= 60
    const nearBottom = scrollable - currentTop <= 48

    // 仅在内容高度未收缩时，将明显上移判定为用户主动回看历史，避免思考条折叠导致误解绑贴底
    if (!heightShrank && currentTop < lastScrollTop - 4 && !nearBottom) {
      releaseFollow()
      lastScrollTop = currentTop
      return
    }
    lastScrollTop = currentTop

    if (performance.now() < smoothUntil) {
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
    if (smooth && !prefersReduced && typeof target.scrollTo === 'function') {
      smoothUntil = performance.now() + 420
      target.scrollTo({ top: target.scrollHeight, behavior: 'smooth' })
    } else {
      smoothUntil = 0
      target.scrollTop = target.scrollHeight
      lastScrollTop = target.scrollTop
    }
    syncScrollMetrics(target)
  }

  function follow(smooth = false) {
    following.value = true
    if (smooth) smoothUntil = performance.now() + 420
    void nextTick(() => {
      scrollToBottomNow(smooth)
    })
  }

  function scrollToTop(smooth = true) {
    const target = element.value
    if (!target) return
    releaseFollow()
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (smooth && !prefersReduced && typeof target.scrollTo === 'function') {
      target.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      target.scrollTop = 0
      lastScrollTop = 0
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
        const targetBottom = Math.max(0, target.scrollHeight - target.clientHeight)
        if (Math.abs(target.scrollTop - targetBottom) >= 2) {
          target.scrollTop = target.scrollHeight
        }
        lastScrollTop = target.scrollTop
        lastScrollHeight = target.scrollHeight
      }
      syncScrollMetrics(target)
    })
  }

  function bindUserScrollInterrupts(el: HTMLElement) {
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY < 0) {
        releaseFollow()
      }
    }
    const onTouchStart = (event: TouchEvent) => {
      touchStartY = event.touches[0]?.clientY ?? 0
    }
    const onTouchMove = (event: TouchEvent) => {
      const currentY = event.touches[0]?.clientY ?? touchStartY
      // 手指向下划代表内容向上滚动（回看历史），立即解除贴底
      if (currentY - touchStartY > 6) {
        releaseFollow()
      }
    }
    el.addEventListener('wheel', onWheel, { passive: true })
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: true })
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
    }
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
    cleanupListeners?.()
    cleanupListeners = null
    if (!el) return
    lastScrollTop = el.scrollTop
    cleanupListeners = bindUserScrollInterrupts(el)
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
    cleanupListeners?.()
    cleanupListeners = null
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
