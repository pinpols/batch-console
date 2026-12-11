import { nextTick, ref, watch, type Ref } from 'vue'

/**
 * AI 对话消息列表自动贴底滚动：
 * - 用户在底部附近时自动跟随流式输出；
 * - 用户上滑阅读历史时暂停跟随并暴露 `isAtBottom = false`，便于展示“回到底部”悬浮按钮。
 */
export function useAiAutoScroll(content: Ref<unknown>) {
  const element = ref<HTMLElement | null>(null)
  const following = ref(true)
  let frame = 0

  function onScroll() {
    const target = element.value
    if (!target) return
    following.value = target.scrollHeight - target.scrollTop - target.clientHeight < 80
  }

  function follow(smooth = false) {
    following.value = true
    void nextTick(() => {
      const target = element.value
      if (!target) return
      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (smooth && !prefersReduced && typeof target.scrollTo === 'function') {
        target.scrollTo({ top: target.scrollHeight, behavior: 'smooth' })
      } else {
        target.scrollTop = target.scrollHeight
      }
    })
  }

  watch(
    content,
    () => {
      if (!following.value || frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        if (following.value && element.value) element.value.scrollTop = element.value.scrollHeight
      })
    },
    { flush: 'post' },
  )

  return { element, isAtBottom: following, onScroll, follow }
}
