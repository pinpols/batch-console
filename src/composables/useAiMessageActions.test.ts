import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { effectScope, ref } from 'vue'

const copyTextMock = vi.fn()
const successMock = vi.fn()
const errorMock = vi.fn()

vi.mock('@/utils/clipboard', () => ({
  copyText: (...args: unknown[]) => copyTextMock(...args),
}))
vi.mock('element-plus', () => ({
  ElMessage: {
    success: (...args: unknown[]) => successMock(...args),
    error: (...args: unknown[]) => errorMock(...args),
  },
}))

import { useAiMessageActions } from './useAiMessageActions'
import type { AiChatMessage } from './useAiChatSession'

function createActions(overrides: Partial<Parameters<typeof useAiMessageActions>[0]> = {}) {
  const prompt = ref('为什么失败？')
  const quotedText = ref('')
  const enqueue = vi.fn(() => true)
  const editQueued = vi.fn()
  const clearSelectionQuote = vi.fn()
  const focusComposer = vi.fn()
  const scope = effectScope()
  const actions = scope.run(() =>
    useAiMessageActions({
      t: (key) => key,
      prompt,
      quotedText,
      canQueueDraft: () => true,
      enqueue,
      editQueued,
      clearSelectionQuote,
      focusComposer,
      getSummaryContextLabel: () => '运行 #42',
      ...overrides,
    }),
  )
  if (!actions) throw new Error('expected actions')
  return {
    actions,
    prompt,
    quotedText,
    enqueue,
    editQueued,
    clearSelectionQuote,
    focusComposer,
    stop: () => scope.stop(),
  }
}

describe('useAiMessageActions', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    copyTextMock.mockReset()
    successMock.mockReset()
    errorMock.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('copies user/assistant messages and resets copiedMessageId after timeout', async () => {
    copyTextMock.mockResolvedValue(true)
    const { actions, stop } = createActions()
    const userMsg: AiChatMessage = { id: 'u1', role: 'user', content: '查运行 #42' }
    const aiMsg: AiChatMessage = { id: 'a1', role: 'assistant', content: '节点 A 失败' }

    await actions.copyUserMessage(userMsg)
    expect(actions.copiedMessageId.value).toBe('u1')
    expect(successMock).toHaveBeenCalledWith('aiChat.questionCopied')

    await actions.copyAssistantMessage(aiMsg)
    expect(actions.copiedMessageId.value).toBe('a1')
    expect(successMock).toHaveBeenCalledWith('aiChat.answerCopied')

    vi.advanceTimersByTime(1900)
    expect(actions.copiedMessageId.value).toBe('')
    stop()
  })

  it('reports copy errors for user, assistant and troubleshoot summary', async () => {
    copyTextMock.mockResolvedValue(false)
    const { actions, stop } = createActions()
    const msg: AiChatMessage = { id: 'a2', role: 'assistant', content: '卡在工作流运行 #42' }

    await actions.copyUserMessage(msg)
    await actions.copyAssistantMessage(msg)
    await actions.copyTroubleshootSummary(msg)
    expect(errorMock).toHaveBeenCalledTimes(3)

    copyTextMock.mockResolvedValue(true)
    await actions.copyTroubleshootSummary(msg)
    expect(successMock).toHaveBeenCalledWith('aiChat.summaryCopied')
    stop()
  })

  it('detects diagnostic summary presence from diagnosis card or entity links', () => {
    const { actions, stop } = createActions()
    expect(
      actions.hasDiagnosticSummary({
        id: 'm1',
        role: 'assistant',
        content: '普通说明',
      }),
    ).toBe(false)
    expect(
      actions.hasDiagnosticSummary({
        id: 'm2',
        role: 'assistant',
        content: '请查看工作流运行 #101 的阻塞节点',
      }),
    ).toBe(true)
    stop()
  })

  it('applies quoted selection, queues drafts with quote, and edits queued drafts', () => {
    const {
      actions,
      prompt,
      quotedText,
      enqueue,
      editQueued,
      clearSelectionQuote,
      focusComposer,
      stop,
    } = createActions()

    actions.applyQuotedSelection('节点 STEP_1 超时')
    expect(quotedText.value).toBe('节点 STEP_1 超时')
    expect(clearSelectionQuote).toHaveBeenCalledTimes(1)
    expect(focusComposer).toHaveBeenCalledTimes(1)

    actions.queueCurrentDraft()
    expect(enqueue).toHaveBeenCalledTimes(1)
    expect(prompt.value).toBe('')
    expect(quotedText.value).toBe('')

    actions.editQueuedDraft()
    expect(editQueued).toHaveBeenCalledTimes(1)
    expect(focusComposer).toHaveBeenCalledTimes(2)
    stop()
  })

  it('skips queuing when canQueueDraft returns false', () => {
    const { actions, enqueue, stop } = createActions({ canQueueDraft: () => false })
    actions.queueCurrentDraft()
    expect(enqueue).not.toHaveBeenCalled()
    stop()
  })
})
