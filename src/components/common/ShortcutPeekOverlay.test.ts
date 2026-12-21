// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ShortcutPeekOverlay from './ShortcutPeekOverlay.vue'
import {
  setHoldPeekEnabled,
  setSingleCharShortcutsEnabled,
} from '@/composables/keyboardPreferences'

const state = vi.hoisted(() => ({
  route: { name: 'job-instances', path: '/monitor/job-instances' } as {
    name: string
    path: string
  },
  push: vi.fn(),
}))
vi.mock('vue-router', () => ({
  useRoute: () => state.route,
  useRouter: () => ({ push: state.push }),
}))
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/stores/app', () => ({
  useAppStore: () => ({ focusMode: false }),
}))
vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({ canOpenPath: () => true }),
}))

describe('ShortcutPeekOverlay 长按透视', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    document.body.innerHTML = ''
    state.route = reactive({ name: 'job-instances', path: '/monitor/job-instances' })
    state.push.mockReset()
    setHoldPeekEnabled(true)
    setSingleCharShortcutsEnabled(true)
  })
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
    setHoldPeekEnabled(true)
    setSingleCharShortcutsEnabled(true)
  })

  it('K06 长按 Alt 显示当前可用动作，关闭偏好后不再弹出', async () => {
    const wrapper = mount(ShortcutPeekOverlay, { global: { stubs: { Teleport: true } } })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', bubbles: true }))
    await vi.advanceTimersByTimeAsync(500)
    await nextTick()
    expect(wrapper.text()).toContain('shortcuts.navigateTableRow')
    expect(wrapper.text()).toContain('shortcuts.openCheatSheet')
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', bubbles: true }))
    await nextTick()
    expect(wrapper.find('.shortcut-peek-hud').exists()).toBe(false)

    setHoldPeekEnabled(false)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', bubbles: true }))
    await vi.advanceTimersByTimeAsync(500)
    await nextTick()
    expect(wrapper.find('.shortcut-peek-hud').exists()).toBe(false)
    wrapper.unmount()
  })

  it('K06 顶栏弹窗打开时底部速查只保留当前仍可用的全局动作', async () => {
    document.body.innerHTML = `
      <div class="el-overlay"><div class="el-dialog">modal</div></div>
    `
    const rects = [new DOMRect(0, 0, 320, 180)] as unknown as DOMRectList
    vi.spyOn(document.querySelector<HTMLElement>('.el-dialog')!, 'getClientRects').mockReturnValue(
      rects,
    )
    const wrapper = mount(ShortcutPeekOverlay, { global: { stubs: { Teleport: true } } })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', bubbles: true }))
    await vi.advanceTimersByTimeAsync(500)
    await nextTick()
    expect(wrapper.text()).toContain('shortcuts.commandPalette')
    expect(wrapper.text()).toContain('shortcuts.openCheatSheet')
    expect(wrapper.text()).not.toContain('shortcuts.navigateTableRow')
    expect(wrapper.text()).not.toContain('shortcuts.resetFilters')
    wrapper.unmount()
  })

  it('K06 关闭单字符键后隐藏对应透视提示并禁用 G 连续导航', async () => {
    setSingleCharShortcutsEnabled(false)
    const wrapper = mount(ShortcutPeekOverlay, { global: { stubs: { Teleport: true } } })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', bubbles: true }))
    await vi.advanceTimersByTimeAsync(500)
    await nextTick()
    expect(wrapper.text()).toContain('shortcuts.navigateTableRow')
    expect(wrapper.text()).not.toContain('shortcuts.openCheatSheet')
    expect(wrapper.text()).not.toContain('shortcuts.resetFilters')
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', bubbles: true }))

    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'g', bubbles: true, cancelable: true }),
    )
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'h', bubbles: true, cancelable: true }),
    )
    expect(state.push).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
