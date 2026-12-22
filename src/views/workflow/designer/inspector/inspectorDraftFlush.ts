/** 生成节点表单的草稿提交器：仅当前节点、可编辑且存在草稿时才应用。 */
export function createInspectorDraftFlush(options: {
  isCurrent: () => boolean
  readonly: () => boolean
  hasDraft: () => boolean
  apply: () => void
}): () => void {
  return function flushDraft() {
    if (!options.isCurrent() || options.readonly() || !options.hasDraft()) return
    options.apply()
  }
}
