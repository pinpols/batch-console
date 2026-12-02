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
})
