import { ElMessage } from 'element-plus'
import type { ComputedRef, Ref } from 'vue'
import type { AiChatMessage } from '@/composables/useAiChatSession'
import { buildAnswerMarkdown, buildConversationMarkdown, downloadTextFile } from '@/utils/aiExport'
import { copyText } from '@/utils/clipboard'

export interface UseAiChatExportOptions {
  messages: Ref<AiChatMessage[]>
  sessionId: Ref<string>
  activeConversationTitle: ComputedRef<string>
  messageBody: (item: AiChatMessage) => string
  t: (key: string) => string
}

/** 封装完整 AI 对话页的单条/整会话 Markdown 导出与会话深链复制。 */
export function useAiChatExport(options: UseAiChatExportOptions) {
  function exportAssistantMessage(item: AiChatMessage) {
    const body = options.messageBody(item)
    if (!body) return
    const idx = options.messages.value.findIndex((m) => m.id === item.id)
    const prevUser =
      idx > 0 && options.messages.value[idx - 1]?.role === 'user'
        ? options.messages.value[idx - 1]
        : null
    const md = buildAnswerMarkdown({
      question: prevUser?.content,
      answer: body,
      modelName: item.modelName,
      sources: item.sources,
    })
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)
    if (downloadTextFile(`ai-answer-${stamp}.md`, md, 'text/markdown;charset=utf-8')) {
      ElMessage.success(options.t('aiChat.answerExported'))
    }
  }

  function exportConversationMarkdown() {
    if (!options.messages.value.length) return
    const md = buildConversationMarkdown({
      title: options.activeConversationTitle.value,
      messages: options.messages.value,
    })
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)
    if (downloadTextFile(`ai-chat-${stamp}.md`, md, 'text/markdown;charset=utf-8')) {
      ElMessage.success(options.t('aiChat.answerExported'))
    }
  }

  async function copySessionLink() {
    if (!options.sessionId.value || typeof window === 'undefined') return
    const url = `${window.location.origin}/system/ai-chat?session=${encodeURIComponent(options.sessionId.value)}`
    const ok = await copyText(url)
    if (ok) {
      ElMessage.success(options.t('aiChat.sessionLinkCopied'))
    } else {
      ElMessage.error(options.t('aiChat.sessionLinkCopyFailed'))
    }
  }

  return {
    exportAssistantMessage,
    exportConversationMarkdown,
    copySessionLink,
  }
}
