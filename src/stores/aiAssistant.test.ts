import { describe, expect, it } from 'vitest'
import { useAiAssistantStore } from './aiAssistant'

describe('useAiAssistantStore', () => {
  it('支持写入白名单对象引用递增序号，并在清理后置空', () => {
    const store = useAiAssistantStore()
    store.clearReference()
    const before = store.requestSeq

    store.openWithReference({
      objectType: 'DEAD_LETTER',
      objectId: '77',
      label: '死信任务 #77',
      prompt: '排查死信 #77',
    })

    expect(store.requestSeq).toBe(before + 1)
    expect(store.activeReference).toEqual({
      objectType: 'DEAD_LETTER',
      objectId: '77',
      label: '死信任务 #77',
      prompt: '排查死信 #77',
    })

    store.clearReference()
    expect(store.activeReference).toBeNull()
  })
})
