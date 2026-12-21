import { onActivated, onBeforeUnmount, onDeactivated, onMounted } from 'vue'

/**
 * 按固定间隔调用 `fn`，页面隐藏（切后台 / 锁屏）或 KeepAlive 失活时自动暂停，
 * 可见且激活时恢复。用于 oncall 场景（告警 / 概览 / Worker / 发件箱）
 * 让手机放在那也能自动刷新最新数据。
 *
 * - `intervalMs` 默认 30s
 * - 组件卸载自动清理；KeepAlive 失活停止单个计时器，切回仅恢复计时不立即刷新
 * - 不会与 `fn` 本身的 onMounted/watch 冲突（只追加周期性刷新）
 */
export function useAutoRefresh(fn: () => void | Promise<void>, intervalMs = 30_000): void {
  let timer: ReturnType<typeof setInterval> | null = null
  let lastRunAt = 0
  let active = true
  let destroyed = false
  const MIN_GAP_MS = 1000

  function isVisible() {
    return typeof document === 'undefined' || !document.hidden
  }

  function canRun() {
    return !destroyed && active && isVisible()
  }

  function safeRun() {
    if (!canRun()) return
    const now = Date.now()
    if (now - lastRunAt < MIN_GAP_MS) return
    lastRunAt = now
    try {
      void fn()
    } catch {
      /* fn 自己应吞掉错误；这里再兜一层防意外 */
    }
  }

  function start() {
    if (timer != null || !canRun()) return
    timer = setInterval(safeRun, intervalMs)
  }

  function stop() {
    if (timer != null) {
      clearInterval(timer)
      timer = null
    }
  }

  function syncTimer() {
    if (canRun()) start()
    else stop()
  }

  function onVisibilityChange() {
    if (typeof document === 'undefined') return
    if (document.hidden) {
      stop()
    } else if (active && !destroyed) {
      safeRun()
      start()
    }
  }

  onMounted(() => {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange)
    }
    syncTimer()
  })

  onActivated(() => {
    active = true
    syncTimer()
  })

  onDeactivated(() => {
    active = false
    stop()
  })

  onBeforeUnmount(() => {
    destroyed = true
    stop()
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  })
}
