import { onScopeDispose, ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import type { AiChatMessage } from './useAiChatSession'
import { copyText } from '@/utils/clipboard'
import { aiMessageBody } from '@/utils/aiMessagePresentation'
import { extractAiMessageEntityLinks } from '@/utils/aiMessageLinks'
import { formatAiTroubleshootSummary } from '@/utils/aiTroubleshootSummary'
import { formatQuotedAiPrompt } from '@/composables/useAiSelectionQuote'

interface UseAiMessageActionsOptions {
  t: (key: string, params?: Record<string, unknown>) => string
  prompt: Ref<string>
  quotedText: Ref<string>
  canQueueDraft: () => boolean
  enqueue: (text: string) => boolean
  editQueued: () => void
  clearSelectionQuote: () => void
  focusComposer: () => void
  getSummaryContextLabel: () => string | undefined
  isMobile?: () => boolean
}

/**
 * 复用 AI 对话页与悬浮抽屉共享的消息复制、排障摘要复制、引用追问与消息排队动作。
 */
export function useAiMessageActions(options: UseAiMessageActionsOptions) {
  const copiedMessageId = ref('')
  let copiedTimer: ReturnType<typeof setTimeout> | null = null

  function clearCopiedTimer() {
    if (copiedTimer) {
      clearTimeout(copiedTimer)
      copiedTimer = null
    }
  }

  function markMessageCopied(messageId: string) {
    copiedMessageId.value = messageId
    clearCopiedTimer()
    copiedTimer = setTimeout(() => {
      copiedMessageId.value = ''
    }, 1800)
  }

  function messageBody(message: AiChatMessage): string {
    return aiMessageBody(message, options.t)
  }

  function hasDiagnosticSummary(message: AiChatMessage): boolean {
    if (message.diagnosis) return true
    const mobile = options.isMobile ? options.isMobile() : false
    return extractAiMessageEntityLinks(messageBody(message), { mobile }).length > 0
  }

  async function copyUserMessage(item: AiChatMessage) {
    const ok = await copyText(messageBody(item))
    if (ok) {
      markMessageCopied(item.id)
      ElMessage.success(options.t('aiChat.questionCopied'))
    } else {
      ElMessage.error(options.t('aiChat.answerCopyFailed'))
    }
  }

  async function copyAssistantMessage(item: AiChatMessage) {
    const ok = await copyText(messageBody(item))
    if (ok) {
      markMessageCopied(item.id)
      ElMessage.success(options.t('aiChat.answerCopied'))
    } else {
      ElMessage.error(options.t('aiChat.answerCopyFailed'))
    }
  }

  async function copyTroubleshootSummary(item: AiChatMessage) {
    const summary = formatAiTroubleshootSummary(item, {
      contextLabel: options.getSummaryContextLabel(),
      mobile: options.isMobile ? options.isMobile() : false,
      t: options.t,
    })
    const ok = await copyText(summary)
    if (ok) ElMessage.success(options.t('aiChat.summaryCopied'))
    else ElMessage.error(options.t('aiChat.answerCopyFailed'))
  }

  function applyQuotedSelection(text: string) {
    options.quotedText.value = text
    options.clearSelectionQuote()
    if (typeof window !== 'undefined') {
      window.getSelection()?.removeAllRanges()
    }
    options.focusComposer()
  }

  function queueCurrentDraft() {
    if (!options.canQueueDraft()) return
    const nextText = options.quotedText.value
      ? formatQuotedAiPrompt(options.quotedText.value, options.prompt.value)
      : options.prompt.value
    if (options.enqueue(nextText)) {
      options.prompt.value = ''
      options.quotedText.value = ''
      options.clearSelectionQuote()
    }
  }

  function editQueuedDraft() {
    options.editQueued()
    options.focusComposer()
  }

  onScopeDispose(() => {
    clearCopiedTimer()
  })

  return {
    copiedMessageId,
    messageBody,
    hasDiagnosticSummary,
    copyUserMessage,
    copyAssistantMessage,
    copyTroubleshootSummary,
    applyQuotedSelection,
    queueCurrentDraft,
    editQueuedDraft,
  }
}
