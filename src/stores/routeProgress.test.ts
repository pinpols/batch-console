import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useRouteProgressStore } from './routeProgress'

describe('routeProgress store', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('快切页（<120ms）不触发进度条显示，避免顶部闪烁', () => {
    const store = useRouteProgressStore()
    store.start()
    vi.advanceTimersByTime(80)
    expect(store.loading).toBe(false)

    store.finish()
    vi.advanceTimersByTime(300)
    expect(store.loading).toBe(false)
  })

  it('慢切页（>=120ms）正常显示并在 finish 后平滑收起', () => {
    const store = useRouteProgressStore()
    store.start()
    vi.advanceTimersByTime(120)
    expect(store.loading).toBe(true)

    store.finish()
    expect(store.loading).toBe(true)
    vi.advanceTimersByTime(180)
    expect(store.loading).toBe(false)
  })
})
