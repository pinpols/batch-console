// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { watch } from 'vue'
import { cancelAiChatStream, streamAiChat } from '@/api/aiStream'
import {
  deleteAiAttachment,
  getAiAttachmentByClientId,
  getAiCapabilities,
  getAiTurnByClientId,
  uploadAiAttachment,
} from '@/api/ai'
import { useTenantStore } from '@/stores/tenant'
import { useAiChatSession } from './useAiChatSession'

vi.mock('@/api/aiStream', () => ({ streamAiChat: vi.fn(), cancelAiChatStream: vi.fn() }))
vi.mock('@/api/ai', () => ({
  deleteAiAttachment: vi.fn(),
  getAiCapabilities: vi.fn(),
  getAiAttachmentByClientId: vi.fn(),
  getAiTurnByClientId: vi.fn(),
  uploadAiAttachment: vi.fn(),
}))

const mockedChat = vi.mocked(streamAiChat)
const mockedCancel = vi.mocked(cancelAiChatStream)
const mockedCapabilities = vi.mocked(getAiCapabilities)
const mockedAttachmentByClientId = vi.mocked(getAiAttachmentByClientId)
const mockedTurnByClientId = vi.mocked(getAiTurnByClientId)
const mockedUpload = vi.mocked(uploadAiAttachment)
const mockedDelete = vi.mocked(deleteAiAttachment)

describe('useAiChatSession', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useTenantStore().setTenantId('ta')
    mockedChat.mockReset()
    mockedCancel.mockReset()
    mockedCancel.mockResolvedValue()
    mockedCapabilities.mockReset()
    mockedAttachmentByClientId.mockReset()
    mockedTurnByClientId.mockReset()
    mockedUpload.mockReset()
    mockedDelete.mockReset()
    mockedDelete.mockResolvedValue()
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:preview'),
      revokeObjectURL: vi.fn(),
    })
  })

  it('检测当前和其他会话中未提交的文本与附件草稿', () => {
    const chat = useAiChatSession()
    expect(chat.hasUnsavedDraft()).toBe(false)
    chat.prompt.value = 'draft in first conversation'
    expect(chat.hasUnsavedDraft()).toBe(true)
    chat.restore('session-2', [], 'empty')
    expect(chat.hasUnsavedDraft()).toBe(true)
    chat.restore('', [], 'empty')
    chat.prompt.value = ''
    expect(chat.hasUnsavedDraft()).toBe(false)
    chat.images.value.push({
      clientAttachmentId: 'local-image',
      name: 'image.png',
      size: 1,
      previewUrl: 'blob:preview',
      status: 'uploading',
    })
    expect(chat.hasUnsavedDraft()).toBe(true)
    chat.reset(true)
    expect(chat.hasUnsavedDraft()).toBe(false)
  })

  it('取消切租户保留草稿，确认后清理且不以新租户删除原租户附件', async () => {
    const tenant = useTenantStore()
    const chat = useAiChatSession()
    mockedCapabilities.mockResolvedValue({
      imageInput: true,
      maxImages: 4,
      maxImageBytes: 1024,
      maxTotalBytes: 4096,
    })
    mockedUpload.mockImplementation(async (_file, clientAttachmentId) => ({
      id: 'attachment-1',
      clientAttachmentId,
      status: 'DRAFT',
      mediaType: 'image/png',
      byteSize: 4,
      width: 1,
      height: 1,
      expiresAt: '2026-10-02T00:00:00Z',
    }))
    await chat.loadImageCapabilities()
    await chat.addImages([new File(['data'], 'screen.png', { type: 'image/png' })])
    chat.prompt.value = 'draft'
    const unregister = tenant.registerTenantChangeGuard(chat.hasUnsavedDraft)
    const unwatch = watch(
      () => tenant.tenantId,
      () => chat.reset(true),
      { flush: 'sync' },
    )
    expect(await tenant.requestTenantSwitch('tb', async () => false)).toBe(false)
    expect(chat.prompt.value).toBe('draft')
    expect(chat.images.value).toHaveLength(1)
    expect(await tenant.requestTenantSwitch('tb', async () => true)).toBe(true)
    expect(chat.hasUnsavedDraft()).toBe(false)
    expect(mockedDelete).not.toHaveBeenCalled()
    unwatch()
    unregister()
  })

  it('切换后旧上传响应即使回到原租户也不能恢复附件', async () => {
    const tenant = useTenantStore()
    const chat = useAiChatSession()
    mockedCapabilities.mockResolvedValue({
      imageInput: true,
      maxImages: 4,
      maxImageBytes: 1024,
      maxTotalBytes: 4096,
    })
    let resolveUpload!: (value: Awaited<ReturnType<typeof uploadAiAttachment>>) => void
    mockedUpload.mockReturnValue(
      new Promise((resolve) => {
        resolveUpload = resolve
      }),
    )
    await chat.loadImageCapabilities()
    const upload = chat.addImages([new File(['data'], 'screen.png', { type: 'image/png' })])
    expect(chat.hasUnsavedDraft()).toBe(true)
    tenant.setTenantId('tb')
    chat.reset(true)
    tenant.setTenantId('ta')
    resolveUpload({
      id: 'old',
      clientAttachmentId: 'old',
      status: 'DRAFT',
      mediaType: 'image/png',
      byteSize: 4,
      width: 1,
      height: 1,
      expiresAt: '2026-10-02T00:00:00Z',
    })
    await upload
    expect(chat.images.value).toHaveLength(0)
    expect(mockedDelete).not.toHaveBeenCalled()
  })

  it('租户往返时迟到的能力查询不能覆盖当前租户结果', async () => {
    const tenant = useTenantStore()
    const chat = useAiChatSession()
    let resolveOld!: (value: Awaited<ReturnType<typeof getAiCapabilities>>) => void
    mockedCapabilities.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve
      }),
    )
    const old = chat.loadImageCapabilities()
    tenant.setTenantId('tb')
    tenant.setTenantId('ta')
    mockedCapabilities.mockResolvedValueOnce({
      imageInput: true,
      maxImages: 2,
      maxImageBytes: 100,
      maxTotalBytes: 200,
    })
    await chat.loadImageCapabilities()
    resolveOld({ imageInput: false, maxImages: 0, maxImageBytes: 0, maxTotalBytes: 0 })
    await old
    expect(chat.imageCapabilities.value?.maxImages).toBe(2)
  })

  it('旧回执核对响应不能污染新会话或清除新待核对请求', async () => {
    const chat = useAiChatSession()
    chat.pendingTurnId.value = 'turn-old'
    let resolveOld!: (value: Awaited<ReturnType<typeof getAiTurnByClientId>>) => void
    mockedTurnByClientId.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve
      }),
    )
    const old = chat.reconcileTurn()
    chat.reset(true)
    chat.sessionId.value = 'new-session'
    chat.pendingTurnId.value = 'turn-new'
    chat.messages.value = [{ id: 'new-a', role: 'assistant', content: 'new content' }]
    resolveOld({
      sessionId: 'old-session',
      turn: { status: 'COMPLETE', response: 'old content', promptDecision: 'APPROVED' },
    } as Awaited<ReturnType<typeof getAiTurnByClientId>>)
    await old
    expect(chat.sessionId.value).toBe('new-session')
    expect(chat.messages.value[0]?.content).toBe('new content')
    expect(chat.pendingTurnId.value).toBe('turn-new')
  })

  it('sends uploaded images by stable IDs and releases the local preview', async () => {
    mockedCapabilities.mockResolvedValue({
      imageInput: true,
      maxImages: 4,
      maxImageBytes: 1024,
      maxTotalBytes: 4096,
    })
    mockedUpload.mockImplementation(async (_file, clientAttachmentId) => ({
      id: 'attachment-1',
      clientAttachmentId,
      status: 'DRAFT',
      mediaType: 'image/png',
      byteSize: 4,
      width: 1,
      height: 1,
      expiresAt: '2026-10-02T00:00:00Z',
    }))
    mockedChat.mockResolvedValue({
      requestId: 'r1',
      traceId: 't1',
      sessionId: 's1',
      promptCategory: 'OPERATIONS',
      promptDecision: 'APPROVED',
      modelName: 'test',
      answer: 'Image answer',
      refusalReason: null,
      sources: [],
    })
    const chat = useAiChatSession()
    await chat.loadImageCapabilities()
    await chat.addImages([new File(['data'], 'screen.png', { type: 'image/png' })])
    expect(chat.images.value[0]?.status).toBe('ready')
    chat.prompt.value = 'What is shown?'

    expect(await chat.send('Empty')).toBe(true)
    expect(mockedChat).toHaveBeenCalledWith(
      expect.objectContaining({
        attachmentIds: ['attachment-1'],
        clientTurnId: expect.any(String),
      }),
      expect.any(Object),
      expect.any(AbortSignal),
    )
    expect(chat.messages.value[0]?.images?.[0]?.id).toBe('attachment-1')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview')
  })

  it('reports image validation errors without using the text attachment length message', async () => {
    mockedCapabilities.mockResolvedValue({
      imageInput: true,
      maxImages: 4,
      maxImageBytes: 1024,
      maxTotalBytes: 4096,
    })
    const chat = useAiChatSession()
    await chat.loadImageCapabilities()
    await chat.addImages([new File(['test'], 'evidence.txt', { type: 'text/plain' })])

    expect(chat.sendErrorKey.value).toBe('aiChat.imageInvalid')
    expect(mockedUpload).not.toHaveBeenCalled()
  })

  it('deletes abandoned uploaded drafts when the session is cleared', async () => {
    mockedCapabilities.mockResolvedValue({
      imageInput: true,
      maxImages: 4,
      maxImageBytes: 1024,
      maxTotalBytes: 4096,
    })
    mockedUpload.mockImplementation(async (_file, clientAttachmentId) => ({
      id: 'attachment-1',
      clientAttachmentId,
      status: 'DRAFT',
      mediaType: 'image/png',
      byteSize: 4,
      width: 1,
      height: 1,
      expiresAt: '2026-10-02T00:00:00Z',
    }))
    const chat = useAiChatSession()
    await chat.loadImageCapabilities()
    await chat.addImages([new File(['data'], 'screen.png', { type: 'image/png' })])
    chat.reset(true)

    expect(mockedDelete).toHaveBeenCalledWith('attachment-1')
    expect(chat.images.value).toEqual([])
  })

  it('reconciles an uncertain image upload by stable client attachment ID', async () => {
    mockedCapabilities.mockResolvedValue({
      imageInput: true,
      maxImages: 4,
      maxImageBytes: 1024,
      maxTotalBytes: 4096,
    })
    mockedUpload.mockRejectedValue(new Error('network lost after object write'))
    mockedAttachmentByClientId.mockImplementation(async (clientAttachmentId) => ({
      id: 'attachment-recovered',
      clientAttachmentId,
      status: 'DRAFT',
      mediaType: 'image/png',
      byteSize: 4,
      width: 2,
      height: 2,
      expiresAt: '2026-10-02T00:00:00Z',
    }))
    const chat = useAiChatSession()
    await chat.loadImageCapabilities()
    await chat.addImages([new File(['data'], 'screen.png', { type: 'image/png' })])

    expect(chat.images.value[0]).toMatchObject({
      id: 'attachment-recovered',
      status: 'ready',
      width: 2,
      height: 2,
    })
    expect(chat.sendError.value).toBe(false)
  })

  it('marks the image upload failed when reconciliation cannot find a draft', async () => {
    mockedCapabilities.mockResolvedValue({
      imageInput: true,
      maxImages: 4,
      maxImageBytes: 1024,
      maxTotalBytes: 4096,
    })
    mockedUpload.mockRejectedValue({
      response: { status: 503, data: { code: 'SERVICE_UNAVAILABLE' } },
    })
    mockedAttachmentByClientId.mockResolvedValue(null as never)
    const chat = useAiChatSession()
    await chat.loadImageCapabilities()
    await chat.addImages([new File(['data'], 'screen.png', { type: 'image/png' })])

    expect(chat.images.value[0]?.status).toBe('failed')
    expect(chat.sendErrorKey.value).toBe('aiChat.imageUploadUnavailable')
  })

  it('sends versioned, allowlisted page context without object IDs', async () => {
    mockedChat.mockResolvedValue({
      requestId: 'r1',
      traceId: 't1',
      sessionId: 's1',
      promptCategory: 'OPERATIONS',
      promptDecision: 'APPROVED',
      modelName: 'test',
      answer: 'result\n\n参考来源:operations.md',
      refusalReason: null,
      sources: [{ source: 'operations.md' }],
    })
    const chat = useAiChatSession()
    chat.prompt.value = 'What happened?'

    expect(await chat.send('Empty', 'job-instance')).toBe(true)
    expect(mockedChat).toHaveBeenCalledWith(
      {
        tenantId: 'ta',
        contextVersion: 'v1',
        prompt: 'What happened?',
        sessionId: undefined,
        pageContext: { pageType: 'job-instance' },
      },
      expect.objectContaining({ onStarted: expect.any(Function), onDelta: expect.any(Function) }),
      expect.any(AbortSignal),
    )
    expect(chat.sessionId.value).toBe('s1')
    expect(chat.messages.value.map((item) => item.content)).toEqual(['What happened?', 'result'])
    expect(chat.messages.value[1]?.sources).toEqual([{ source: 'operations.md' }])
  })

  it('keeps source references separate from an English answer', async () => {
    mockedChat.mockResolvedValue({
      requestId: 'r2',
      traceId: 't2',
      sessionId: 's2',
      promptCategory: 'OPERATIONS',
      promptDecision: 'APPROVED',
      modelName: 'test',
      answer: 'Result\n\nSources:operations.md',
      refusalReason: null,
      sources: [{ source: 'operations.md' }],
    })
    const chat = useAiChatSession()
    chat.prompt.value = 'What happened?'

    expect(await chat.send('Empty')).toBe(true)
    expect(chat.messages.value[1]?.content).toBe('Result')
    expect(chat.messages.value[1]?.sources).toEqual([{ source: 'operations.md' }])
  })

  it('retains the draft and removes the optimistic message on failure', async () => {
    mockedChat.mockRejectedValue(new Error('unavailable'))
    const chat = useAiChatSession()
    chat.prompt.value = 'Retry me'

    expect(await chat.send('Empty')).toBe(false)
    expect(chat.prompt.value).toBe('Retry me')
    expect(chat.messages.value).toEqual([])
    expect(chat.sendError.value).toBe(true)
    expect(chat.sendErrorKey.value).toBe('aiChat.sendError')
  })

  it('keeps the draft when the backend persists a failed model response', async () => {
    mockedChat.mockResolvedValue({
      requestId: 'r-failed',
      traceId: 't-failed',
      sessionId: 's-failed',
      promptCategory: 'OPERATIONS',
      promptDecision: 'FAILED',
      modelName: null,
      answer: 'AI is temporarily unavailable.',
      refusalReason: null,
      sources: [],
    })
    const chat = useAiChatSession()
    chat.prompt.value = 'Retry this question'

    expect(await chat.send('Empty')).toBe(true)
    expect(chat.prompt.value).toBe('Retry this question')
    expect(chat.sessionId.value).toBe('s-failed')
    expect(chat.messages.value[1]).toMatchObject({
      decision: 'FAILED',
      content: 'AI is temporarily unavailable.',
    })
  })

  it.each([
    [{ rateLimited: true }, 'aiChat.sendRateLimited'],
    [{ response: { status: 429, data: { code: 'RATE_LIMITED' } } }, 'aiChat.sendRateLimited'],
    [{ response: { status: 403, data: { code: 'FORBIDDEN' } } }, 'aiChat.sendForbidden'],
    [{ response: { status: 404, data: { code: 'NOT_FOUND' } } }, 'aiChat.sendSessionExpired'],
    [
      { response: { status: 503, data: { code: 'SERVICE_UNAVAILABLE' } } },
      'aiChat.sendUnavailable',
    ],
    [{ code: 'ECONNABORTED' }, 'aiChat.sendTimeout'],
  ] as const)('maps a failed send to %s', async (error, expectedKey) => {
    mockedChat.mockRejectedValue(error)
    const chat = useAiChatSession()
    chat.prompt.value = 'Retry me'

    expect(await chat.send('Empty')).toBe(false)
    expect(chat.sendErrorKey.value).toBe(expectedKey)
    expect(chat.prompt.value).toBe('Retry me')
  })

  it('keeps a new draft typed while the previous question is sending', async () => {
    let resolveResponse!: (value: Awaited<ReturnType<typeof streamAiChat>>) => void
    mockedChat.mockReturnValue(
      new Promise((resolve) => {
        resolveResponse = resolve
      }),
    )
    const chat = useAiChatSession()
    chat.prompt.value = 'First question'
    const pending = chat.send('Empty')
    chat.prompt.value = 'Next question'
    resolveResponse({
      requestId: 'r1',
      traceId: 't1',
      sessionId: 's1',
      promptCategory: 'OPERATIONS',
      promptDecision: 'APPROVED',
      modelName: 'test',
      answer: 'First answer',
      refusalReason: null,
      sources: [],
    })

    expect(await pending).toBe(true)
    expect(chat.prompt.value).toBe('Next question')
    expect(chat.messages.value.map((message) => message.content)).toEqual([
      'First question',
      'First answer',
    ])
  })

  it('keeps separate in-memory drafts for the current and another conversation', () => {
    const chat = useAiChatSession()
    chat.prompt.value = 'New conversation draft'
    chat.restore('s1', [], 'Empty')
    expect(chat.prompt.value).toBe('')

    chat.prompt.value = 'Existing conversation draft'
    chat.reset()
    expect(chat.prompt.value).toBe('New conversation draft')

    chat.restore('s1', [], 'Empty')
    expect(chat.prompt.value).toBe('Existing conversation draft')
    chat.reset(true)
    expect(chat.prompt.value).toBe('')
  })

  it('does not replace a newer draft when a sent question fails', async () => {
    let rejectResponse!: (reason: Error) => void
    mockedChat.mockReturnValue(new Promise((_resolve, reject) => (rejectResponse = reject)))
    const chat = useAiChatSession()
    chat.prompt.value = 'First question'
    const pending = chat.send('Empty')
    chat.prompt.value = 'Follow-up draft'
    rejectResponse(new Error('unavailable'))

    expect(await pending).toBe(false)
    expect(chat.prompt.value).toBe('Follow-up draft')
  })

  it('does not render a previous tenant response after reset', async () => {
    let resolveResponse!: (value: Awaited<ReturnType<typeof streamAiChat>>) => void
    mockedChat.mockReturnValue(
      new Promise((resolve) => {
        resolveResponse = resolve
      }),
    )
    const chat = useAiChatSession()
    chat.prompt.value = 'tenant A question'
    const pending = chat.send('Empty')

    useTenantStore().setTenantId('tb')
    chat.reset()
    resolveResponse({
      requestId: 'r1',
      traceId: 't1',
      sessionId: 's1',
      promptCategory: 'OPERATIONS',
      promptDecision: 'APPROVED',
      modelName: 'test',
      answer: 'tenant A answer',
      refusalReason: null,
      sources: [],
    })

    expect(await pending).toBe(false)
    expect(chat.messages.value).toEqual([])
    expect(chat.prompt.value).toBe('')
    expect(chat.sessionId.value).toBe('')
  })

  it('keeps persisted turn status distinct from an empty successful answer', () => {
    const chat = useAiChatSession()
    const time = '2026-09-30T00:00:00Z'
    const turn = (turnNo: number, status: 'IN_PROGRESS' | 'FAILED' | 'COMPLETE') => ({
      turnNo,
      contextVersion: 'v1' as const,
      prompt: `question ${turnNo}`,
      response: null,
      status,
      promptDecision: null,
      modelName: null,
      promptTokens: null,
      completionTokens: null,
      estimatedCostUsd: null,
      createdAt: time,
      completedAt: null,
      attachments: [],
    })
    chat.restore(
      'session-1',
      [turn(3, 'IN_PROGRESS'), turn(2, 'FAILED'), turn(1, 'COMPLETE')],
      'No answer',
    )

    expect(chat.messages.value.filter((message) => message.role === 'assistant')).toEqual([
      expect.objectContaining({ content: 'No answer', status: 'COMPLETE' }),
      expect.objectContaining({ content: '', status: 'FAILED' }),
      expect.objectContaining({ content: '', status: 'IN_PROGRESS' }),
    ])
  })

  it('restores the server decision on rejected and failed turns', () => {
    const chat = useAiChatSession()
    const time = '2026-09-30T00:00:00Z'
    const turn = (turnNo: number, status: 'REJECTED' | 'FAILED', promptDecision: string) => ({
      turnNo,
      contextVersion: 'v1' as const,
      prompt: `question ${turnNo}`,
      response: null,
      status,
      promptDecision,
      modelName: null,
      promptTokens: null,
      completionTokens: null,
      estimatedCostUsd: null,
      createdAt: time,
      completedAt: time,
      attachments: [],
    })
    chat.restore(
      'session-1',
      [
        turn(3, 'REJECTED', 'UNKNOWN'),
        turn(2, 'FAILED', 'FAILED'),
        turn(1, 'REJECTED', 'REJECTED_BUDGET'),
      ],
      'No answer',
    )

    expect(
      chat.messages.value
        .filter((message) => message.role === 'assistant')
        .map((message) => message.decision),
    ).toEqual(['REJECTED_BUDGET', 'FAILED', undefined])
  })

  it('shows deltas before completion and replaces them with the audited final answer', async () => {
    let resolveResponse!: (value: Awaited<ReturnType<typeof streamAiChat>>) => void
    mockedChat.mockImplementation(
      (_body, callbacks) =>
        new Promise((resolve) => {
          resolveResponse = resolve
          callbacks.onStarted('request-1')
          callbacks.onDelta('partial ')
        }),
    )
    const chat = useAiChatSession()
    chat.prompt.value = 'Status?'
    const pending = chat.send('Empty')
    await vi.waitFor(() =>
      expect(chat.messages.value[1]).toMatchObject({ content: 'partial ', status: 'IN_PROGRESS' }),
    )
    resolveResponse({
      requestId: 'request-1',
      traceId: 'trace-1',
      sessionId: 'session-1',
      promptCategory: 'OPERATIONS',
      promptDecision: 'APPROVED',
      modelName: 'test',
      answer: 'partial answer',
      refusalReason: null,
      sources: [],
    })
    expect(await pending).toBe(true)
    expect(chat.messages.value[1]).toMatchObject({ content: 'partial answer', status: 'COMPLETE' })
  })

  it('cancels an active request and keeps the draft', async () => {
    mockedChat.mockImplementation(
      (_body, callbacks, signal) =>
        new Promise((_resolve, reject) => {
          callbacks.onStarted('request-1')
          signal.addEventListener('abort', () => reject(new DOMException('Stopped', 'AbortError')))
        }),
    )
    const chat = useAiChatSession()
    chat.prompt.value = 'Status?'
    const pending = chat.send('Empty', undefined, 'Stopped')
    chat.stop()
    expect(await pending).toBe(false)
    expect(mockedCancel).toHaveBeenCalledWith('request-1', 'ta')
    expect(chat.prompt.value).toBe('Status?')
    expect(chat.messages.value[1]).toMatchObject({ content: 'Stopped', status: 'FAILED' })
    expect(chat.sendError.value).toBe(false)
  })

  it('reconciles an image turn after the SSE connection ends before completion', async () => {
    mockedCapabilities.mockResolvedValue({
      imageInput: true,
      maxImages: 4,
      maxImageBytes: 1024,
      maxTotalBytes: 4096,
    })
    mockedUpload.mockImplementation(async (_file, clientAttachmentId) => ({
      id: 'attachment-1',
      clientAttachmentId,
      status: 'DRAFT',
      mediaType: 'image/png',
      byteSize: 4,
      width: 1,
      height: 1,
      expiresAt: '2026-10-02T00:00:00Z',
    }))
    mockedChat.mockRejectedValue(new Error('stream lost before completed'))
    mockedTurnByClientId.mockResolvedValue({
      sessionId: 'session-1',
      turn: {
        turnNo: 1,
        contextVersion: 'v1',
        prompt: 'Analyze image',
        response: 'Recovered answer',
        status: 'COMPLETE',
        promptDecision: 'APPROVED',
        modelName: 'vision-model',
        promptTokens: 10,
        completionTokens: 5,
        estimatedCostUsd: 0.001,
        createdAt: '2026-10-02T00:00:00Z',
        completedAt: '2026-10-02T00:00:01Z',
        attachments: [],
      },
    })
    const chat = useAiChatSession()
    await chat.loadImageCapabilities()
    await chat.addImages([new File(['data'], 'screen.png', { type: 'image/png' })])
    chat.prompt.value = 'Analyze image'

    expect(await chat.send('Empty')).toBe(true)
    expect(mockedTurnByClientId).toHaveBeenCalledWith(expect.any(String))
    expect(chat.sessionId.value).toBe('session-1')
    expect(chat.messages.value[1]).toMatchObject({
      content: 'Recovered answer',
      status: 'COMPLETE',
      decision: 'APPROVED',
      modelName: 'vision-model',
    })
    expect(chat.pendingTurnId.value).toBe('')
  })

  it('blocks a duplicate image send while the server-side turn status is uncertain', async () => {
    mockedCapabilities.mockResolvedValue({
      imageInput: true,
      maxImages: 4,
      maxImageBytes: 1024,
      maxTotalBytes: 4096,
    })
    mockedUpload.mockImplementation(async (_file, clientAttachmentId) => ({
      id: 'attachment-1',
      clientAttachmentId,
      status: 'DRAFT',
      mediaType: 'image/png',
      byteSize: 4,
      width: 1,
      height: 1,
      expiresAt: '2026-10-02T00:00:00Z',
    }))
    mockedChat.mockRejectedValue(new Error('stream lost before completed'))
    mockedTurnByClientId.mockResolvedValue(null as never)
    const chat = useAiChatSession()
    await chat.loadImageCapabilities()
    await chat.addImages([new File(['data'], 'screen.png', { type: 'image/png' })])
    chat.prompt.value = 'Analyze image'

    expect(await chat.send('Empty')).toBe(false)
    expect(chat.pendingTurnId.value).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    )
    expect(chat.sendErrorKey.value).toBe('aiChat.imageStatusUnknown')
    chat.prompt.value = 'Try duplicate'
    expect(await chat.send('Empty')).toBe(false)
    expect(mockedChat).toHaveBeenCalledTimes(1)
  })

  it('detaches the old stream to background and unlocks the composer when switching conversations', async () => {
    let finishStream!: (res: unknown) => void
    mockedChat.mockImplementation(
      (_body, callbacks) =>
        new Promise((resolve) => {
          callbacks.onStarted('request-1')
          finishStream = resolve as (res: unknown) => void
        }),
    )
    const chat = useAiChatSession()
    chat.prompt.value = 'Old question'
    const pending = chat.send('Empty')

    chat.restore('new-session', [], 'Empty')

    expect(chat.sessionId.value).toBe('new-session')
    expect(chat.sending.value).toBe(false)
    expect(chat.messages.value).toEqual([])
    expect(mockedCancel).not.toHaveBeenCalled()
    expect(chat.backgroundStreams.value).toHaveLength(1)
    expect(chat.backgroundStreams.value[0].status).toBe('streaming')

    // 后台流完成后自动标记未读完成，切回后无损恢复
    finishStream({
      requestId: 'request-1',
      sessionId: 'old-session',
      promptDecision: 'APPROVED',
      answer: 'Background completed answer',
      sources: [],
    })
    expect(await pending).toBe(true)
    expect(chat.messages.value).toEqual([])
    expect(chat.backgroundStreams.value[0].status).toBe('completed')
    expect(chat.backgroundStreams.value[0].unread).toBe(true)

    expect(chat.attachBackgroundStream('old-session')).toBe(true)
    expect(chat.sessionId.value).toBe('old-session')
    expect(chat.messages.value.at(-1)?.content).toBe('Background completed answer')
  })

  it('切走后在流式生成中途切回，仍能继续接收后续 delta 并正常完成收尾', async () => {
    let emitDelta!: (text: string) => void
    let finishStream!: (res: unknown) => void
    mockedChat.mockImplementation(
      (_body, callbacks) =>
        new Promise((resolve) => {
          callbacks.onStarted('request-live')
          emitDelta = callbacks.onDelta
          finishStream = resolve as (res: unknown) => void
        }),
    )
    const chat = useAiChatSession()
    chat.prompt.value = 'Live mid-stream question'
    const pending = chat.send('Empty')

    emitDelta('前半段')
    // 切去其他会话，再立刻切回正在生成的会话
    chat.restore('other-session', [], 'Empty')
    const bgKey = chat.backgroundStreams.value[0].key
    expect(chat.attachBackgroundStream(bgKey)).toBe(true)
    expect(chat.sending.value).toBe(true)

    // 切回后继续收到增量与完成事件，不能卡死光标
    emitDelta('后半段')
    finishStream({
      requestId: 'request-live',
      sessionId: 'live-session',
      promptDecision: 'APPROVED',
      answer: '前半段后半段',
      sources: [],
    })
    expect(await pending).toBe(true)
    expect(chat.sending.value).toBe(false)
    expect(chat.sessionId.value).toBe('live-session')
    expect(chat.messages.value.at(-1)?.content).toBe('前半段后半段')
    expect(chat.messages.value.at(-1)?.status).toBe('COMPLETE')
  })

  it('records deduplicated stream status steps and regenerates the latest assistant answer', async () => {
    let callCount = 0
    mockedChat.mockImplementation(async (_body, callbacks) => {
      callCount += 1
      callbacks.onStarted(`req-${callCount}`)
      callbacks.onStatus?.({
        phase: 'TOOL_CALL',
        step: 'getWorkflowRunProgress',
        targetType: 'WORKFLOW_RUN',
        targetId: '1024',
      })
      callbacks.onStatus?.({
        phase: 'TOOL_CALL',
        step: 'getWorkflowRunProgress',
        targetType: 'WORKFLOW_RUN',
        targetId: '1024',
      })
      callbacks.onStatus?.({ phase: 'MODEL_GENERATING', step: 'generatingAnswer' })
      return {
        requestId: `req-${callCount}`,
        sessionId: 'sess-regen',
        answer: `Answer ${callCount}`,
        promptDecision: 'APPROVED',
        sources: [],
      } as never
    })

    const chat = useAiChatSession()
    chat.prompt.value = 'Why did run 1024 stall?'
    expect(await chat.send('Empty', 'workflow-run')).toBe(true)
    expect(chat.messages.value).toHaveLength(2)
    expect(chat.messages.value[1].traceSteps).toEqual([
      {
        phase: 'TOOL_CALL',
        step: 'getWorkflowRunProgress',
        targetType: 'WORKFLOW_RUN',
        targetId: '1024',
      },
      { phase: 'MODEL_GENERATING', step: 'generatingAnswer' },
    ])

    const ok = await chat.regenerate('req-1', 'Empty', 'workflow-run')
    expect(ok).toBe(true)
    expect(chat.messages.value).toHaveLength(2)
    expect(chat.messages.value[1].content).toBe('Answer 2')
    expect(mockedChat).toHaveBeenCalledTimes(2)
  })

  it('aborts an active stream immediately on abortStream so switching sessions is never blocked', async () => {
    let abortSignal: AbortSignal | undefined
    let rejectStream: ((error: unknown) => void) | undefined
    mockedChat.mockImplementation(
      (_body, callbacks, signal) =>
        new Promise((_resolve, reject) => {
          abortSignal = signal
          rejectStream = reject
          callbacks.onStarted('req-switch')
          callbacks.onDelta('partial answer')
        }),
    )

    const chat = useAiChatSession()
    chat.prompt.value = 'Continue previous conversation'
    const pending = chat.send('Empty')
    expect(chat.sending.value).toBe(true)

    chat.abortStream()
    expect(chat.sending.value).toBe(false)
    expect(abortSignal?.aborted).toBe(true)
    expect(mockedCancel).toHaveBeenCalledWith('req-switch', 'ta')

    chat.restore(
      'sess-other',
      [
        {
          turnNo: 1,
          prompt: 'History question',
          response: 'History answer\n\n参考来源: 06-failure-root-causes.md, 08-alert-triage.md',
          promptDecision: 'APPROVED',
          modelName: 'gpt-test',
          status: 'COMPLETE',
          attachments: [],
        } as never,
      ],
      'Empty',
    )

    rejectStream?.(new DOMException('Aborted', 'AbortError'))
    expect(await pending).toBe(false)
    expect(chat.sessionId.value).toBe('sess-other')
    expect(chat.sending.value).toBe(false)
    expect(chat.messages.value[1]?.content).toBe('History answer')
    expect(chat.messages.value[1]?.sources).toEqual([
      { source: '06-failure-root-causes.md' },
      { source: '08-alert-triage.md' },
    ])
  })

  it('recalls a user message into the draft and stops an in-flight stream', async () => {
    let rejectStream: ((error: unknown) => void) | undefined
    mockedChat.mockImplementation(
      (_body, callbacks) =>
        new Promise((_resolve, reject) => {
          rejectStream = reject
          callbacks.onStarted('req-recall')
        }),
    )

    const chat = useAiChatSession()
    expect(chat.recallUserMessage('missing-id')).toBeNull()

    chat.prompt.value = '  Why did job 88 fail?  '
    const pending = chat.send('Empty')
    const userMessageId = chat.messages.value[0].id

    const recalled = chat.recallUserMessage(userMessageId)
    expect(recalled).toBe('Why did job 88 fail?')
    expect(chat.prompt.value).toBe('Why did job 88 fail?')
    expect(chat.messages.value).toHaveLength(0)

    rejectStream?.(new DOMException('Aborted', 'AbortError'))
    expect(await pending).toBe(false)
  })

  it('多轮对话中撤销中间或首轮提问时，仅移除该轮问答并保留其余轮次', () => {
    const chat = useAiChatSession()
    chat.messages.value = [
      { id: 'u1', role: 'user', content: '第一问' },
      { id: 'a1', role: 'assistant', content: '第一答' },
      { id: 'u2', role: 'user', content: '第二问' },
      { id: 'a2', role: 'assistant', content: '第二答' },
      { id: 'u3', role: 'user', content: '第三问' },
      { id: 'a3', role: 'assistant', content: '第三答' },
    ]

    const recalled = chat.recallUserMessage('u2')
    expect(recalled).toBe('第二问')
    expect(chat.prompt.value).toBe('第二问')
    expect(chat.messages.value.map((item) => item.id)).toEqual(['u1', 'a1', 'u3', 'a3'])
  })
})
