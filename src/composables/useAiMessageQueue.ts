import { ref, type Ref } from 'vue'

/**
 * 单条「下一条待发」消息队列（对标 Claude / ChatGPT 流式生成中提前输入并自动续发体验）：
 * - 仅保留 1 条待发追问，避免误触连续排队消耗配额；
 * - 本轮成功完成后自动取出并续发；若本轮失败、被手动停止或进入只读/不可用态，则安全退回草稿箱而非静默丢弃。
 */
export function useAiMessageQueue(promptRef: Ref<string>) {
  const queuedPrompt = ref('')

  function enqueue(text: string): boolean {
    const clean = text.trim()
    if (!clean) return false
    queuedPrompt.value = clean
    return true
  }

  function editQueued() {
    if (!queuedPrompt.value) return
    const current = promptRef.value.trim()
    promptRef.value = current ? `${queuedPrompt.value}\n${current}` : queuedPrompt.value
    queuedPrompt.value = ''
  }

  function clearQueued() {
    queuedPrompt.value = ''
  }

  function consumeOnTurnSettled(options: { succeeded: boolean; disabled: boolean }): string | null {
    const next = queuedPrompt.value.trim()
    if (!next) return null
    queuedPrompt.value = ''
    if (!options.succeeded || options.disabled) {
      if (!promptRef.value.trim()) {
        promptRef.value = next
      }
      return null
    }
    return next
  }

  return {
    queuedPrompt,
    enqueue,
    editQueued,
    clearQueued,
    consumeOnTurnSettled,
  }
}
