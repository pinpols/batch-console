// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, KeepAlive, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { useAutoRefresh } from './useAutoRefresh'

describe('useAutoRefresh 在 KeepAlive 缓存页中的生命周期', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('失活停止计时器，切回不立即刷新且无重复计时器', async () => {
    const refresh = vi.fn()
    const ChildAuto = defineComponent({
      name: 'AutoRefreshChild',
      setup() {
        useAutoRefresh(refresh, 1000)
        return () => h('div', 'auto')
      },
    })
    const ChildOther = defineComponent({
      name: 'OtherChild',
      setup() {
        return () => h('div', 'other')
      },
    })
    const Parent = defineComponent({
      props: { showAuto: { type: Boolean, default: true } },
      setup(props) {
        return () =>
          h(KeepAlive, null, {
            default: () => (props.showAuto ? h(ChildAuto) : h(ChildOther)),
          })
      },
    })
    const wrapper = mount(Parent, { props: { showAuto: true } })
    try {
      await nextTick()
      vi.advanceTimersByTime(1000)
      expect(refresh).toHaveBeenCalledTimes(1)

      await wrapper.setProps({ showAuto: false })
      await nextTick()
      vi.advanceTimersByTime(35_000)
      expect(refresh).toHaveBeenCalledTimes(1)

      await wrapper.setProps({ showAuto: true })
      await nextTick()
      expect(refresh).toHaveBeenCalledTimes(1)
      vi.advanceTimersByTime(1000)
      expect(refresh).toHaveBeenCalledTimes(2)

      await wrapper.setProps({ showAuto: false })
      await nextTick()
      await wrapper.setProps({ showAuto: true })
      await nextTick()
      vi.advanceTimersByTime(1000)
      expect(refresh).toHaveBeenCalledTimes(3)
    } finally {
      wrapper.unmount()
    }
    vi.advanceTimersByTime(5000)
    expect(refresh).toHaveBeenCalledTimes(3)
  })

  it('失活页面不因文档恢复可见而启动刷新', async () => {
    let hidden = false
    const hiddenSpy = vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
    const refresh = vi.fn()
    const ChildAuto = defineComponent({
      name: 'AutoRefreshChild',
      setup() {
        useAutoRefresh(refresh, 1000)
        return () => h('div', 'auto')
      },
    })
    const ChildOther = defineComponent({
      name: 'OtherChild',
      setup() {
        return () => h('div', 'other')
      },
    })
    const Parent = defineComponent({
      props: { showAuto: { type: Boolean, default: true } },
      setup(props) {
        return () =>
          h(KeepAlive, null, {
            default: () => (props.showAuto ? h(ChildAuto) : h(ChildOther)),
          })
      },
    })
    const wrapper = mount(Parent, { props: { showAuto: true } })
    try {
      await wrapper.setProps({ showAuto: false })
      await nextTick()
      hidden = true
      document.dispatchEvent(new Event('visibilitychange'))
      hidden = false
      document.dispatchEvent(new Event('visibilitychange'))
      vi.advanceTimersByTime(3000)
      expect(refresh).not.toHaveBeenCalled()

      await wrapper.setProps({ showAuto: true })
      await nextTick()
      expect(refresh).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1000)
      expect(refresh).toHaveBeenCalledTimes(1)
    } finally {
      wrapper.unmount()
      hiddenSpy.mockRestore()
    }
  })
})
