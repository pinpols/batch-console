import { describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { isProgressHeartbeatStale, useProgressClock } from './useProgressClock'

describe('useProgressClock', () => {
  it('detects stale heartbeats for both epoch millis and ISO strings', () => {
    expect(isProgressHeartbeatStale(null, 100_000)).toBe(false)
    expect(isProgressHeartbeatStale(undefined, 100_000)).toBe(false)
    expect(isProgressHeartbeatStale(10_000, 100_000)).toBe(false)
    expect(isProgressHeartbeatStale(9_999, 100_000)).toBe(true)
    expect(
      isProgressHeartbeatStale('2026-12-02T00:00:00.000Z', Date.parse('2026-12-02T00:01:30.000Z')),
    ).toBe(false)
    expect(
      isProgressHeartbeatStale('2026-12-02T00:00:00.000Z', Date.parse('2026-12-02T00:01:30.001Z')),
    ).toBe(true)
    expect(isProgressHeartbeatStale('not-a-date', 100_000)).toBe(false)
  })

  it('ticks only while enabled and cleans up on disable or dispose', async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-12-02T00:00:00.000Z'))
      const active = ref(false)
      const scope = effectScope()
      const now = scope.run(() => useProgressClock(() => active.value))!
      const initial = now.value

      vi.advanceTimersByTime(10_000)
      expect(now.value).toBe(initial)

      active.value = true
      await nextTick()
      vi.advanceTimersByTime(5_000)
      expect(now.value).toBe(initial + 15_000)

      active.value = false
      await nextTick()
      const pausedAt = now.value
      vi.advanceTimersByTime(10_000)
      expect(now.value).toBe(pausedAt)

      scope.stop()
    } finally {
      vi.useRealTimers()
    }
  })

  it('calibrates browser clock skew against serverTime when judging heartbeat staleness', async () => {
    vi.useFakeTimers()
    try {
      // 浏览器时钟比服务端快 2 分钟
      const serverBase = Date.parse('2026-12-03T04:00:00.000Z')
      vi.setSystemTime(new Date(serverBase + 120_000))
      const serverTime = ref<string | null>('2026-12-03T04:00:00.000Z')
      const scope = effectScope()
      const now = scope.run(() =>
        useProgressClock(
          () => true,
          () => serverTime.value,
        ),
      )!

      // 刚收到的服务端心跳（5 秒前），即使浏览器快 2 分钟也不应误判过期
      const recentHeartbeat = new Date(serverBase - 5_000).toISOString()
      expect(now.value).toBe(serverBase)
      expect(isProgressHeartbeatStale(recentHeartbeat, now.value)).toBe(false)

      // 推进 90 秒后（距离心跳 95 秒）准确判定过期
      vi.advanceTimersByTime(90_000)
      expect(isProgressHeartbeatStale(recentHeartbeat, now.value)).toBe(true)

      // 浏览器慢 2 分钟场景同样准确校准
      vi.setSystemTime(new Date(serverBase - 120_000))
      serverTime.value = '2026-12-03T04:02:00.000Z'
      await nextTick()
      expect(now.value).toBe(Date.parse('2026-12-03T04:02:00.000Z'))
      expect(isProgressHeartbeatStale(recentHeartbeat, now.value)).toBe(true)

      scope.stop()
    } finally {
      vi.useRealTimers()
    }
  })
})
