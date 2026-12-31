// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRefreshSpin } from './useRefreshSpin'

describe('useRefreshSpin', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('极速刷新（20ms 返回）也保持至少一整圈视觉旋转且不阻塞业务状态', async () => {
    vi.useFakeTimers()
    const busy = ref(false)
    let api!: ReturnType<typeof useRefreshSpin>

    const Host = defineComponent({
      setup() {
        api = useRefreshSpin(() => busy.value, 460)
        return () => null
      },
    })
    const wrapper = mount(Host)

    expect(api.spinning.value).toBe(false)
    api.triggerSpin()
    busy.value = true
    await wrapper.vm.$nextTick()
    expect(api.spinning.value).toBe(true)

    // 后端 20ms 返回，业务 busy 立即结束，但视觉旋转继续跑完一整圈
    vi.advanceTimersByTime(20)
    busy.value = false
    await wrapper.vm.$nextTick()
    expect(api.spinning.value).toBe(true)

    vi.advanceTimersByTime(440)
    expect(api.spinning.value).toBe(false)
    wrapper.unmount()
  })

  it('慢请求超过最小时长时，持续旋转直到请求结束', async () => {
    vi.useFakeTimers()
    const busy = ref(false)
    let api!: ReturnType<typeof useRefreshSpin>

    const Host = defineComponent({
      setup() {
        api = useRefreshSpin(() => busy.value, 460)
        return () => null
      },
    })
    const wrapper = mount(Host)

    busy.value = true
    await wrapper.vm.$nextTick()
    expect(api.spinning.value).toBe(true)

    vi.advanceTimersByTime(600)
    expect(api.spinning.value).toBe(true)

    busy.value = false
    await wrapper.vm.$nextTick()
    expect(api.spinning.value).toBe(false)
    wrapper.unmount()
  })
})
