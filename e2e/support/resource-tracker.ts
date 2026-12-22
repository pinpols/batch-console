import type { Page } from '@playwright/test'

export interface ResourceSnapshot {
  activeIntervals: number
  activeTimeouts: number
  activeWindowListeners: number
  activeDocumentListeners: number
  activeObservers: number
  activeEventSources: number
  activeAnimationFrames: number
  createdEventSources: number
  peakEventSources: number
}

/**
 * 浏览器侧确定性资源计数桩：包裹计时器、事件监听、观察器、EventSource 与 rAF，
 * 用于长稳/泄漏回归断言“资源回到基线”，不依赖单次堆大小判断泄漏。
 */
export async function installResourceTracker(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type ListenerKey = string
    type TrackerState = {
      intervals: Set<number>
      timeouts: Set<number>
      animationFrames: Set<number>
      windowListeners: Map<ListenerKey, Set<unknown>>
      documentListeners: Map<ListenerKey, Set<unknown>>
      observers: Set<unknown>
      eventSources: Set<object>
      createdEventSources: number
      peakEventSources: number
    }
    const state: TrackerState = {
      intervals: new Set(),
      timeouts: new Set(),
      animationFrames: new Set(),
      windowListeners: new Map(),
      documentListeners: new Map(),
      observers: new Set(),
      eventSources: new Set(),
      createdEventSources: 0,
      peakEventSources: 0,
    }

    const captureOf = (options?: boolean | AddEventListenerOptions | EventListenerOptions) =>
      typeof options === 'boolean' ? options : Boolean(options?.capture)

    function listenerMapFor(target: EventTarget): Map<ListenerKey, Set<unknown>> | null {
      if (target === window) return state.windowListeners
      if (target === document) return state.documentListeners
      return null
    }

    const nativeAdd = EventTarget.prototype.addEventListener
    const nativeRemove = EventTarget.prototype.removeEventListener
    EventTarget.prototype.addEventListener = function (
      this: EventTarget,
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | AddEventListenerOptions,
    ) {
      const map = listenerMapFor(this)
      if (map && listener) {
        const key = `${type}:${captureOf(options) ? '1' : '0'}`
        const set = map.get(key) ?? new Set<unknown>()
        set.add(listener)
        map.set(key, set)
      }
      return nativeAdd.call(this, type, listener, options)
    }
    EventTarget.prototype.removeEventListener = function (
      this: EventTarget,
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | EventListenerOptions,
    ) {
      const map = listenerMapFor(this)
      if (map && listener) {
        const key = `${type}:${captureOf(options) ? '1' : '0'}`
        map.get(key)?.delete(listener)
      }
      return nativeRemove.call(this, type, listener, options)
    }

    const nativeSetTimeout = window.setTimeout.bind(window)
    window.setTimeout = function (
      handler: TimerHandler,
      timeout?: number,
      ...args: unknown[]
    ): number {
      let id = 0
      const wrapped =
        typeof handler === 'function'
          ? function (this: unknown, ...callbackArgs: unknown[]) {
              state.timeouts.delete(id)
              return (handler as (...values: unknown[]) => unknown).apply(this, callbackArgs)
            }
          : handler
      id = nativeSetTimeout(wrapped as TimerHandler, timeout, ...args)
      state.timeouts.add(id)
      return id
    } as typeof window.setTimeout
    const nativeClearTimeout = window.clearTimeout.bind(window)
    window.clearTimeout = function (id?: number): void {
      if (typeof id === 'number') state.timeouts.delete(id)
      nativeClearTimeout(id)
    } as typeof window.clearTimeout

    const nativeSetInterval = window.setInterval.bind(window)
    window.setInterval = function (
      handler: TimerHandler,
      timeout?: number,
      ...args: unknown[]
    ): number {
      const id = nativeSetInterval(handler, timeout, ...args)
      state.intervals.add(id)
      return id
    } as typeof window.setInterval
    const nativeClearInterval = window.clearInterval.bind(window)
    window.clearInterval = function (id?: number): void {
      if (typeof id === 'number') state.intervals.delete(id)
      nativeClearInterval(id)
    } as typeof window.clearInterval

    const nativeRaf = window.requestAnimationFrame.bind(window)
    const nativeCancelRaf = window.cancelAnimationFrame.bind(window)
    window.requestAnimationFrame = function (callback: FrameRequestCallback): number {
      let id = 0
      id = nativeRaf((timestamp) => {
        state.animationFrames.delete(id)
        callback(timestamp)
      })
      state.animationFrames.add(id)
      return id
    }
    window.cancelAnimationFrame = function (id: number): void {
      state.animationFrames.delete(id)
      nativeCancelRaf(id)
    }

    function wrapObserver(name: 'ResizeObserver' | 'IntersectionObserver' | 'MutationObserver') {
      const scope = window as unknown as Record<string, unknown>
      const Native = scope[name]
      if (typeof Native !== 'function') return
      const Wrapped = function (this: unknown, ...args: unknown[]) {
        const instance = Reflect.construct(
          Native as new (...values: unknown[]) => { disconnect(): void },
          args,
        ) as { disconnect(): void }
        state.observers.add(instance)
        const disconnect = instance.disconnect.bind(instance)
        instance.disconnect = () => {
          state.observers.delete(instance)
          disconnect()
        }
        return instance
      }
      Wrapped.prototype = (Native as { prototype: object }).prototype
      scope[name] = Wrapped
    }
    wrapObserver('ResizeObserver')
    wrapObserver('IntersectionObserver')
    wrapObserver('MutationObserver')

    const scope = window as unknown as Record<string, unknown>
    const NativeEventSource = window.EventSource
    if (typeof NativeEventSource === 'function') {
      const WrappedEventSource = function (
        this: unknown,
        url: string | URL,
        config?: EventSourceInit,
      ) {
        const instance = new NativeEventSource(url, config)
        state.eventSources.add(instance)
        state.createdEventSources += 1
        state.peakEventSources = Math.max(state.peakEventSources, state.eventSources.size)
        const close = instance.close.bind(instance)
        instance.close = () => {
          state.eventSources.delete(instance)
          close()
        }
        return instance
      }
      WrappedEventSource.prototype = NativeEventSource.prototype
      scope.EventSource = WrappedEventSource
    }

    const countListeners = (map: Map<ListenerKey, Set<unknown>>) =>
      Array.from(map.values()).reduce((total, set) => total + set.size, 0)

    scope.__resourceTracker = {
      snapshot: () => ({
        activeIntervals: state.intervals.size,
        activeTimeouts: state.timeouts.size,
        activeWindowListeners: countListeners(state.windowListeners),
        activeDocumentListeners: countListeners(state.documentListeners),
        activeObservers: state.observers.size,
        activeEventSources: state.eventSources.size,
        activeAnimationFrames: state.animationFrames.size,
        createdEventSources: state.createdEventSources,
        peakEventSources: state.peakEventSources,
      }),
    }
  })
}

export async function readResourceSnapshot(page: Page): Promise<ResourceSnapshot> {
  return page.evaluate(() => {
    const tracker = (
      window as unknown as {
        __resourceTracker?: { snapshot: () => ResourceSnapshot }
      }
    ).__resourceTracker
    if (!tracker) throw new Error('resource tracker not installed')
    return tracker.snapshot()
  })
}
