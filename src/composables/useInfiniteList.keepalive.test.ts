// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, KeepAlive, nextTick, onMounted, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useInfiniteList } from './useInfiniteList'

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = []
  callback: IntersectionObserverCallback
  observed: Element[] = []
  disconnectCount = 0
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback
    FakeIntersectionObserver.instances.push(this)
  }
  observe(el: Element) {
    this.observed.push(el)
  }
  unobserve() {}
  disconnect() {
    this.disconnectCount += 1
  }
  takeRecords() {
    return []
  }
  trigger() {
    this.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    )
  }
}

describe('useInfiniteList 在 KeepAlive 缓存页中的观察器', () => {
  beforeEach(() => {
    FakeIntersectionObserver.instances = []
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('失活断开观察器且不再触发加载，切回恢复观察且不重复请求', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce({ rows: ['a'], total: 6 })
      .mockResolvedValueOnce({ rows: ['b'], total: 6 })
      .mockResolvedValueOnce({ rows: ['c'], total: 6 })
    const ChildList = defineComponent({
      name: 'InfiniteListChild',
      setup() {
        const list = useInfiniteList<string>({ fetchPage, pageSize: 1 })
        const sentinel = ref<HTMLElement | null>(null)
        onMounted(() => list.attach(sentinel.value))
        return () => h('div', { ref: sentinel, 'data-rows': list.rows.value.join(',') })
      },
    })
    const ChildOther = defineComponent({
      name: 'InfiniteListOther',
      setup() {
        return () => h('div', 'other')
      },
    })
    const Parent = defineComponent({
      props: { showList: { type: Boolean, default: true } },
      setup(props) {
        return () =>
          h(KeepAlive, null, {
            default: () => (props.showList ? h(ChildList) : h(ChildOther)),
          })
      },
    })
    const wrapper = mount(Parent, { props: { showList: true } })
    try {
      await nextTick()
      await Promise.resolve()
      await Promise.resolve()
      expect(fetchPage).toHaveBeenCalledTimes(1)
      const firstObserver = FakeIntersectionObserver.instances[0]
      expect(firstObserver).toBeDefined()
      firstObserver.trigger()
      await Promise.resolve()
      await Promise.resolve()
      expect(fetchPage).toHaveBeenCalledTimes(2)

      await wrapper.setProps({ showList: false })
      await nextTick()
      expect(firstObserver.disconnectCount).toBeGreaterThan(0)
      firstObserver.trigger()
      await Promise.resolve()
      await Promise.resolve()
      expect(fetchPage).toHaveBeenCalledTimes(2)

      await wrapper.setProps({ showList: true })
      await nextTick()
      expect(FakeIntersectionObserver.instances).toHaveLength(2)
      expect(FakeIntersectionObserver.instances[1].observed.length).toBe(1)
      expect(fetchPage).toHaveBeenCalledTimes(2)
      FakeIntersectionObserver.instances[1].trigger()
      await Promise.resolve()
      await Promise.resolve()
      expect(fetchPage).toHaveBeenCalledTimes(3)
    } finally {
      wrapper.unmount()
    }
  })
})
