// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick, reactive } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { useTenantStore } from '@/stores/tenant'
import { useSharedAiChatSession } from '@/composables/useAiChatSession'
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

const mockRoute = reactive<{
  name: string
  path: string
  fullPath: string
  query: Record<string, string>
}>({
  name: 'm-jobs',
  path: '/m/jobs',
  fullPath: '/m/jobs',
  query: {},
})

vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
  useRouter: () => ({ push: mocks.routerPush }),
}))

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))

vi.mock('@/api/ai', () => ({
  getAiCapabilities: vi.fn().mockResolvedValue(null),
  deleteAiAttachment: vi.fn(),
  getAiAttachmentByClientId: vi.fn(),
  getAiTurnByClientId: vi.fn(),
  listAiTurns: vi.fn().mockResolvedValue([]),
  uploadAiAttachment: vi.fn(),
}))

vi.mock('@/api/client', () => ({
  get: vi.fn().mockResolvedValue(null),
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
  const originalInnerHeight = window.innerHeight

  beforeEach(() => {
    setupAuthenticatedUser()
    mocks.composerFocus.mockReset()
    mocks.routerPush.mockReset()
    mockRoute.name = 'm-jobs'
    mockRoute.path = '/m/jobs'
    mockRoute.fullPath = '/m/jobs'
    mockRoute.query = {}
    window.history.replaceState(
      { back: '/m/ops/summary', current: '/m/jobs', position: 1 },
      '',
      '/m/jobs',
    )
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 })
  })

  afterEach(() => {
    document.body.innerHTML = ''
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: originalVisualViewport,
    })
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: originalInnerHeight,
    })
    vi.restoreAllMocks()
  })

  it('移动端以原生底部弹窗打开，软键盘压缩 visualViewport 时收敛高度，关闭后清理监听', async () => {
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
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => undefined)

    const wrapper = mount(AiAssistantLauncher, {
      props: { mobile: true },
      global: {
        stubs: {
          Teleport: true,
          ElDrawer: ElDrawerStub,
          AiComposer: AiComposerStub,
          AiMessageContent: true,
          AiWelcomeStarters: true,
          AiFollowUpSuggestions: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.get('.ai-launcher').classes()).toContain('ai-launcher--mobile')
    await wrapper.get('.ai-launcher__button').trigger('click')
    await nextTick()

    const sheet = wrapper.get('.ai-mobile-sheet')
    expect(wrapper.find('.el-drawer-stub').exists()).toBe(false)
    expect(wrapper.find('.ai-mobile-sheet__handle').exists()).toBe(true)
    expect(wrapper.find('.ai-mobile-sheet__icon-btn.is-close').exists()).toBe(true)
    expect(wrapper.find('[aria-label="aiPanel.fullPage"]').exists()).toBe(false)
    expect((window.history.state as Record<string, unknown>)?.__aiMobileSheet).toBeTruthy()
    expect(mocks.composerFocus).not.toHaveBeenCalled()

    // 软键盘抬起导致 visualViewport 收缩时收敛弹窗高度，确保顶部关闭按钮不被顶出视口
    mockViewport.height = 500
    listeners.get('resize')?.forEach((cb) => cb())
    await nextTick()
    expect(sheet.attributes('style')).toContain('height: 500px')

    // 点击关闭按钮收起弹窗、释放历史哨兵并注销 visualViewport 监听
    await wrapper.get('.ai-mobile-sheet__icon-btn.is-close').trigger('click')
    await nextTick()
    expect(wrapper.find('.ai-mobile-sheet').exists()).toBe(false)
    expect(backSpy).toHaveBeenCalledTimes(1)
    expect(mockViewport.removeEventListener).toHaveBeenCalledWith('resize', expect.any(Function))

    wrapper.unmount()
  })

  it('移动端触发系统返回（popstate）与路由切换时自动关闭 AI 弹层，不再悬停卡死', async () => {
    const wrapper = mount(AiAssistantLauncher, {
      props: { mobile: true },
      global: {
        stubs: {
          Teleport: true,
          ElDrawer: ElDrawerStub,
          AiComposer: AiComposerStub,
          AiMessageContent: true,
          AiWelcomeStarters: true,
          AiFollowUpSuggestions: true,
        },
      },
    })
    await flushPromises()

    await wrapper.get('.ai-launcher__button').trigger('click')
    await nextTick()
    expect(wrapper.find('.ai-mobile-sheet').exists()).toBe(true)

    // 模拟系统返回 / 右滑返回弹掉 __aiMobileSheet 哨兵
    window.history.replaceState(
      { back: '/m/ops/summary', current: '/m/jobs', position: 1 },
      '',
      '/m/jobs',
    )
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }))
    await nextTick()
    expect(wrapper.find('.ai-mobile-sheet').exists()).toBe(false)

    // 再次打开后若底层路由发生切换，移动弹层也必须兜底关闭
    await wrapper.get('.ai-launcher__button').trigger('click')
    await nextTick()
    expect(wrapper.find('.ai-mobile-sheet').exists()).toBe(true)

    mockRoute.name = 'm-alerts'
    mockRoute.path = '/m/alerts'
    mockRoute.fullPath = '/m/alerts'
    await nextTick()
    expect(wrapper.find('.ai-mobile-sheet').exists()).toBe(false)

    wrapper.unmount()
  })

  it('移动端点击 + 新建会话后可一键返回上次会话，且顶部按钮触控微移不被拖拽拦截', async () => {
    const wrapper = mount(AiAssistantLauncher, {
      props: { mobile: true },
      global: {
        stubs: {
          Teleport: true,
          ElDrawer: ElDrawerStub,
          AiComposer: AiComposerStub,
          AiMessageContent: true,
          AiWelcomeStarters: true,
          AiFollowUpSuggestions: true,
        },
      },
    })
    await flushPromises()

    const chat = useSharedAiChatSession()
    chat.sessionId.value = 'sess-prev-1'
    chat.messages.value = [
      { id: 'u1', role: 'user', content: '昨天为什么失败？' },
      { id: 'a1', role: 'assistant', content: '已定位到上游文件缺失。', status: 'COMPLETE' },
    ]

    await wrapper.get('.ai-launcher__button').trigger('click')
    await nextTick()

    // 在顶部 + 按钮上轻微滑动不应触发面板拖拽位移
    const newSessionBtn = wrapper.get('[aria-label="aiChat.btnNewSession"]')
    await newSessionBtn.trigger('touchstart', { touches: [{ clientY: 20 }] })
    await wrapper
      .get('.ai-mobile-sheet__drag-zone')
      .trigger('touchmove', { touches: [{ clientY: 36 }] })
    await wrapper.get('.ai-mobile-sheet__drag-zone').trigger('touchend')
    await nextTick()
    expect(wrapper.get('.ai-mobile-sheet').classes()).not.toContain('is-dragging')

    // 点击 + 开启新会话后回到速问卡片，并出现“返回上次会话”按钮
    await newSessionBtn.trigger('click')
    await nextTick()
    expect(chat.messages.value).toHaveLength(0)
    const returnBtn = wrapper.get('[aria-label="aiPanel.returnPreviousSession"]')

    // 点击“返回上次会话”立即恢复刚才的对话内容
    await returnBtn.trigger('click')
    await flushPromises()
    expect(chat.sessionId.value).toBe('sess-prev-1')
    expect(chat.messages.value).toHaveLength(2)
    expect(wrapper.find('[aria-label="aiChat.btnNewSession"]').exists()).toBe(true)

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
    expect(drawer.attributes('data-size')).toBe('min(520px, 92vw)')
    expect(wrapper.find('.ai-drawer-handle').exists()).toBe(false)
    expect(wrapper.find('[aria-label="aiPanel.expandDrawer"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="aiPanel.fullPage"]').exists()).toBe(true)

    // 桌面端点击放大按钮在当前页原位宽屏悬浮，不离开当前页面
    await wrapper.get('[aria-label="aiPanel.expandDrawer"]').trigger('click')
    await nextTick()
    expect(wrapper.get('.el-drawer-stub').attributes('data-size')).toBe('min(960px, 84vw)')
    expect(mocks.routerPush).not.toHaveBeenCalled()
    expect(wrapper.find('[aria-label="aiPanel.restoreDrawer"]').exists()).toBe(true)

    wrapper.findComponent(ElDrawerStub).vm.$emit('opened')
    await nextTick()
    expect(mocks.composerFocus).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })
})
