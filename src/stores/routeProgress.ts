import { ref } from 'vue'
import { defineStore } from 'pinia'

/** 路由切换（菜单、标签等）时的顶部过渡条 */
const SHOW_DELAY_MS = 120

export const useRouteProgressStore = defineStore('routeProgress', () => {
  const loading = ref(false)
  let showTimer: ReturnType<typeof setTimeout> | null = null
  let hideTimer: ReturnType<typeof setTimeout> | null = null
  let safetyTimer: ReturnType<typeof setTimeout> | null = null

  function clearTimer(timer: ReturnType<typeof setTimeout> | null) {
    if (timer !== null) clearTimeout(timer)
    return null
  }

  function start() {
    hideTimer = clearTimer(hideTimer)
    safetyTimer = clearTimer(safetyTimer)
    // 短暂延迟后再展示进度条：已缓存的极速切页（<120ms）直接跳过，避免每次点击顶部闪蓝线
    if (!loading.value && showTimer === null) {
      showTimer = setTimeout(() => {
        showTimer = null
        loading.value = true
      }, SHOW_DELAY_MS)
    }
    safetyTimer = setTimeout(() => {
      finish()
    }, 12000)
  }

  /** 略延迟再收起，避免闪一下或异步 chunk 尚未渲染完 */
  function finish() {
    showTimer = clearTimer(showTimer)
    safetyTimer = clearTimer(safetyTimer)
    if (!loading.value) return
    hideTimer = clearTimer(hideTimer)
    hideTimer = setTimeout(() => {
      loading.value = false
      hideTimer = null
    }, 180)
  }

  return { loading, start, finish }
})
