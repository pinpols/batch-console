import { ref, watch } from 'vue'

const HEARTBEAT_STALE_MS = 90_000

export function isProgressHeartbeatStale(
  heartbeat: number | string | null | undefined,
  now: number,
) {
  const at = typeof heartbeat === 'string' ? Date.parse(heartbeat) : heartbeat
  return at != null && now - at > HEARTBEAT_STALE_MS
}

/** 每个观测页面共用一个时钟，心跳断流后也能显示过期。 */
export function useProgressClock(enabled: () => boolean) {
  const now = ref(Date.now())
  watch(
    enabled,
    (active, _, onCleanup) => {
      if (!active) return
      now.value = Date.now()
      const timer = setInterval(() => {
        now.value = Date.now()
      }, 5_000)
      onCleanup(() => clearInterval(timer))
    },
    { immediate: true },
  )
  return now
}
