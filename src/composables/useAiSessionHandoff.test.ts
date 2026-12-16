// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import { useTenantStore } from '@/stores/tenant'
import { useAiAssistantStore } from '@/stores/aiAssistant'
import { useAiChatSession } from './useAiChatSession'
import {
  AI_FULL_PAGE_PATH,
  shouldKeepLiveAiHandoff,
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
})
