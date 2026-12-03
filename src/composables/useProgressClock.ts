import { ref, watch } from 'vue'

const HEARTBEAT_STALE_MS = 90_000

function toEpochMs(value: number | string | null | undefined): number | null {
  if (value == null) return null
  const ms = typeof value === 'string' ? Date.parse(value) : value
  return Number.isFinite(ms) ? ms : null
}

export function isProgressHeartbeatStale(
  heartbeat: number | string | null | undefined,
  now: number,
) {
  const at = toEpochMs(heartbeat)
  return at != null && now - at > HEARTBEAT_STALE_MS
}

/**
 * 每个观测页面共用一个时钟，心跳断流后也能显示过期。
 * 传入服务端快照时间时自动校准浏览器时钟偏移，避免客户端时钟快/慢导致误判心跳“无响应”。
 */
export function useProgressClock(
  enabled: () => boolean,
  serverTime?: () => number | string | null | undefined,
) {
  let offsetMs = 0
  const syncOffset = (raw: number | string | null | undefined) => {
    const serverMs = toEpochMs(raw)
    if (serverMs != null) offsetMs = serverMs - Date.now()
  }
  const currentNow = () => Date.now() + offsetMs

  if (serverTime) syncOffset(serverTime())
  const now = ref(currentNow())

  if (serverTime) {
    watch(
      serverTime,
      (value) => {
        syncOffset(value)
        now.value = currentNow()
      },
      { flush: 'sync' },
    )
  }

  watch(
    enabled,
    (active, _, onCleanup) => {
      if (!active) return
      now.value = currentNow()
      const timer = setInterval(() => {
        now.value = currentNow()
      }, 5_000)
      onCleanup(() => clearInterval(timer))
    },
    { immediate: true },
  )
  return now
}
