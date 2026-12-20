// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import { flushPromises, mount, shallowMount } from '@vue/test-utils'
import { useTenantStore } from '@/stores/tenant'
import { useAiAssistantStore } from '@/stores/aiAssistant'
import { useSharedAiChatSession } from '@/composables/useAiChatSession'
import AiAssistantLauncher from './AiAssistantLauncher.vue'
import AiTroubleshootButton from './AiTroubleshootButton.vue'
import AiChat from '@/views/system/AiChat.vue'

const mocks = vi.hoisted(() => ({
  streamAiChat: vi.fn(),
  cancelAiChatStream: vi.fn().mockResolvedValue(undefined),
  listAiTurns: vi.fn().mockResolvedValue([]),
  pageAiConversations: vi.fn().mockResolvedValue({ items: [], hasMore: false, nextCursor: null }),
  routerPush: vi.fn(),
  routerReplace: vi.fn(),
}))

const mockRoute = reactive<{
  name: string
  path: string
  fullPath: string
  params: Record<string, string>
  query: Record<string, string>
}>({
  name: 'batch-day-list',
  path: '/scheduler/batch-days',
  fullPath: '/scheduler/batch-days',
  params: {},
  query: {},
})

vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
  useRouter: () => ({
    push: mocks.routerPush,
    replace: mocks.routerReplace,
  }),
}))

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    isLoggedIn: true,
    userInfo: { username: 'admin', permissions: ['ROLE_ADMIN'] },
    hasCapability: (capability: string) => capability === 'AI_ASSISTANT_USE',
  }),
}))

vi.mock('@/api/aiStream', () => ({
  streamAiChat: mocks.streamAiChat,
  cancelAiChatStream: mocks.cancelAiChatStream,
}))

vi.mock('@/api/ai', () => ({
  deleteAiConversation: vi.fn(),
  pageAiConversations: mocks.pageAiConversations,
  getAiCostSummary: vi.fn().mockResolvedValue(null),
  listAiTurns: mocks.listAiTurns,
  getAiCapabilities: vi.fn().mockResolvedValue(null),
  deleteAiAttachment: vi.fn(),
  getAiAttachmentByClientId: vi.fn(),
  getAiTurnByClientId: vi.fn(),
  uploadAiAttachment: vi.fn(),
}))

vi.mock('@/api/ops', () => ({
  getOpsSummary: vi.fn().mockResolvedValue(null),
}))

vi.mock('@/api/observabilityQueries', () => ({
  queryAiAuditsPage: vi.fn().mockResolvedValue({ items: [], total: 0, hasMore: false }),
}))

vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref(undefined) }),
}))

vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({ canOpenPath: () => true }),
}))

const ElDrawerStub = defineComponent({
  name: 'ElDrawer',
  props: { modelValue: Boolean },
  emits: ['update:modelValue', 'opened', 'closed'],
  setup(props, { slots }) {
    return () =>
      props.modelValue
        ? h('div', { class: 'el-drawer-stub' }, [slots.header?.(), slots.default?.()])
        : null
  },
})

function navigateTo(path: string, name: string) {
  mockRoute.path = path
  mockRoute.fullPath = path
  mockRoute.name = name
}

describe('AiAssistantLauncher ↔ AiChat 跳转续接会话流', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useTenantStore().setTenantId('tenant-a')
    useAiAssistantStore().resetAll()
    mocks.streamAiChat.mockReset()
    mocks.cancelAiChatStream.mockReset().mockResolvedValue(undefined)
    mocks.listAiTurns.mockReset().mockResolvedValue([])
    mocks.pageAiConversations
      .mockReset()
      .mockResolvedValue({ items: [], hasMore: false, nextCursor: null })
    mocks.routerPush.mockReset().mockImplementation((to: string) => {
      if (to === '/system/ai-chat') navigateTo('/system/ai-chat', 'ai-chat')
      return Promise.resolve()
    })
    mocks.routerReplace.mockReset().mockResolvedValue(undefined)
    navigateTo('/scheduler/batch-days', 'batch-day-list')
    mockRoute.query = {}
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('抽屉流式生成中点击「在完整页打开」保持 SSE 不中断，并继续在完整页接收后续输出', async () => {
    let resolveStream!: (res: Record<string, unknown>) => void
    let streamSignal: AbortSignal | undefined
    let onDeltaCb: ((delta: string) => void) | undefined
    mocks.streamAiChat.mockImplementation(
      (_body, callbacks, signal: AbortSignal) =>
        new Promise((resolve) => {
          streamSignal = signal
          onDeltaCb = callbacks.onDelta
          callbacks.onStarted('req-live-1')
          callbacks.onStatus?.({ phase: 'MODEL_GENERATING', step: 'generatingAnswer' })
          resolveStream = resolve
        }),
    )

    const launcher = mount(AiAssistantLauncher, {
      props: { mobile: false },
      global: {
        stubs: {
          ElDrawer: ElDrawerStub,
          AiComposer: true,
          AiMessageContent: true,
          AiWelcomeStarters: true,
          AiFollowUpSuggestions: true,
        },
      },
    })
    await flushPromises()

    await launcher.get('.ai-launcher__button').trigger('click')
    await nextTick()

    const chat = useSharedAiChatSession()
    chat.prompt.value = '梳理批次日异常状态'
    const sendPromise = chat.send('Empty', 'batch-days')
    await nextTick()

    expect(chat.sending.value).toBe(true)
    expect(chat.messages.value).toHaveLength(2)
    expect(chat.messages.value[1].startedAt).toBeTypeOf('number')

    // 点击抽屉右上角「在完整页打开」
    await launcher.get('[aria-label="aiPanel.fullPage"]').trigger('click')
    await nextTick()

    expect(mocks.routerPush).toHaveBeenCalledWith('/system/ai-chat')
    expect(useAiAssistantStore().pendingHandoff?.preserveLiveStream).toBe(true)
    expect(streamSignal?.aborted).toBe(false)
    expect(mocks.cancelAiChatStream).not.toHaveBeenCalled()

    // 挂载完整页 AiChat，不应重置或重拉会话
    const fullPage = shallowMount(AiChat, {
      global: { directives: { 'track-click': () => {} } },
    })
    await flushPromises()

    expect(chat.sending.value).toBe(true)
    expect(chat.messages.value).toHaveLength(2)
    expect(mocks.listAiTurns).not.toHaveBeenCalled()

    // 后续流式事件与完成态继续写入共享会话
    onDeltaCb?.('已排查完成')
    resolveStream({
      requestId: 'req-live-1',
      sessionId: 'sess-handoff-1',
      answer: '已排查完成：一切正常',
      promptDecision: 'APPROVED',
      sources: [],
    })
    expect(await sendPromise).toBe(true)
    await flushPromises()

    expect(chat.sending.value).toBe(false)
    expect(chat.sessionId.value).toBe('sess-handoff-1')
    expect(chat.messages.value[1].content).toBe('已排查完成：一切正常')

    fullPage.unmount()
    launcher.unmount()
  })

  it('抽屉刚生成完（sending=false）点击「在完整页打开」保留实时消息与步骤，不触发重复 listAiTurns', async () => {
    const launcher = mount(AiAssistantLauncher, {
      props: { mobile: false },
      global: {
        stubs: {
          ElDrawer: ElDrawerStub,
          AiComposer: true,
          AiMessageContent: true,
          AiWelcomeStarters: true,
          AiFollowUpSuggestions: true,
        },
      },
    })
    await flushPromises()

    const chat = useSharedAiChatSession()
    chat.sessionId.value = 'sess-done-1'
    chat.messages.value = [
      { id: 'u1', role: 'user', content: '昨天为什么失败？' },
      {
        id: 'a1',
        role: 'assistant',
        content: '上游文件延迟到达。',
        status: 'COMPLETE',
        traceSteps: [{ phase: 'MODEL_GENERATING', step: 'generatingAnswer' }],
      },
    ]

    await launcher.get('.ai-launcher__button').trigger('click')
    await nextTick()
    await launcher.get('[aria-label="aiPanel.fullPage"]').trigger('click')
    await nextTick()

    const fullPage = shallowMount(AiChat, {
      global: { directives: { 'track-click': () => {} } },
    })
    await flushPromises()

    expect(mocks.listAiTurns).not.toHaveBeenCalled()
    expect(chat.messages.value).toHaveLength(2)
    expect(chat.messages.value[1].traceSteps).toHaveLength(1)

    fullPage.unmount()
    launcher.unmount()
  })

  it('离开 /system/ai-chat 到业务页再返回时，后台运行中的完整页流自动恢复不丢失', async () => {
    let resolveStream!: (res: Record<string, unknown>) => void
    let streamSignal: AbortSignal | undefined
    mocks.streamAiChat.mockImplementation(
      (_body, callbacks, signal: AbortSignal) =>
        new Promise((resolve) => {
          streamSignal = signal
          callbacks.onStarted('req-bg-1')
          resolveStream = resolve
        }),
    )

    navigateTo('/system/ai-chat', 'ai-chat')
    const launcher = mount(AiAssistantLauncher, {
      props: { mobile: false },
      global: {
        stubs: {
          ElDrawer: ElDrawerStub,
          AiComposer: true,
          AiMessageContent: true,
          AiWelcomeStarters: true,
          AiFollowUpSuggestions: true,
        },
      },
    })
    await flushPromises()

    const chat = useSharedAiChatSession()
    chat.prompt.value = '排查慢查询'
    const sendPromise = chat.send('Empty')
    await nextTick()
    expect(chat.sending.value).toBe(true)

    // 临时切去业务页查看详情
    navigateTo('/monitor/job-instances', 'job-instance-list')
    await nextTick()
    expect(streamSignal?.aborted).toBe(false)
    expect(chat.backgroundStreams.value).toHaveLength(1)

    // 返回 /system/ai-chat 后自动重新挂载回前台
    navigateTo('/system/ai-chat', 'ai-chat')
    await nextTick()
    expect(chat.sending.value).toBe(true)
    expect(chat.messages.value).toHaveLength(2)
    expect(chat.backgroundStreams.value).toHaveLength(0)

    resolveStream({
      requestId: 'req-bg-1',
      sessionId: 'sess-bg-1',
      answer: '慢查询定位完成',
      promptDecision: 'APPROVED',
      sources: [],
    })
    expect(await sendPromise).toBe(true)
    launcher.unmount()
  })

  it('桌面抽屉打开且流式生成中切换业务页时，保持当前抽屉流不断不清空', async () => {
    let resolveStream!: (res: Record<string, unknown>) => void
    mocks.streamAiChat.mockImplementation(
      (_body, callbacks) =>
        new Promise((resolve) => {
          callbacks.onStarted('req-drawer-nav')
          resolveStream = resolve
        }),
    )

    const launcher = mount(AiAssistantLauncher, {
      props: { mobile: false },
      global: {
        stubs: {
          ElDrawer: ElDrawerStub,
          AiComposer: true,
          AiMessageContent: true,
          AiWelcomeStarters: true,
          AiFollowUpSuggestions: true,
        },
      },
    })
    await flushPromises()

    await launcher.get('.ai-launcher__button').trigger('click')
    await nextTick()

    const chat = useSharedAiChatSession()
    chat.prompt.value = '帮我看下批次日'
    const sendPromise = chat.send('Empty', 'batch-days')
    await nextTick()
    expect(chat.sending.value).toBe(true)

    // 抽屉打开流式输出期间切换业务页，眼前对话保持可见不断流
    navigateTo('/monitor/job-instances', 'job-instance-list')
    await nextTick()
    expect(chat.sending.value).toBe(true)
    expect(chat.messages.value).toHaveLength(2)

    resolveStream({
      requestId: 'req-drawer-nav',
      sessionId: 'sess-drawer-nav',
      answer: '已整理完成',
      promptDecision: 'APPROVED',
      sources: [],
    })
    expect(await sendPromise).toBe(true)
    launcher.unmount()
  })

  it('KeepAlive 缓存中的 AiChat 未激活时不提前吞掉 pendingHandoff', async () => {
    // 先挂载过一次 AiChat（模拟 KeepAlive 存活实例）
    navigateTo('/system/ai-chat', 'ai-chat')
    const fullPage = shallowMount(AiChat, {
      global: { directives: { 'track-click': () => {} } },
    })
    await flushPromises()

    // 切去业务页并在抽屉里触发交接
    navigateTo('/scheduler/batch-days', 'batch-day-list')
    await nextTick()

    const store = useAiAssistantStore()
    store.handoffToFullPage({
      sessionId: 'sess-cached-1',
      prompt: '',
      sourcePath: '/scheduler/batch-days',
      sourceLabel: '批次日管理',
      preserveLiveStream: true,
    })
    await nextTick()

    // 路由尚未切回 /system/ai-chat，pendingHandoff 必须原样保留等待激活后消费
    expect(store.pendingHandoff).not.toBeNull()
    expect(store.pendingHandoff?.preserveLiveStream).toBe(true)

    fullPage.unmount()
  })

  it('业务页点击 AiTroubleshootButton（icon 形态）应打开桌面抽屉并预填提问词', async () => {
    const launcher = mount(AiAssistantLauncher, {
      props: { mobile: false },
      global: {
        stubs: {
          ElDrawer: ElDrawerStub,
          AiComposer: true,
          AiMessageContent: true,
          AiWelcomeStarters: true,
          AiFollowUpSuggestions: true,
        },
      },
    })
    const btn = mount(AiTroubleshootButton, {
      props: {
        variant: 'icon',
        size: 'small',
        label: 'WORKFLOW_DEFINITION_INVALID',
        prompt: '排查这条告警',
      },
    })
    await flushPromises()

    expect(launcher.find('.el-drawer-stub').exists()).toBe(false)
    const seqBefore = useAiAssistantStore().requestSeq
    await btn.find('button').trigger('click')
    await flushPromises()
    await nextTick()

    expect(useAiAssistantStore().requestSeq).toBe(seqBefore + 1)
    expect(useSharedAiChatSession().prompt.value).toBe('排查这条告警')
    expect(launcher.classes()).toContain('ai-launcher--open')
  })
})
