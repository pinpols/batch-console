import { ref } from 'vue'
import { cancelAiChatStream, streamAiChat, type AiStreamStatusEvent } from '@/api/aiStream'
import { useTenantStore } from '@/stores/tenant'
import { useAiAssistantStore, type AiObjectReference } from '@/stores/aiAssistant'
import type { AiTurn } from '@/api/ai'
import {
  deleteAiAttachment,
  getAiAttachmentByClientId,
  getAiCapabilities,
  getAiTurnByClientId,
  uploadAiAttachment,
  type AiAttachmentSummary,
  type AiCapabilities,
} from '@/api/ai'
import type { AiChatResponse } from '@/types/console-api'
import { aiPromptWithAttachment, type AiTextAttachment } from '@/utils/aiTextAttachment'

type PromptDecision = AiChatResponse['promptDecision'] | 'REJECTED_BUDGET'
type SendErrorKey =
  | 'aiChat.sendError'
  | 'aiChat.sendRateLimited'
  | 'aiChat.sendForbidden'
  | 'aiChat.sendSessionExpired'
  | 'aiChat.sendUnavailable'
  | 'aiChat.sendTimeout'
  | 'aiChat.attachmentTooLarge'
  | 'aiChat.imageUploadFailed'
  | 'aiChat.imageUploadForbidden'
  | 'aiChat.imageUploadRateLimited'
  | 'aiChat.imageInvalid'
  | 'aiChat.imageUploadUnavailable'
  | 'aiChat.imageUploadPending'
  | 'aiChat.imageStatusUnknown'

export interface AiImageDraft {
  clientAttachmentId: string
  id?: string
  name: string
  size: number
  previewUrl: string
  status: 'uploading' | 'ready' | 'failed'
  mediaType?: string
  width?: number
  height?: number
}

/** 生成标准 UUID v4：非 HTTPS 局域网环境无 crypto.randomUUID 时回退至 getRandomValues */
function createClientUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 14)}`
}

function sendErrorKeyFor(error: unknown): SendErrorKey {
  if (!error || typeof error !== 'object') return 'aiChat.sendError'
  const result = error as {
    rateLimited?: boolean
    code?: string
    response?: { status?: number; data?: { code?: string } }
  }
  const status = result.response?.status
  const code = result.response?.data?.code
  const isRateLimited =
    result.rateLimited ||
    status === 429 ||
    code === 'RATE_LIMITED' ||
    result.code === 'RATE_LIMITED'
  if (isRateLimited) return 'aiChat.sendRateLimited'
  const isForbidden = status === 403 || code === 'FORBIDDEN' || result.code === 'FORBIDDEN'
  if (isForbidden) return 'aiChat.sendForbidden'
  const isExpiredSession = status === 404 || code === 'NOT_FOUND' || result.code === 'NOT_FOUND'
  if (isExpiredSession) return 'aiChat.sendSessionExpired'
  const isServiceUnavailable =
    status === 503 || code === 'SERVICE_UNAVAILABLE' || result.code === 'SERVICE_UNAVAILABLE'
  if (isServiceUnavailable) return 'aiChat.sendUnavailable'
  if (result.code === 'STREAM_FAILED') return 'aiChat.sendUnavailable'
  const isTimeout = result.code === 'ECONNABORTED' || result.code === 'ETIMEDOUT' || status === 504
  if (isTimeout) return 'aiChat.sendTimeout'
  return 'aiChat.sendError'
}

function imageUploadErrorKeyFor(error: unknown): SendErrorKey {
  if (!error || typeof error !== 'object') return 'aiChat.imageUploadFailed'
  const result = error as { response?: { status?: number; data?: { code?: string } } }
  const status = result.response?.status
  const code = result.response?.data?.code
  if (status === 403 || code === 'FORBIDDEN') return 'aiChat.imageUploadForbidden'
  const isRateLimited = status === 429 || code === 'RATE_LIMITED'
  if (isRateLimited) return 'aiChat.imageUploadRateLimited'
  const isInvalidImage = status === 400 || code === 'INVALID_ARGUMENT'
  if (isInvalidImage) return 'aiChat.imageInvalid'
  const isServiceUnavailable = status === 503 || code === 'SERVICE_UNAVAILABLE'
  if (isServiceUnavailable) return 'aiChat.imageUploadUnavailable'
  return 'aiChat.imageUploadFailed'
}

function persistedDecision(value: string | null): PromptDecision | undefined {
  switch (value) {
    case 'APPROVED':
    case 'REJECTED_SCOPE':
    case 'REJECTED_AUTH':
    case 'REJECTED_DISABLED':
    case 'REJECTED_SAFETY':
    case 'REJECTED_BUDGET':
    case 'FAILED':
      return value
    default:
      return undefined
  }
}

const INLINE_SOURCE_FILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.md$/
const INLINE_SOURCES_SUFFIX_RE = /\r?\n\r?\n(?:参考来源|Sources)\s*[:：]\s*([^\r\n]+)\s*$/

function withoutInlineSources(answer: string, sources: AiChatResponse['sources']): string {
  if (!sources.length) return answer
  const extracted = extractInlineSources(answer)
  if (!extracted.sources.length) return answer
  const expected = sources.map((item) => item.source).join(',')
  const actual = extracted.sources.map((item) => item.source).join(',')
  return actual === expected ? extracted.content : answer
}

// 历史会话落库正文可能把来源附在末尾（如“参考来源: a.md, b.md”），回放时拆回结构化 chips 以便点击预览
export function extractInlineSources(answer: string): {
  content: string
  sources: AiChatResponse['sources']
} {
  const match = INLINE_SOURCES_SUFFIX_RE.exec(answer)
  if (!match?.[1]) return { content: answer, sources: [] }
  const items = match[1]
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean)
  if (!items.length || !items.every((item) => INLINE_SOURCE_FILE_RE.test(item))) {
    return { content: answer, sources: [] }
  }
  const unique = Array.from(new Set(items))
  return {
    content: answer.slice(0, match.index).trimEnd(),
    sources: unique.map((source) => ({ source })),
  }
}

export interface AiChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  decision?: PromptDecision
  stoppedByUser?: boolean
  refusalReason?: string | null
  modelName?: string
  sources?: AiChatResponse['sources']
  diagnosis?: AiChatResponse['diagnosis']
  traceSteps?: AiStreamStatusEvent[]
  startedAt?: number
  status?: AiTurn['status']
  images?: AiAttachmentSummary[]
}

export interface AiQueuedPrompt {
  id: string
  text: string
  attachment?: AiTextAttachment | null
  images?: AiImageDraft[]
  reference?: AiObjectReference | null
}

export interface AiBackgroundStream {
  key: string
  sessionId: string
  title: string
  tenantId: string
  tenantRevision: number
  status: 'streaming' | 'completed' | 'failed'
  unread: boolean
  messages: AiChatMessage[]
  controller: AbortController
  requestId: string
}

export function useAiChatSession() {
  const tenant = useTenantStore()
  const prompt = ref('')
  const sending = ref(false)
  const queuedPrompts = ref<AiQueuedPrompt[]>([])
  const MAX_QUEUED_PROMPTS = 5
  const sendError = ref(false)
  const sendErrorKey = ref<SendErrorKey>('aiChat.sendError')
  const sessionId = ref('')
  const messages = ref<AiChatMessage[]>([])
  const attachment = ref<AiTextAttachment | null>(null)
  const images = ref<AiImageDraft[]>([])
  const imageCapabilities = ref<AiCapabilities | null>(null)
  const pendingTurnId = ref('')
  const draftRevision = ref(0)
  const contextRevision = ref(0)
  const backgroundStreams = ref<AiBackgroundStream[]>([])
  const backgroundCompletedSeq = ref(0)
  const drafts = new Map<
    string,
    {
      prompt: string
      attachment: AiTextAttachment | null
      images: AiImageDraft[]
      queuedPrompts: AiQueuedPrompt[]
    }
  >()
  const imageTenants = new Map<string, string>()
  let generation = 0
  let activeController: AbortController | null = null
  let activeStreamJob: AiBackgroundStream | null = null
  let activeRequestId = ''
  let activeTenantId = ''
  let stopped = false
  let pendingDelta = ''
  let deltaFrame = 0
  let capabilitySequence = 0
  let reconcileSequence = 0
  let backgroundSeq = 0

  function flushDelta(message: AiChatMessage) {
    if (deltaFrame) cancelAnimationFrame(deltaFrame)
    deltaFrame = 0
    if (pendingDelta) message.content += pendingDelta
    pendingDelta = ''
  }

  function rememberDraft() {
    const snapshot = {
      prompt: prompt.value,
      attachment: attachment.value,
      images: images.value,
      queuedPrompts: [...queuedPrompts.value],
    }
    drafts.set(sessionId.value, snapshot)
    if (activeStreamJob?.key && activeStreamJob.key !== sessionId.value) {
      drafts.set(activeStreamJob.key, snapshot)
    }
    draftRevision.value += 1
  }

  /** 切换租户会清除当前及其他会话的本地草稿。 */
  function hasUnsavedDraft() {
    if (
      prompt.value.trim() ||
      attachment.value ||
      images.value.length ||
      queuedPrompts.value.length ||
      sending.value ||
      pendingTurnId.value
    )
      return true
    return [...drafts].some(
      ([id, draft]) =>
        id !== sessionId.value &&
        Boolean(
          draft.prompt.trim() ||
          draft.attachment ||
          draft.images.length ||
          draft.queuedPrompts.length,
        ),
    )
  }

  function tenantGuardState() {
    return {
      prompt: prompt.value,
      attachment: attachment.value,
      images: images.value,
      sending: sending.value,
      pendingTurnId: pendingTurnId.value,
      sessionId: sessionId.value,
      draftRevision: draftRevision.value,
    }
  }

  function tracked(image: AiImageDraft) {
    return (
      images.value.includes(image) ||
      [...drafts.values()].some((draft) => draft.images.includes(image))
    )
  }

  async function loadImageCapabilities() {
    const tenantId = tenant.tenantId
    const tenantRevision = tenant.revision
    const requestGeneration = generation
    const sequence = ++capabilitySequence
    const result = await getAiCapabilities().catch(() => null)
    if (
      tenant.tenantId === tenantId &&
      tenant.revision === tenantRevision &&
      generation === requestGeneration &&
      sequence === capabilitySequence
    )
      imageCapabilities.value = result
  }

  async function addImages(files: File[]) {
    const limits = imageCapabilities.value
    if (!limits?.imageInput || !files.length) return
    const tenantId = tenant.tenantId
    const tenantRevision = tenant.revision
    const uploadGeneration = generation
    const isCurrentUpload = () =>
      tenant.tenantId === tenantId &&
      tenant.revision === tenantRevision &&
      generation === uploadGeneration
    for (const file of files) {
      let imageIsInvalid = !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
      if (!imageIsInvalid) imageIsInvalid = file.size > limits.maxImageBytes
      if (!imageIsInvalid) imageIsInvalid = images.value.length >= limits.maxImages
      if (!imageIsInvalid) {
        imageIsInvalid =
          images.value.reduce((sum, item) => sum + item.size, 0) + file.size > limits.maxTotalBytes
      }
      if (imageIsInvalid) {
        sendError.value = true
        sendErrorKey.value = 'aiChat.imageInvalid'
        break
      }
      const item: AiImageDraft = {
        clientAttachmentId: createClientUuid(),
        name: file.name,
        size: file.size,
        previewUrl: URL.createObjectURL(file),
        status: 'uploading',
      }
      imageTenants.set(item.clientAttachmentId, tenantId)
      images.value.push(item)
      try {
        const uploaded = await uploadAiAttachment(file, item.clientAttachmentId)
        if (!isCurrentUpload()) return
        if (!tracked(item)) {
          void deleteAiAttachment(uploaded.id).catch(() => undefined)
          return
        }
        item.id = uploaded.id
        item.mediaType = uploaded.mediaType ?? undefined
        item.width = uploaded.width ?? undefined
        item.height = uploaded.height ?? undefined
        item.status = uploaded.status === 'DRAFT' ? 'ready' : 'failed'
        draftRevision.value += 1
      } catch (error) {
        if (!isCurrentUpload()) return
        const found = await getAiAttachmentByClientId(item.clientAttachmentId).catch(() => null)
        if (!isCurrentUpload()) return
        if (found?.status === 'DRAFT') {
          if (!tracked(item)) {
            void deleteAiAttachment(found.id).catch(() => undefined)
            return
          }
          item.id = found.id
          item.mediaType = found.mediaType ?? undefined
          item.width = found.width ?? undefined
          item.height = found.height ?? undefined
          item.status = 'ready'
          draftRevision.value += 1
        } else {
          item.status = 'failed'
          draftRevision.value += 1
          sendError.value = true
          sendErrorKey.value = imageUploadErrorKeyFor(error)
        }
      }
    }
  }

  function removeImage(item: AiImageDraft) {
    images.value = images.value.filter((image) => image !== item)
    for (const draft of drafts.values()) {
      draft.images = draft.images.filter((image) => image !== item)
    }
    URL.revokeObjectURL(item.previewUrl)
    if (
      item.id &&
      item.status === 'ready' &&
      imageTenants.get(item.clientAttachmentId) === tenant.tenantId
    ) {
      void deleteAiAttachment(item.id).catch(() => undefined)
    }
    imageTenants.delete(item.clientAttachmentId)
  }

  function clearAllBackgroundStreams() {
    for (const job of backgroundStreams.value) {
      if (job.status === 'streaming') {
        if (job.requestId) {
          void cancelAiChatStream(job.requestId, job.tenantId).catch(() => undefined)
        }
        job.controller.abort()
      }
    }
    backgroundStreams.value = []
  }

  /** 将当前正在生成的会话托管到后台继续接收 SSE，不中断流式生成，并返回后台任务 key。 */
  function detachActiveStream(): string | null {
    if (!activeStreamJob || activeStreamJob.status !== 'streaming') return null
    const job = activeStreamJob
    activeStreamJob = null
    if (!backgroundStreams.value.some((item) => item.key === job.key)) {
      backgroundStreams.value = [job, ...backgroundStreams.value]
    }
    generation += 1
    if (deltaFrame) cancelAnimationFrame(deltaFrame)
    deltaFrame = 0
    pendingDelta = ''
    activeController = null
    activeRequestId = ''
    activeTenantId = ''
    sending.value = false
    return job.key
  }

  /** 切回正在后台运行或刚完成的会话，无缝重新挂载消息流。 */
  function attachBackgroundStream(keyOrSessionId: string): boolean {
    const idx = backgroundStreams.value.findIndex(
      (item) =>
        item.key === keyOrSessionId ||
        (Boolean(item.sessionId) && item.sessionId === keyOrSessionId),
    )
    if (idx < 0) return false
    const job = backgroundStreams.value[idx]
    if (job.tenantId !== tenant.tenantId || job.tenantRevision !== tenant.revision) return false
    rememberDraft()
    if (activeStreamJob && activeStreamJob.status === 'streaming') {
      detachActiveStream()
    }
    backgroundStreams.value = backgroundStreams.value.filter((item) => item.key !== job.key)
    job.unread = false
    generation += 1
    contextRevision.value += 1
    sessionId.value = job.sessionId
    const draft = (job.sessionId ? drafts.get(job.sessionId) : undefined) ?? drafts.get(job.key)
    prompt.value = draft?.prompt ?? ''
    attachment.value = draft?.attachment ?? null
    images.value = draft?.images ?? []
    queuedPrompts.value = [...(draft?.queuedPrompts ?? [])]
    messages.value = job.messages
    sendError.value = false
    pendingTurnId.value = ''
    if (job.status === 'streaming') {
      activeStreamJob = job
      activeController = job.controller
      activeRequestId = job.requestId
      activeTenantId = job.tenantId
      sending.value = true
    } else {
      activeStreamJob = null
      activeController = null
      activeRequestId = ''
      activeTenantId = ''
      sending.value = false
    }
    return true
  }

  function reset(clearDrafts = false) {
    if (!clearDrafts) rememberDraft()
    generation += 1
    draftRevision.value += 1
    contextRevision.value += 1
    if (clearDrafts) {
      stop()
      clearAllBackgroundStreams()
    } else {
      detachActiveStream()
    }
    if (deltaFrame) cancelAnimationFrame(deltaFrame)
    deltaFrame = 0
    pendingDelta = ''
    activeStreamJob = null
    activeController = null
    activeRequestId = ''
    activeTenantId = ''
    sending.value = false
    if (clearDrafts) {
      const currentImages = images.value
      const draftImages = [...drafts.values()].flatMap((draft) => draft.images)
      const allAbandonedImages = [...currentImages, ...draftImages]
      const abandoned = new Set(allAbandonedImages)
      for (const image of abandoned) {
        URL.revokeObjectURL(image.previewUrl)
        if (
          image.id &&
          image.status === 'ready' &&
          imageTenants.get(image.clientAttachmentId) === tenant.tenantId
        ) {
          void deleteAiAttachment(image.id).catch(() => undefined)
        }
      }
      imageTenants.clear()
      drafts.clear()
      imageCapabilities.value = null
    }
    prompt.value = clearDrafts ? '' : (drafts.get('')?.prompt ?? '')
    attachment.value = clearDrafts ? null : (drafts.get('')?.attachment ?? null)
    images.value = clearDrafts ? [] : (drafts.get('')?.images ?? [])
    pendingTurnId.value = ''
    sending.value = false
    sessionId.value = ''
    messages.value = []
    queuedPrompts.value = clearDrafts ? [] : [...(drafts.get('')?.queuedPrompts ?? [])]
    sendError.value = false
    sendErrorKey.value = 'aiChat.sendError'
  }

  function enqueuePrompt(rawText?: string, reference?: AiObjectReference | null): boolean {
    const text = (rawText ?? prompt.value).trim()
    if (!text || queuedPrompts.value.length >= MAX_QUEUED_PROMPTS) return false
    const capturedAttachment = rawText === undefined ? attachment.value : null
    const capturedImages = rawText === undefined ? [...images.value] : []
    queuedPrompts.value = [
      ...queuedPrompts.value,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text,
        ...(capturedAttachment ? { attachment: capturedAttachment } : {}),
        ...(capturedImages.length ? { images: capturedImages } : {}),
        ...(reference ? { reference } : {}),
      },
    ]
    if (rawText === undefined) {
      prompt.value = ''
      attachment.value = null
      images.value = []
    }
    return true
  }

  function removeQueuedPrompt(id: string) {
    queuedPrompts.value = queuedPrompts.value.filter((item) => item.id !== id)
  }

  function takeQueuedPrompt(id: string): AiQueuedPrompt | null {
    const target = queuedPrompts.value.find((item) => item.id === id) ?? null
    if (!target) return null
    queuedPrompts.value = queuedPrompts.value.filter((item) => item.id !== id)
    return target
  }

  function shiftQueuedPrompt(): AiQueuedPrompt | null {
    const [first, ...rest] = queuedPrompts.value
    if (!first) return null
    queuedPrompts.value = rest
    return first
  }

  function stop() {
    if (!activeController) return
    stopped = true
    if (activeRequestId) {
      void cancelAiChatStream(activeRequestId, activeTenantId).catch(() => undefined)
    }
    activeController.abort()
  }

  // 切换会话时立即脱离并终止当前流，避免旧流阻塞或把尾包/错误写回目标会话
  function abortStream() {
    if (!sending.value && !activeController) return
    generation += 1
    stop()
    if (deltaFrame) cancelAnimationFrame(deltaFrame)
    deltaFrame = 0
    pendingDelta = ''
    activeController = null
    activeRequestId = ''
    activeTenantId = ''
    sending.value = false
  }

  function turnMessages(turns: AiTurn[], emptyAnswer: string): AiChatMessage[] {
    const newestFirstTurns = [...turns].reverse()
    return newestFirstTurns.flatMap((turn) => {
      const rawResponse = turn.response || (turn.status === 'COMPLETE' ? emptyAnswer : '')
      const parsed = extractInlineSources(rawResponse)
      return [
        {
          id: `${turn.turnNo}-u`,
          role: 'user' as const,
          content: turn.prompt,
          images: turn.attachments ?? [],
        },
        {
          id: `${turn.turnNo}-a`,
          role: 'assistant' as const,
          content: parsed.content,
          sources: parsed.sources.length ? parsed.sources : undefined,
          decision: persistedDecision(turn.promptDecision),
          modelName: turn.modelName || undefined,
          status: turn.status,
        },
      ]
    })
  }

  function restore(id: string, turns: AiTurn[], emptyAnswer: string) {
    rememberDraft()
    if (activeStreamJob && activeStreamJob.status === 'streaming') {
      detachActiveStream()
    }
    generation += 1
    contextRevision.value += 1
    if (deltaFrame) cancelAnimationFrame(deltaFrame)
    deltaFrame = 0
    pendingDelta = ''
    activeStreamJob = null
    activeController = null
    activeRequestId = ''
    activeTenantId = ''
    sending.value = false
    // 若该会话在后台已完成，切入查看时清除未读完成标记
    backgroundStreams.value = backgroundStreams.value.filter(
      (item) => !(item.status !== 'streaming' && (item.sessionId === id || item.key === id)),
    )
    sessionId.value = id
    const draft = drafts.get(id)
    prompt.value = draft?.prompt ?? ''
    attachment.value = draft?.attachment ?? null
    images.value = draft?.images ?? []
    messages.value = turnMessages(turns, emptyAnswer)
    queuedPrompts.value = [...(draft?.queuedPrompts ?? [])]
    sendError.value = false
    pendingTurnId.value = ''
  }

  function prepend(turns: AiTurn[], emptyAnswer: string) {
    messages.value = [...turnMessages(turns, emptyAnswer), ...messages.value]
  }

  async function send(
    emptyAnswer: string,
    pageType?: string,
    stoppedAnswer = emptyAnswer,
    objectContext?: { objectType: string; objectId: string },
  ): Promise<boolean> {
    const draft = prompt.value
    const content = draft.trim()
    const chatSubmissionIsBlocked = !content || sending.value || pendingTurnId.value
    if (chatSubmissionIsBlocked) return false
    if (images.value.some((image) => image.status !== 'ready' || !image.id)) {
      sendError.value = true
      sendErrorKey.value = 'aiChat.imageUploadPending'
      return false
    }
    let requestPrompt: string
    try {
      requestPrompt = aiPromptWithAttachment(content, attachment.value)
    } catch {
      sendError.value = true
      sendErrorKey.value = 'aiChat.attachmentTooLarge'
      return false
    }
    const requestGeneration = generation
    const tenantId = tenant.tenantId
    const tenantRevision = tenant.revision
    const isCurrentRequest = () =>
      requestGeneration === generation &&
      tenant.tenantId === tenantId &&
      tenant.revision === tenantRevision
    const sentAttachment = attachment.value
    const sentImages = images.value
    const releaseSentImages = () => {
      for (const image of sentImages) {
        URL.revokeObjectURL(image.previewUrl)
        imageTenants.delete(image.clientAttachmentId)
      }
    }
    const clientTurnId = sentImages.length ? createClientUuid() : ''
    const userMessage: AiChatMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      content,
      images: sentImages.flatMap((image) =>
        image.id
          ? [
              {
                id: image.id,
                mediaType: image.mediaType ?? 'image/png',
                byteSize: image.size,
                width: image.width ?? 0,
                height: image.height ?? 0,
              },
            ]
          : [],
      ),
    }
    const pendingMessage: AiChatMessage = {
      id: `${Date.now()}-a`,
      role: 'assistant',
      content: '',
      status: 'IN_PROGRESS',
      startedAt: Date.now(),
      traceSteps: [{ phase: 'CONNECTING', step: 'connecting' }],
    }
    messages.value.push(userMessage, pendingMessage)
    contextRevision.value += 1
    drafts.delete(sessionId.value)
    draftRevision.value += 1
    const assistantMessage = messages.value[messages.value.length - 1]
    sending.value = true
    prompt.value = ''
    attachment.value = null
    images.value = []
    const controller = new AbortController()
    const firstUserText = messages.value.find((m) => m.role === 'user')?.content?.trim() || content
    const streamJob: AiBackgroundStream = {
      key: sessionId.value || `pending-${Date.now()}-${++backgroundSeq}`,
      sessionId: sessionId.value,
      title: firstUserText.slice(0, 48),
      tenantId,
      tenantRevision,
      status: 'streaming',
      unread: false,
      messages: messages.value,
      controller,
      requestId: '',
    }
    activeStreamJob = streamJob
    activeController = controller
    activeRequestId = ''
    activeTenantId = tenantId
    stopped = false
    sendError.value = false
    sendErrorKey.value = 'aiChat.sendError'
    const isSameTenant = () => tenant.tenantId === tenantId && tenant.revision === tenantRevision
    // 用唯一 key 比较而非对象引用，避免 backgroundStreams 的 Vue Proxy 包装导致切回后引用不等而丢包
    const isForeground = () => activeStreamJob?.key === streamJob.key && isSameTenant()
    const isDetached = () =>
      backgroundStreams.value.some((item) => item.key === streamJob.key) && isSameTenant()
    const isAlive = () => isForeground() || isDetached()
    let localDelta = ''
    let localFrame = 0
    let lastDrainAt = 0
    // 16ms 节拍（~60fps）+ 渐进平滑步长：贴近 Claude/ChatGPT 的丝滑连续流式手感，
    // 队列轻时逐字推进、队列堆积时平滑提速追赶，避免 30fps 分块跳字感。
    const SMOOTH_STEP_INTERVAL_MS = 16
    const computeSmoothStep = (bufferedLength: number): number => {
      if (bufferedLength <= 3) return bufferedLength
      if (bufferedLength <= 14) return 2
      if (bufferedLength <= 40) return 4
      if (bufferedLength <= 120) return Math.ceil(bufferedLength / 10)
      if (bufferedLength <= 300) return Math.ceil(bufferedLength / 6)
      return Math.ceil(bufferedLength / 4)
    }
    const flushLocalDelta = () => {
      if (localFrame) {
        cancelAnimationFrame(localFrame)
        localFrame = 0
      }
      if (!localDelta) return
      assistantMessage.content += localDelta
      localDelta = ''
    }
    const drainSmoothStep = (now: number) => {
      localFrame = 0
      if (!localDelta) return
      // 后台标签页或切走挂起流直接全量落盘，避免无谓的动画帧调度
      const isHidden = typeof document !== 'undefined' && document.hidden
      if (isHidden || !isForeground()) {
        assistantMessage.content += localDelta
        localDelta = ''
        return
      }
      if (lastDrainAt > 0 && now - lastDrainAt < SMOOTH_STEP_INTERVAL_MS) {
        localFrame = requestAnimationFrame(drainSmoothStep)
        return
      }
      lastDrainAt = now
      let step = computeSmoothStep(localDelta.length)
      // 避免把 UTF-16 代理对（如 emoji / 生僻字）截断成半个字符
      if (step < localDelta.length) {
        const boundaryCode = localDelta.charCodeAt(step - 1)
        if (boundaryCode >= 0xd800 && boundaryCode <= 0xdbff) {
          step += 1
        }
      }
      assistantMessage.content += localDelta.slice(0, step)
      localDelta = localDelta.slice(step)
      if (localDelta) {
        localFrame = requestAnimationFrame(drainSmoothStep)
      }
    }
    const scheduleLocalFlush = () => {
      if (localFrame) return
      localFrame = requestAnimationFrame(drainSmoothStep)
    }
    try {
      const res = await streamAiChat(
        {
          tenantId,
          contextVersion: 'v1',
          prompt: requestPrompt,
          sessionId: sessionId.value || undefined,
          ...(clientTurnId
            ? {
                clientTurnId,
                attachmentIds: sentImages.flatMap((image) => (image.id ? [image.id] : [])),
              }
            : {}),
          ...(pageType || objectContext
            ? {
                pageContext: {
                  ...(pageType ? { pageType } : {}),
                  ...(objectContext
                    ? { objectType: objectContext.objectType, objectId: objectContext.objectId }
                    : {}),
                },
              }
            : {}),
        },
        {
          onStarted(requestId) {
            if (!isAlive()) return
            streamJob.requestId = requestId
            if (isForeground()) activeRequestId = requestId
          },
          onStatus(statusEvent) {
            if (!isAlive()) return
            const existing = (assistantMessage.traceSteps ?? []).filter(
              (item) => item.phase !== 'CONNECTING',
            )
            const last = existing.at(-1)
            const isDuplicate =
              last &&
              last.phase === statusEvent.phase &&
              last.step === statusEvent.step &&
              last.targetId === statusEvent.targetId
            if (!isDuplicate && existing.length < 8) {
              assistantMessage.traceSteps = [...existing, statusEvent]
            }
          },
          onDelta(delta) {
            if (!isAlive()) return
            localDelta += delta
            scheduleLocalFlush()
          },
        },
        controller.signal,
      )
      if (!isAlive()) return false
      flushLocalDelta()
      if (res.sessionId) {
        streamJob.sessionId = res.sessionId
        if (isForeground()) {
          sessionId.value = res.sessionId
          useAiAssistantStore().syncActiveSession(res.sessionId)
        }
      }
      assistantMessage.id = res.requestId
      const sources = res.sources ?? []
      assistantMessage.content = withoutInlineSources(res.answer || emptyAnswer, sources)
      assistantMessage.decision = res.promptDecision
      assistantMessage.refusalReason = res.refusalReason
      assistantMessage.modelName = res.modelName ?? undefined
      assistantMessage.sources = sources
      assistantMessage.diagnosis = res.diagnosis
      assistantMessage.status = res.promptDecision === 'APPROVED' ? 'COMPLETE' : 'FAILED'
      streamJob.status = res.promptDecision === 'APPROVED' ? 'completed' : 'failed'
      if (isDetached()) {
        streamJob.unread = true
        backgroundCompletedSeq.value += 1
      }
      if (res.promptDecision === 'REJECTED_DISABLED') {
        useAiAssistantStore().markUnavailable('disabled')
      } else if ((res.promptDecision as string) === 'REJECTED_BUDGET') {
        useAiAssistantStore().markUnavailable('quota_exhausted')
      }
      const shouldRestoreRejectedPromptDraft =
        isForeground() && res.promptDecision !== 'APPROVED' && !prompt.value && !attachment.value
      if (shouldRestoreRejectedPromptDraft) {
        prompt.value = draft
        attachment.value = sentAttachment
      }
      releaseSentImages()
      return true
    } catch (error) {
      if (!isAlive()) return false
      flushLocalDelta()
      streamJob.status = 'failed'
      if (isDetached()) {
        assistantMessage.decision = 'FAILED'
        assistantMessage.status = 'FAILED'
        streamJob.unread = true
        backgroundCompletedSeq.value += 1
        releaseSentImages()
        return false
      }
      if (clientTurnId) {
        const persisted = await getAiTurnByClientId(clientTurnId).catch(() => null)
        if (!isCurrentRequest()) return false
        if (persisted) {
          sessionId.value = persisted.sessionId
          assistantMessage.content = persisted.turn.response ?? ''
          assistantMessage.status = persisted.turn.status
          const restoredPromptDecision = persistedDecision(persisted.turn.promptDecision ?? null)
          assistantMessage.decision = restoredPromptDecision
          assistantMessage.modelName = persisted.turn.modelName ?? undefined
          releaseSentImages()
          if (persisted.turn.status === 'IN_PROGRESS') {
            pendingTurnId.value = clientTurnId
            sendError.value = true
            sendErrorKey.value = 'aiChat.imageStatusUnknown'
          }
          return persisted.turn.status === 'COMPLETE'
        }
        pendingTurnId.value = clientTurnId
        sendError.value = true
        sendErrorKey.value = 'aiChat.imageStatusUnknown'
        releaseSentImages()
        return false
      }
      if (stopped) {
        if (!assistantMessage.content.trim()) {
          assistantMessage.content = stoppedAnswer
        }
        assistantMessage.stoppedByUser = true
        assistantMessage.decision = undefined
        assistantMessage.status = 'FAILED'
        if (!prompt.value && !attachment.value && !queuedPrompts.value.length) {
          prompt.value = draft
          attachment.value = sentAttachment
        }
        return false
      }
      if (assistantMessage.content) {
        assistantMessage.content = ''
        assistantMessage.decision = 'FAILED'
        assistantMessage.status = 'FAILED'
      } else {
        messages.value = messages.value.filter(
          (message) => message.id !== userMessage.id && message.id !== assistantMessage.id,
        )
      }
      sendError.value = true
      const resolvedErrorKey = sendErrorKeyFor(error)
      sendErrorKey.value = resolvedErrorKey
      if (resolvedErrorKey === 'aiChat.sendRateLimited') {
        useAiAssistantStore().markUnavailable('rate_limited')
      } else if (resolvedErrorKey === 'aiChat.sendUnavailable') {
        useAiAssistantStore().markUnavailable('disabled')
      }
      if (!prompt.value && !attachment.value) {
        prompt.value = draft
        attachment.value = sentAttachment
      }
      return false
    } finally {
      flushLocalDelta()
      if (isForeground()) {
        sending.value = false
        activeStreamJob = null
        activeController = null
        activeRequestId = ''
        activeTenantId = ''
      }
    }
  }

  function recallUserMessage(userMessageId: string): string | null {
    const idx = messages.value.findIndex(
      (item) => item.id === userMessageId && item.role === 'user',
    )
    if (idx < 0) return null
    const target = messages.value[idx]
    const recalledText = target.content.trim()
    const nextItem = messages.value[idx + 1]
    const pairedAssistant = nextItem?.role === 'assistant' ? nextItem : null
    // 仅当撤销的正是当前流式输出中的那一轮时才终止在途请求
    if (sending.value && pairedAssistant?.status === 'IN_PROGRESS') {
      stop()
    }
    const removeCount = pairedAssistant ? 2 : 1
    messages.value = [...messages.value.slice(0, idx), ...messages.value.slice(idx + removeCount)]
    prompt.value = recalledText
    contextRevision.value += 1
    draftRevision.value += 1
    return recalledText
  }

  async function regenerate(
    assistantMessageId: string,
    emptyAnswer: string,
    pageType?: string,
    stoppedAnswer = emptyAnswer,
    objectContext?: { objectType: string; objectId: string },
  ): Promise<boolean> {
    if (sending.value) return false
    const idx = messages.value.findIndex(
      (item) => item.id === assistantMessageId && item.role === 'assistant',
    )
    if (idx <= 0) return false
    const previousUser = messages.value[idx - 1]
    if (!previousUser || previousUser.role !== 'user' || !previousUser.content.trim()) return false
    const retryPrompt = previousUser.content.trim()
    const isLatestPair = idx === messages.value.length - 1
    if (isLatestPair) {
      messages.value = messages.value.slice(0, idx - 1)
    }
    prompt.value = retryPrompt
    return send(emptyAnswer, pageType, stoppedAnswer, objectContext)
  }

  async function reconcileTurn() {
    if (!pendingTurnId.value) return
    const pendingId = pendingTurnId.value
    const tenantId = tenant.tenantId
    const tenantRevision = tenant.revision
    const requestGeneration = generation
    const session = sessionId.value
    const sequence = ++reconcileSequence
    const assistant = messages.value.at(-1)
    const persisted = await getAiTurnByClientId(pendingId).catch(() => null)
    if (
      !persisted ||
      tenant.tenantId !== tenantId ||
      tenant.revision !== tenantRevision ||
      generation !== requestGeneration ||
      sequence !== reconcileSequence ||
      pendingTurnId.value !== pendingId ||
      sessionId.value !== session ||
      messages.value.at(-1) !== assistant
    )
      return
    sessionId.value = persisted.sessionId
    if (!assistant || assistant.role !== 'assistant') return
    const reconciled = extractInlineSources(persisted.turn.response ?? '')
    assistant.content = reconciled.content
    if (reconciled.sources.length) assistant.sources = reconciled.sources
    assistant.status = persisted.turn.status
    assistant.decision = persistedDecision(persisted.turn.promptDecision ?? null)
    assistant.modelName = persisted.turn.modelName ?? undefined
    if (persisted.turn.status !== 'IN_PROGRESS') {
      pendingTurnId.value = ''
      sendError.value = false
    }
  }

  return {
    prompt,
    sending,
    queuedPrompts,
    sendError,
    sendErrorKey,
    sessionId,
    messages,
    attachment,
    images,
    imageCapabilities,
    pendingTurnId,
    draftRevision,
    contextRevision,
    backgroundStreams,
    backgroundCompletedSeq,
    hasUnsavedDraft,
    tenantGuardState,
    loadImageCapabilities,
    addImages,
    removeImage,
    reconcileTurn,
    rememberDraft,
    detachActiveStream,
    attachBackgroundStream,
    reset,
    restore,
    prepend,
    send,
    recallUserMessage,
    regenerate,
    stop,
    abortStream,
    enqueuePrompt,
    removeQueuedPrompt,
    takeQueuedPrompt,
    shiftQueuedPrompt,
  }
}

export type AiChatSession = ReturnType<typeof useAiChatSession>

// 按当前 Pinia 租户 Store 实例维度共享同一会话流，保证桌面抽屉与 /system/ai-chat 无缝续接 SSE，同时不污染单测隔离性
const sharedSessions = new WeakMap<object, AiChatSession>()

export function useSharedAiChatSession(): AiChatSession {
  const tenant = useTenantStore()
  const existing = sharedSessions.get(tenant)
  if (existing) return existing
  const session = useAiChatSession()
  sharedSessions.set(tenant, session)
  return session
}
