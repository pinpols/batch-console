// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { KeepAlive, defineComponent, h, nextTick, reactive, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { useTenantStore } from '@/stores/tenant'
import { useAiAssistantStore } from '@/stores/aiAssistant'
import { useAiChatSession } from './useAiChatSession'
import {
  AI_FULL_PAGE_PATH,
  shouldKeepLiveAiHandoff,
  useAiFullPageHandoffReceiver,
  useAiPageSessionBridge,
} from './useAiSessionHandoff'

vi.mock('@/api/aiStream', () => ({
  streamAiChat: vi.fn(),
  cancelAiChatStream: vi.fn().mockResolvedValue(undefined),
}))

describe('useAiSessionHandoff', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useTenantStore().setTenantId('ta')
    useAiAssistantStore().resetAll()
  })

  it('shouldKeepLiveAiHandoff 在保活标记、流式进行中或同会话活跃消息时返回 true', () => {
    expect(
      shouldKeepLiveAiHandoff(
        { preserveLiveStream: true, sessionId: 's1' },
        { sending: false, sessionId: '', messageCount: 0 },
      ),
    ).toBe(true)
    expect(shouldKeepLiveAiHandoff(null, { sending: true, sessionId: '', messageCount: 0 })).toBe(
      true,
    )
    expect(
      shouldKeepLiveAiHandoff(
        { sessionId: 's1', preserveLiveStream: false },
        { sending: false, sessionId: 's1', messageCount: 2 },
      ),
    ).toBe(true)
    expect(
      shouldKeepLiveAiHandoff(
        { sessionId: 's2', preserveLiveStream: false },
        { sending: false, sessionId: 's1', messageCount: 2 },
      ),
    ).toBe(false)
    expect(shouldKeepLiveAiHandoff(null, { sending: false, sessionId: '', messageCount: 0 })).toBe(
      false,
    )
  })

  it('handoffToFullPage 写入 preserveLiveStream 并清理源页旧快照，切到完整页保持实时消息不清空', () => {
    const chat = useAiChatSession()
    const route = reactive({ path: '/scheduler/batch-days', fullPath: '/scheduler/batch-days' })
    const push = vi.fn()
    const bridge = useAiPageSessionBridge({ chat, route, router: { push } })

    chat.sessionId.value = 'sess-1'
    chat.messages.value = [
      { id: 'u1', role: 'user', content: '问题' },
      { id: 'a1', role: 'assistant', content: '回答', status: 'COMPLETE' },
    ]

    bridge.handoffToFullPage({
      reference: { pageType: 'batch-days', label: '批次日管理' },
      sourcePath: '/scheduler/batch-days',
      sourceLabel: '批次日管理',
    })

    expect(push).toHaveBeenCalledWith(AI_FULL_PAGE_PATH)
    expect(useAiAssistantStore().pendingHandoff?.preserveLiveStream).toBe(true)

    const onEnterFullPage = vi.fn()
    bridge.handleRouteChange(AI_FULL_PAGE_PATH, {
      onEnterFullPage,
      onBeforePageSwitch: vi.fn(),
      onPageSwitched: vi.fn(),
      shouldKeepOpenDesktopStream: () => false,
      onIdleSamePage: vi.fn(),
    })

    expect(onEnterFullPage).toHaveBeenCalledTimes(1)
    expect(chat.messages.value).toHaveLength(2)
    expect(chat.sessionId.value).toBe('sess-1')
  })

  it('离开 /system/ai-chat 到业务页再普通返回时自动恢复完整页会话快照', () => {
    const chat = useAiChatSession()
    const route = reactive({ path: AI_FULL_PAGE_PATH, fullPath: AI_FULL_PAGE_PATH })
    const bridge = useAiPageSessionBridge({ chat, route, router: { push: vi.fn() } })

    chat.sessionId.value = 'sess-full-1'
    chat.messages.value = [
      { id: 'u1', role: 'user', content: '排查作业' },
      { id: 'a1', role: 'assistant', content: '已完成排查', status: 'COMPLETE' },
    ]

    const noopHooks = {
      onEnterFullPage: vi.fn(),
      onBeforePageSwitch: vi.fn(),
      onPageSwitched: vi.fn(),
      shouldKeepOpenDesktopStream: () => false,
      onIdleSamePage: vi.fn(),
    }

    bridge.handleRouteChange('/monitor/job-instances', noopHooks)
    expect(chat.messages.value).toHaveLength(0)

    bridge.handleRouteChange(AI_FULL_PAGE_PATH, noopHooks)
    expect(chat.sessionId.value).toBe('sess-full-1')
    expect(chat.messages.value).toHaveLength(2)
  })

  it('二次进入 /system/ai-chat?session=sess-B 时清理旧完整页快照，不恢复旧会话 A', () => {
    const chat = useAiChatSession()
    const route = reactive<{ path: string; fullPath: string; query: Record<string, string> }>({
      path: AI_FULL_PAGE_PATH,
      fullPath: `${AI_FULL_PAGE_PATH}?session=sess-A`,
      query: { session: 'sess-A' },
    })
    const bridge = useAiPageSessionBridge({ chat, route, router: { push: vi.fn() } })

    chat.sessionId.value = 'sess-A'
    chat.messages.value = [
      { id: 'u1', role: 'user', content: '旧问题' },
      { id: 'a1', role: 'assistant', content: '旧回答', status: 'COMPLETE' },
    ]

    const noopHooks = {
      onEnterFullPage: vi.fn(),
      onBeforePageSwitch: vi.fn(),
      onPageSwitched: vi.fn(),
      shouldKeepOpenDesktopStream: () => false,
      onIdleSamePage: vi.fn(),
    }

    route.path = '/monitor/job-instances'
    route.fullPath = '/monitor/job-instances'
    route.query = {}
    bridge.handleRouteChange('/monitor/job-instances', noopHooks)
    expect(chat.messages.value).toHaveLength(0)

    route.path = AI_FULL_PAGE_PATH
    route.fullPath = `${AI_FULL_PAGE_PATH}?session=sess-B`
    route.query = { session: 'sess-B' }
    bridge.handleRouteChange(AI_FULL_PAGE_PATH, noopHooks)

    expect(chat.sessionId.value).toBe('')
    expect(chat.messages.value).toHaveLength(0)
  })

  it('KeepAlive 二次激活携带新 ?session= 时优先打开目标会话且不覆盖 URL，激活态切换 query.session 亦自动切换', async () => {
    const chat = useAiChatSession()
    const route = reactive<{ path: string; query: Record<string, string> }>({
      path: AI_FULL_PAGE_PATH,
      query: { session: 'sess-A' },
    })
    const replace = vi.fn()
    const openConversation = vi.fn(async (id: string) => {
      chat.sessionId.value = id
    })
    const onActivatedReload = vi.fn()

    const FullPageStub = defineComponent({
      name: 'FullPageStub',
      setup() {
        useAiFullPageHandoffReceiver({
          chat,
          route,
          router: { replace },
          linkedReference: ref(null),
          handoffSourcePath: ref(undefined),
          handoffSourceLabel: ref(undefined),
          diagnosisCardOpen: ref(false),
          followChat: vi.fn(),
          openConversation,
          onActivatedReload,
        })
        return () => h('div', { 'data-testid': 'ai-full-page' })
      },
    })
    const OtherPageStub = defineComponent({
      name: 'OtherPageStub',
      setup() {
        return () => h('div', { 'data-testid': 'other-page' })
      },
    })

    const showFull = ref(true)
    const Host = defineComponent({
      setup() {
        return () =>
          h(KeepAlive, null, { default: () => h(showFull.value ? FullPageStub : OtherPageStub) })
      },
    })

    const wrapper = mount(Host)
    chat.sessionId.value = 'sess-A'
    await nextTick()
    replace.mockClear()
    openConversation.mockClear()

    // 1. 离开完整页（KeepAlive 停用）
    route.path = '/monitor/job-instances'
    route.query = {}
    showFull.value = false
    await nextTick()

    // 停用态下旧会话若被桥接器清空，不应触发 router.replace
    chat.sessionId.value = ''
    await nextTick()
    expect(replace).not.toHaveBeenCalled()

    // 2. 二次进入完整页并携带 ?session=sess-B
    route.path = AI_FULL_PAGE_PATH
    route.query = { session: 'sess-B' }
    showFull.value = true
    await flushPromises()

    expect(openConversation).toHaveBeenCalledWith('sess-B')
    expect(replace).not.toHaveBeenCalled()
    expect(chat.sessionId.value).toBe('sess-B')

    // 3. 在激活态下直接变更 route.query.session 为 sess-C
    openConversation.mockClear()
    route.query = { session: 'sess-C' }
    await flushPromises()

    expect(openConversation).toHaveBeenCalledWith('sess-C')
    expect(chat.sessionId.value).toBe('sess-C')
    wrapper.unmount()
  })
})
