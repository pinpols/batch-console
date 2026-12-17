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

    // Swipe up to expand fullscreen
    gesture.onMobileSheetTouchStart(touchEvent(300))
    gesture.onMobileSheetTouchMove(touchEvent(250))
    expect(gesture.mobileSheetStyle.value?.transform).toContain('translateY')
    gesture.onMobileSheetTouchEnd()
    expect(gesture.mobileFullscreen.value).toBe(true)

    // Swipe down slightly to restore normal height
    gesture.onMobileSheetTouchStart(touchEvent(100))
    gesture.onMobileSheetTouchMove(touchEvent(160))
    gesture.onMobileSheetTouchEnd()
    expect(gesture.mobileFullscreen.value).toBe(false)

    // Swipe down far to close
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
