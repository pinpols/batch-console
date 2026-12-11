// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { useTenantStore } from '@/stores/tenant'
import AiAssistantLauncher from './AiAssistantLauncher.vue'

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    isLoggedIn: true,
    hasCapability: (capability: string) => capability === 'AI_ASSISTANT_USE',
  }),
}))

const mocks = vi.hoisted(() => ({
  composerFocus: vi.fn(),
  routerPush: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'm-jobs', query: {} }),
  useRouter: () => ({ push: mocks.routerPush }),
}))

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

vi.mock('@/api/ai', () => ({
  getAiCapabilities: vi.fn().mockResolvedValue(null),
  deleteAiAttachment: vi.fn(),
  getAiAttachmentByClientId: vi.fn(),
  getAiTurnByClientId: vi.fn(),
  uploadAiAttachment: vi.fn(),
}))

const ElDrawerStub = defineComponent({
  name: 'ElDrawer',
  props: {
    modelValue: Boolean,
    direction: String,
    modal: Boolean,
    showClose: Boolean,
    size: String,
  },
  emits: ['update:modelValue', 'opened', 'closed'],
  setup(props, { slots }) {
    return () =>
      props.modelValue
        ? h(
            'div',
            {
              class: 'el-drawer-stub',
              'data-direction': props.direction,
              'data-modal': String(props.modal),
              'data-show-close': String(props.showClose),
              'data-size': props.size,
            },
            [slots.header?.(), slots.default?.()],
          )
        : null
  },
})

const AiComposerStub = defineComponent({
  name: 'AiComposer',
  setup(_, { expose }) {
    expose({ focus: mocks.composerFocus })
    return () => h('div', { class: 'ai-composer-stub' })
  },
})

function setupAuthenticatedUser() {
  setActivePinia(createPinia())
  useTenantStore().setTenantId('tenant-a')
}

describe('AiAssistantLauncher 移动端 Sheet 交互', () => {
  const originalVisualViewport = window.visualViewport

  beforeEach(() => {
    setupAuthenticatedUser()
    mocks.composerFocus.mockReset()
    mocks.routerPush.mockReset()
  })

  afterEach(() => {
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: originalVisualViewport,
    })
  })

  it('移动端以底部模态圆角抽屉打开，展示拖拽指示条与关闭按钮，且不自动拉起软键盘', async () => {
    const listeners = new Map<string, Set<() => void>>()
    const mockViewport = {
      height: 844,
      addEventListener: vi.fn((event: string, cb: () => void) => {
        if (!listeners.has(event)) listeners.set(event, new Set())
        listeners.get(event)!.add(cb)
      }),
      removeEventListener: vi.fn((event: string, cb: () => void) => {
        listeners.get(event)?.delete(cb)
      }),
    }
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: mockViewport,
    })

    const wrapper = mount(AiAssistantLauncher, {
      props: { mobile: true },
      global: {
        stubs: {
          ElDrawer: ElDrawerStub,
          AiComposer: AiComposerStub,
          AiWelcomeStarters: true,
          AiFollowUpSuggestions: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.get('.ai-launcher').classes()).toContain('ai-launcher--mobile')
    await wrapper.get('.ai-launcher__button').trigger('click')
    await nextTick()

    const drawer = wrapper.get('.el-drawer-stub')
    expect(drawer.attributes('data-direction')).toBe('btt')
    expect(drawer.attributes('data-modal')).toBe('true')
    expect(drawer.attributes('data-show-close')).toBe('false')
    expect(drawer.attributes('data-size')).toBe(`${Math.round(844 * 0.94)}px`)

    // 移动端展示顶部手势条与自定义关闭按钮，不显示桌面全屏跳转按钮
    expect(wrapper.find('.ai-drawer-handle').exists()).toBe(true)
    expect(wrapper.find('.ai-drawer-head__close').exists()).toBe(true)
    expect(wrapper.find('[aria-label="aiPanel.fullPage"]').exists()).toBe(false)

    // 软键盘弹起导致 visualViewport 收缩时同步更新抽屉高度
    mockViewport.height = 500
    listeners.get('resize')?.forEach((cb) => cb())
    await nextTick()
    expect(wrapper.get('.el-drawer-stub').attributes('data-size')).toBe(
      `${Math.round(500 * 0.94)}px`,
    )

    // 打开完成回调在移动端不主动聚焦输入框，避免软键盘遮挡欢迎页
    wrapper.findComponent(ElDrawerStub).vm.$emit('opened')
    await nextTick()
    expect(mocks.composerFocus).not.toHaveBeenCalled()

    // 关闭后注销 visualViewport 监听
    await wrapper.get('.ai-drawer-head__close').trigger('click')
    await nextTick()
    expect(wrapper.find('.el-drawer-stub').exists()).toBe(false)
    expect(mockViewport.removeEventListener).toHaveBeenCalledWith('resize', expect.any(Function))

    wrapper.unmount()
  })

  it('桌面端以右侧抽屉打开，并在打开完成后自动聚焦输入框', async () => {
    const wrapper = mount(AiAssistantLauncher, {
      props: { mobile: false },
      global: {
        stubs: {
          ElDrawer: ElDrawerStub,
          AiComposer: AiComposerStub,
          AiWelcomeStarters: true,
          AiFollowUpSuggestions: true,
        },
      },
    })
    await flushPromises()

    await wrapper.get('.ai-launcher__button').trigger('click')
    await nextTick()

    const drawer = wrapper.get('.el-drawer-stub')
    expect(drawer.attributes('data-direction')).toBe('rtl')
    expect(drawer.attributes('data-modal')).toBe('false')
    expect(drawer.attributes('data-show-close')).toBe('true')
    expect(wrapper.find('.ai-drawer-handle').exists()).toBe(false)
    expect(wrapper.find('[aria-label="aiPanel.fullPage"]').exists()).toBe(true)

    wrapper.findComponent(ElDrawerStub).vm.$emit('opened')
    await nextTick()
    expect(mocks.composerFocus).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })
})
