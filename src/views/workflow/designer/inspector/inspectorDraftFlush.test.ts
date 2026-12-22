import { describe, expect, it, vi } from 'vitest'
import { createInspectorDraftFlush } from './inspectorDraftFlush'

describe('createInspectorDraftFlush', () => {
  it('仅当前节点、可编辑且存在草稿时应用一次', () => {
    const apply = vi.fn()
    const state = { current: true, readonly: false, draft: true }
    const flush = createInspectorDraftFlush({
      isCurrent: () => state.current,
      readonly: () => state.readonly,
      hasDraft: () => state.draft,
      apply,
    })
    flush()
    expect(apply).toHaveBeenCalledOnce()

    apply.mockClear()
    state.current = false
    flush()
    state.current = true
    state.readonly = true
    flush()
    state.readonly = false
    state.draft = false
    flush()
    expect(apply).not.toHaveBeenCalled()

    state.draft = true
    flush()
    expect(apply).toHaveBeenCalledOnce()
  })
})
