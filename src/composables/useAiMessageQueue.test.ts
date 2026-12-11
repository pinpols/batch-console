import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { useAiMessageQueue } from './useAiMessageQueue'

describe('useAiMessageQueue', () => {
  it('支持排队、编辑回填与本轮成功后自动取出下一条追问', () => {
    const prompt = ref('')
    const queue = useAiMessageQueue(prompt)

    expect(queue.enqueue('   ')).toBe(false)
    expect(queue.enqueue('继续查下游节点影响范围')).toBe(true)
    expect(queue.queuedPrompt.value).toBe('继续查下游节点影响范围')

    queue.editQueued()
    expect(queue.queuedPrompt.value).toBe('')
    expect(prompt.value).toBe('继续查下游节点影响范围')

    expect(queue.enqueue('核对死信重放安全条件')).toBe(true)
    const next = queue.consumeOnTurnSettled({ succeeded: true, disabled: false })
    expect(next).toBe('核对死信重放安全条件')
    expect(queue.queuedPrompt.value).toBe('')
  })

  it('本轮失败或只读时取消自动发送并将排队内容安全退回草稿箱', () => {
    const prompt = ref('')
    const queue = useAiMessageQueue(prompt)

    queue.enqueue('核对失败分片日志')
    const next = queue.consumeOnTurnSettled({ succeeded: false, disabled: false })
    expect(next).toBeNull()
    expect(queue.queuedPrompt.value).toBe('')
    expect(prompt.value).toBe('核对失败分片日志')
  })
})
