// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { useAppStore } from '@/stores/app'
import { useDesignerLayout } from './useDesignerLayout'

function mountLayout(initialWidth = 1440) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: initialWidth,
  })
  const selectedElementKey = ref('')
  const onFitViewport = vi.fn()
  let layout!: ReturnType<typeof useDesignerLayout>

  const Host = defineComponent({
    setup() {
      layout = useDesignerLayout({ selectedElementKey, onFitViewport })
      return () => null
    },
  })

  const wrapper = mount(Host)
  return { wrapper, layout, selectedElementKey, onFitViewport }
}

describe('useDesignerLayout', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('默认展开节点库、收起右侧面板，并为 AI 悬浮球预留 72px 右侧避让', () => {
    const { layout, wrapper } = mountLayout(1440)

    expect(layout.paletteCollapsed.value).toBe(false)
    expect(layout.jsonPanelCollapsed.value).toBe(true)
    expect(layout.inspectorVisible.value).toBe(false)
    expect(layout.focusMode.value).toBe(false)
    expect(layout.rightPanelInset.value).toBe('72px')

    wrapper.unmount()
  })

  it('记忆用户手动折叠节点库的偏好并在重新挂载后还原', () => {
    const first = mountLayout(1440)
    first.layout.togglePalette()
    expect(first.layout.paletteCollapsed.value).toBe(true)
    expect(localStorage.getItem(STORAGE_KEYS.designerPaletteCollapsed)).toBe('true')
    first.wrapper.unmount()

    const second = mountLayout(1440)
    expect(second.layout.paletteCollapsed.value).toBe(true)
    second.wrapper.unmount()
  })

  it('宽屏（>=1366px）选中节点时节点库与属性面板共存，窄屏自动互斥', async () => {
    const wide = mountLayout(1440)
    wide.selectedElementKey.value = 'job_a'
    await nextTick()

    expect(wide.layout.inspectorVisible.value).toBe(true)
    expect(wide.layout.paletteCollapsed.value).toBe(false)
    expect(wide.layout.rightPanelInset.value).toBe('354px')
    wide.wrapper.unmount()

    const narrow = mountLayout(1200)
    narrow.selectedElementKey.value = 'job_a'
    await nextTick()

    expect(narrow.layout.inspectorVisible.value).toBe(true)
    expect(narrow.layout.paletteCollapsed.value).toBe(true)

    narrow.layout.togglePalette()
    expect(narrow.layout.paletteCollapsed.value).toBe(false)
    expect(narrow.layout.inspectorVisible.value).toBe(false)
    narrow.wrapper.unmount()
  })

  it('代码面板与属性面板互斥并更新右侧避让宽度', () => {
    const { layout, wrapper } = mountLayout(1440)
    layout.openInspector()
    expect(layout.inspectorVisible.value).toBe(true)
    expect(layout.rightPanelInset.value).toBe('354px')

    layout.toggleJsonPanel()
    expect(layout.jsonPanelCollapsed.value).toBe(false)
    expect(layout.inspectorVisible.value).toBe(false)
    expect(layout.rightPanelInset.value).toBe('474px')

    wrapper.unmount()
  })

  it('专注模式联动全局 app.focusMode、支持双击临时唤起属性面板并在退出/卸载时还原', async () => {
    const appStore = useAppStore()
    const { layout, selectedElementKey, onFitViewport, wrapper } = mountLayout(1440)

    layout.setFocusMode(true)
    await nextTick()

    expect(layout.focusMode.value).toBe(true)
    expect(appStore.focusMode).toBe(true)
    expect(layout.paletteCollapsed.value).toBe(true)
    expect(layout.inspectorVisible.value).toBe(false)
    expect(layout.rightPanelInset.value).toBe('0px')
    expect(onFitViewport).toHaveBeenCalledTimes(1)

    selectedElementKey.value = 'job_1'
    await nextTick()
    expect(layout.inspectorVisible.value).toBe(false)

    layout.openInspectorInFocus()
    expect(layout.inspectorVisible.value).toBe(true)
    expect(layout.rightPanelInset.value).toBe('354px')

    layout.setFocusMode(false)
    await nextTick()
    expect(layout.focusMode.value).toBe(false)
    expect(appStore.focusMode).toBe(false)
    expect(layout.paletteCollapsed.value).toBe(false)
    expect(layout.inspectorVisible.value).toBe(true)

    // 处于专注态卸载时必须自动还原全局 focusMode
    layout.setFocusMode(true)
    expect(appStore.focusMode).toBe(true)
    wrapper.unmount()
    expect(appStore.focusMode).toBe(false)
  })
})
