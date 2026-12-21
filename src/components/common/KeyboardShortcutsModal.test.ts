// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import KeyboardShortcutsModal from './KeyboardShortcutsModal.vue'
import {
  setHoldPeekEnabled,
  setSingleCharShortcutsEnabled,
} from '@/composables/keyboardPreferences'

const state = vi.hoisted(() => ({
  route: { name: 'job-instances', path: '/monitor/job-instances' } as {
    name: string
    path: string
  },
}))
vi.mock('vue-router', () => ({ useRoute: () => state.route }))
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/stores/app', () => ({
  useAppStore: () => ({ focusMode: false }),
}))

function mountModal() {
  return mount(KeyboardShortcutsModal, {
    props: { modelValue: true },
    global: {
      stubs: {
        ElDialog: { template: '<div><slot name="header"/><slot/><slot name="footer"/></div>' },
      },
    },
  })
}

describe('KeyboardShortcutsModal 声明驱动渲染', () => {
  beforeEach(() => {
    state.route = reactive({ name: 'job-instances', path: '/monitor/job-instances' })
    setSingleCharShortcutsEnabled(true)
    setHoldPeekEnabled(true)
  })

  it('K06 仅展示当前页面可用动作，设计器与 AI 分组按路由切换', async () => {
    const wrapper = mountModal()
    expect(wrapper.text()).toContain('shortcuts.groupGlobal')
    expect(wrapper.text()).toContain('shortcuts.groupPages')
    expect(wrapper.text()).toContain('shortcuts.toggleTheme')
    expect(wrapper.text()).toContain('shortcuts.refreshPage')
    expect(wrapper.text()).not.toContain('shortcuts.groupDesigner')
    expect(wrapper.text()).not.toContain('shortcuts.designerSave')

    state.route.name = 'workflow-designer'
    state.route.path = '/workflow/designer'
    await nextTick()
    expect(wrapper.text()).toContain('shortcuts.groupDesigner')
    expect(wrapper.text()).toContain('shortcuts.designerSave')
    expect(wrapper.text()).not.toContain('shortcuts.refreshPage')
    wrapper.unmount()
  })

  it('K06 关闭单字符键或长按 Alt 提示后对应条目从速查中移除', async () => {
    setSingleCharShortcutsEnabled(false)
    const wrapper = mountModal()
    expect(wrapper.text()).not.toContain('shortcuts.refreshPage')
    expect(wrapper.text()).not.toContain('shortcuts.openCheatSheet')
    expect(wrapper.text()).toContain('shortcuts.commandPalette')

    setSingleCharShortcutsEnabled(true)
    setHoldPeekEnabled(false)
    await nextTick()
    expect(wrapper.text()).toContain('shortcuts.refreshPage')
    expect(wrapper.text()).not.toContain('shortcuts.holdPeek')
    wrapper.unmount()
  })
})
