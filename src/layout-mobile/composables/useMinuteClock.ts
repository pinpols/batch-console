import { onMounted, onUnmounted, ref, type Ref } from 'vue'

/**
 * 移动端共享分钟级时钟：供 MRelativeTime 等组件订阅，避免每张卡片各自创建定时器。
 * - 仅在存在至少一个挂载订阅者时启动 60s 定时器并监听页面可见性恢复；
 * - 最后一个订阅者卸载后自动清理定时器与事件监听。
 */
const TICK_INTERVAL_MS = 60_000
const nowTick = ref(Date.now())
let subscribers = 0
let timer: ReturnType<typeof setInterval> | null = null

function syncNow() {
  nowTick.value = Date.now()
}

function onVisibilityChange() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    syncNow()
  }
}

function startSharedClock() {
  syncNow()
  if (timer === null) {
    timer = setInterval(syncNow, TICK_INTERVAL_MS)
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange)
  }
}

function stopSharedClock() {
  if (timer !== null) {
    clearInterval(timer)
    timer = null
  }
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
}

export function useMinuteClock(): Ref<number> {
  let subscribed = false

  onMounted(() => {
    subscribed = true
    subscribers += 1
    if (subscribers === 1) {
      startSharedClock()
    } else {
      syncNow()
    }
  })

  onUnmounted(() => {
    if (!subscribed) return
    subscribed = false
    subscribers = Math.max(0, subscribers - 1)
    if (subscribers === 0) {
      stopSharedClock()
    }
  })

  return nowTick
}
