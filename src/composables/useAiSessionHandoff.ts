import { nextTick, onActivated, onDeactivated, watch, type Ref } from 'vue'
import type { RouteLocationNormalizedLoaded, Router } from 'vue-router'
import {
  useAiAssistantStore,
  type AiFullPageHandoff,
  type AiObjectReference,
} from '@/stores/aiAssistant'
import type { AiChatMessage, AiChatSession } from '@/composables/useAiChatSession'

export const AI_FULL_PAGE_PATH = '/system/ai-chat'

function readRouteQuerySessionId(
  query: RouteLocationNormalizedLoaded['query'] | undefined,
  fullPath?: string,
): string {
  const raw = query?.session
  if (typeof raw === 'string') return raw.trim()
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0].trim()
  if (fullPath) {
    const queryIdx = fullPath.indexOf('?')
    if (queryIdx >= 0) {
      const params = new URLSearchParams(fullPath.slice(queryIdx + 1))
      return params.get('session')?.trim() ?? ''
    }
  }
  return ''
}

export interface AiPageSessionSnapshot {
  sessionId: string
  messages: AiChatMessage[]
  prompt: string
  streamKey?: string
}

/**
 * 统一判定完整页在交接或挂载时是否应保留当前共享会话流：
 * 只要交接明确声明保活、当前正在流式生成，或前台已持有同会话活跃消息，即跳过重置与重复拉取。
 */
export function shouldKeepLiveAiHandoff(
  handoff: Pick<AiFullPageHandoff, 'sessionId' | 'preserveLiveStream'> | null | undefined,
  state: { sending: boolean; sessionId: string; messageCount: number },
): boolean {
  if (handoff?.preserveLiveStream || state.sending) return true
  if (state.messageCount <= 0) return false
  return !handoff?.sessionId || handoff.sessionId === state.sessionId
}

/**
 * 抽屉侧跨路由会话保活与交接桥接器：
 * - 按路由维护页面会话快照（包含 `/system/ai-chat`），离开后自动托管后台流，返回时无缝重挂；
 * - 抽屉点击「在完整页打开」时清理旧快照并打交接标，确保实时 SSE 流平滑交给完整页不中断；
 * - 桌面抽屉打开且流式输出期间切换业务页，保持眼前实时流不断不清空。
 */
export function useAiPageSessionBridge(options: {
  chat: AiChatSession
  route: Pick<RouteLocationNormalizedLoaded, 'path' | 'fullPath'> & {
    query?: RouteLocationNormalizedLoaded['query']
  }
  router: Pick<Router, 'push'>
}) {
  const { chat, route, router } = options
  const aiAssistantStore = useAiAssistantStore()
  const pageSessions = new Map<string, AiPageSessionSnapshot>()
  let activePageSessionKey = route.path
  let handingOffToFullPage = false

  function captureSessionSnapshot(): AiPageSessionSnapshot {
    const detachedKey = chat.sending.value ? chat.detachActiveStream() : null
    const bgJob = detachedKey
      ? chat.backgroundStreams.value.find((job) => job.key === detachedKey)
      : chat.backgroundStreams.value.find(
          (job) =>
            (Boolean(chat.sessionId.value) && job.sessionId === chat.sessionId.value) ||
            job.messages === chat.messages.value,
        )
    return {
      sessionId: chat.sessionId.value,
      messages: [...chat.messages.value],
      prompt: chat.prompt.value,
      streamKey: detachedKey ?? bgJob?.key,
    }
  }

  function snapshotPageSession(pageKey: string) {
    if (!pageKey) return
    const snapshot = captureSessionSnapshot()
    if (!snapshot.messages.length && !snapshot.prompt.trim() && !snapshot.streamKey) {
      pageSessions.delete(pageKey)
      return
    }
    pageSessions.set(pageKey, snapshot)
  }

  function restorePageSession(pageKey: string) {
    const saved = pageSessions.get(pageKey)
    if (!saved) {
      chat.reset(false)
      chat.sessionId.value = ''
      chat.messages.value = []
      chat.prompt.value = ''
      return
    }
    const reattachTarget = saved.streamKey || saved.sessionId
    if (reattachTarget && chat.attachBackgroundStream(reattachTarget)) {
      if (saved.prompt) chat.prompt.value = saved.prompt
      return
    }
    chat.reset(false)
    chat.sessionId.value = saved.sessionId
    chat.messages.value = [...saved.messages]
    chat.prompt.value = saved.prompt
  }

  function clearCurrentPageSession() {
    pageSessions.delete(activePageSessionKey)
  }

  function resetAllPageSessions(currentPath: string) {
    pageSessions.clear()
    activePageSessionKey = currentPath
    handingOffToFullPage = false
  }

  function handoffToFullPage(payload: {
    reference: AiObjectReference | null
    sourcePath: string
    sourceLabel?: string
  }) {
    if (chat.sessionId.value) aiAssistantStore.syncActiveSession(chat.sessionId.value)
    // 抽屉会话交接给完整页后清理当前页与完整页旧快照，避免返回或二次进入时覆盖实时流
    handingOffToFullPage = true
    pageSessions.delete(activePageSessionKey)
    pageSessions.delete(AI_FULL_PAGE_PATH)
    aiAssistantStore.handoffToFullPage({
      sessionId: chat.sessionId.value,
      prompt: chat.prompt.value,
      reference: payload.reference,
      sourcePath: payload.sourcePath,
      sourceLabel: payload.sourceLabel,
      preserveLiveStream: chat.sending.value || chat.messages.value.length > 0,
    })
    void router.push(AI_FULL_PAGE_PATH)
  }

  function handleRouteChange(
    path: string,
    hooks: {
      onEnterFullPage: () => void
      onBeforePageSwitch: () => void
      onPageSwitched: () => void
      shouldKeepOpenDesktopStream: () => boolean
      onIdleSamePage: () => void
    },
  ) {
    if (path === AI_FULL_PAGE_PATH) {
      hooks.onEnterFullPage()
      const isHandoff = handingOffToFullPage || Boolean(aiAssistantStore.pendingHandoff)
      handingOffToFullPage = false
      const querySessionId = readRouteQuerySessionId(route.query, route.fullPath)
      if (!isHandoff && activePageSessionKey && activePageSessionKey !== AI_FULL_PAGE_PATH) {
        snapshotPageSession(activePageSessionKey)
        const savedFullPage = pageSessions.get(AI_FULL_PAGE_PATH)
        if (querySessionId && querySessionId !== savedFullPage?.sessionId) {
          // URL 明确指定了与旧缓存不同的 session 时优先清理旧页快照，避免用旧会话反向覆盖目标会话
          pageSessions.delete(AI_FULL_PAGE_PATH)
          chat.reset(false)
          chat.sessionId.value = ''
          chat.messages.value = []
          chat.prompt.value = ''
        } else if (savedFullPage) {
          restorePageSession(AI_FULL_PAGE_PATH)
        } else {
          chat.reset(false)
          chat.sessionId.value = ''
          chat.messages.value = []
          chat.prompt.value = ''
        }
      }
      activePageSessionKey = path
      return
    }
    handingOffToFullPage = false
    if (path !== activePageSessionKey) {
      hooks.onBeforePageSwitch()
      // 桌面端抽屉正打开并流式输出时，切换普通业务页保留当前实时流不打断，避免眼前对话突然清空
      if (hooks.shouldKeepOpenDesktopStream()) {
        pageSessions.delete(activePageSessionKey)
        activePageSessionKey = path
        return
      }
      snapshotPageSession(activePageSessionKey)
      activePageSessionKey = path
      restorePageSession(path)
      hooks.onPageSwitched()
      return
    }
    hooks.onIdleSamePage()
  }

  return {
    captureSessionSnapshot,
    clearCurrentPageSession,
    resetAllPageSessions,
    handoffToFullPage,
    handleRouteChange,
  }
}

/**
 * 完整会话页（/system/ai-chat）交接接收与 URL 同步协调器：
 * - 仅在当前处于 `/system/ai-chat` 时消费 `pendingHandoff`，避免 KeepAlive 停用态提前吞掉交接；
 * - 复用 `shouldKeepLiveAiHandoff` 统一保护实时流与已生成的当前会话，并自动同步 `?session=` 参数。
 */
export function useAiFullPageHandoffReceiver(options: {
  chat: AiChatSession
  route: Pick<RouteLocationNormalizedLoaded, 'path' | 'query'>
  router: Pick<Router, 'replace'>
  linkedReference: Ref<AiObjectReference | null>
  handoffSourcePath: Ref<string | undefined>
  handoffSourceLabel: Ref<string | undefined>
  diagnosisCardOpen: Ref<boolean>
  followChat: (smooth?: boolean) => void
  openConversation: (id: string) => Promise<void>
  onActivatedReload: () => void
}) {
  const {
    chat,
    route,
    router,
    linkedReference,
    handoffSourcePath,
    handoffSourceLabel,
    diagnosisCardOpen,
    followChat,
    openConversation,
    onActivatedReload,
  } = options
  const aiAssistantStore = useAiAssistantStore()
  let isActive = true

  function syncSessionQuery(id: string) {
    if (!isActive || route.path !== AI_FULL_PAGE_PATH) return
    const current = readRouteQuerySessionId(route.query)
    if (id && id !== current) {
      void router.replace({ path: AI_FULL_PAGE_PATH, query: { ...route.query, session: id } })
    } else if (!id && current) {
      const rest = { ...route.query }
      delete rest.session
      void router.replace({ path: AI_FULL_PAGE_PATH, query: rest })
    }
  }

  function shouldKeepLiveOnReload(isTenantChanged: boolean): boolean {
    if (isTenantChanged) return false
    return shouldKeepLiveAiHandoff(aiAssistantStore.pendingHandoff, {
      sending: chat.sending.value,
      sessionId: chat.sessionId.value,
      messageCount: chat.messages.value.length,
    })
  }

  function applyPendingHandoff() {
    const handoff = aiAssistantStore.consumeFullPageHandoff()
    if (!handoff) return
    const keepLive = shouldKeepLiveAiHandoff(handoff, {
      sending: chat.sending.value,
      sessionId: chat.sessionId.value,
      messageCount: chat.messages.value.length,
    })
    linkedReference.value = handoff.reference ?? null
    if (handoff.reference) {
      // 仅空会话时默认展开实态诊断卡；若同时携带既有会话或活跃流则默认收起到顶栏胶囊，避免挤占对话阅读区
      diagnosisCardOpen.value = !handoff.sessionId && !keepLive && !chat.messages.value.length
    }
    handoffSourcePath.value = handoff.sourcePath
    handoffSourceLabel.value = handoff.sourceLabel
    if (handoff.prompt && !keepLive) {
      chat.prompt.value = handoff.prompt
    }
    if (keepLive) {
      if (chat.sessionId.value) syncSessionQuery(chat.sessionId.value)
      followChat(true)
      return
    }
    if (handoff.sessionId) {
      void openConversation(handoff.sessionId)
    }
  }

  // 同步当前会话 ID 到 URL 查询参数，支持书签收藏与刷新直达原会话
  watch(chat.sessionId, (id) => {
    syncSessionQuery(id)
  })

  onDeactivated(() => {
    isActive = false
  })

  onActivated(() => {
    isActive = true
    const hadPendingHandoff = Boolean(aiAssistantStore.pendingHandoff)
    applyPendingHandoff()
    const querySessionId = readRouteQuerySessionId(route.query)
    if (!hadPendingHandoff && querySessionId && querySessionId !== chat.sessionId.value) {
      void openConversation(querySessionId)
    } else if (chat.sessionId.value) {
      syncSessionQuery(chat.sessionId.value)
    }
    if (chat.sending.value || chat.messages.value.length > 0) {
      void nextTick(() => followChat(true))
    }
    onActivatedReload()
  })

  watch(
    () => readRouteQuerySessionId(route.query),
    (querySessionId) => {
      if (!isActive || route.path !== AI_FULL_PAGE_PATH) return
      if (aiAssistantStore.pendingHandoff) return
      if (querySessionId && querySessionId !== chat.sessionId.value) {
        void openConversation(querySessionId)
      }
    },
  )

  watch(
    () => aiAssistantStore.handoffSeq,
    () => {
      // 仅在当前处于完整会话页时消费交接，避免 KeepAlive 停用态提前消费导致进入页面后丢失交接上下文
      if (route.path === AI_FULL_PAGE_PATH) {
        applyPendingHandoff()
      }
    },
  )

  return {
    syncSessionQuery,
    shouldKeepLiveOnReload,
    applyPendingHandoff,
  }
}
