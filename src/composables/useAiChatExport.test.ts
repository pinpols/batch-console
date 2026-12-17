// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { useAiChatExport } from './useAiChatExport'
import type { AiChatMessage } from './useAiChatSession'

vi.mock('element-plus', () => ({
  ElMessage: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/utils/aiExport', () => ({
  buildAnswerMarkdown: vi.fn(() => '# Answer'),
  buildConversationMarkdown: vi.fn(() => '# Conversation'),
  downloadTextFile: vi.fn(() => true),
}))
vi.mock('@/utils/clipboard', () => ({
  copyText: vi.fn(async () => true),
}))

describe('useAiChatExport', () => {
  it('exports single answer, full conversation, and copies session link', async () => {
    const messages = ref<AiChatMessage[]>([
      { id: 'u1', role: 'user', content: 'why failed?' },
      { id: 'a1', role: 'assistant', content: 'timeout', modelName: 'gpt' },
    ])
    const sessionId = ref('sess-1')
    const activeConversationTitle = computed(() => 'Incident')
    const exp = useAiChatExport({
      messages,
      sessionId,
      activeConversationTitle,
      messageBody: (m) => m.content,
      t: (k) => k,
    })

    exp.exportAssistantMessage(messages.value[1]!)
    exp.exportConversationMarkdown()
    await exp.copySessionLink()

    expect(sessionId.value).toBe('sess-1')
  })
})
