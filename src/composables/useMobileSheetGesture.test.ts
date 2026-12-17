// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'
import { useMobileSheetGesture } from './useMobileSheetGesture'

function touchEvent(clientY: number, target?: HTMLElement): TouchEvent {
  return {
    target: target ?? document.createElement('div'),
    touches: [{ clientY }],
    preventDefault: () => {},
  } as unknown as TouchEvent
}

describe('useMobileSheetGesture', () => {
  it('handles expand, restore, swipe-to-close, viewport cap, and history cleanup', async () => {
    const open = ref(false)
    const vvh = ref<number | null>(500)
    const gesture = useMobileSheetGesture({
      mobile: () => true,
      open,
      visualViewportHeight: vvh,
    })

    open.value = true
    await nextTick()

    // 上滑展开全屏
    gesture.onMobileSheetTouchStart(touchEvent(300))
    gesture.onMobileSheetTouchMove(touchEvent(250))
    expect(gesture.mobileSheetStyle.value?.transform).toContain('translateY')
    gesture.onMobileSheetTouchEnd()
    expect(gesture.mobileFullscreen.value).toBe(true)

    // 小幅下滑恢复标准高度
    gesture.onMobileSheetTouchStart(touchEvent(100))
    gesture.onMobileSheetTouchMove(touchEvent(160))
    gesture.onMobileSheetTouchEnd()
    expect(gesture.mobileFullscreen.value).toBe(false)

    // 大幅下滑关闭抽屉
    gesture.onMobileSheetTouchStart(touchEvent(100))
    gesture.onMobileSheetTouchMove(touchEvent(200))
    gesture.onMobileSheetTouchEnd()
    expect(open.value).toBe(false)

    open.value = true
    await nextTick()
    gesture.closeOnRouteSwitch()
    expect(open.value).toBe(false)

    open.value = true
    await nextTick()
    await gesture.closeAndPopForNavigation()
    expect(open.value).toBe(false)
    gesture.cleanupMobileSheetHistory()
  })
})
