import type { Ref } from 'vue'

/** 编辑会话作用域：记录打开编辑器时的租户、账号与会话代次，避免跨租户或换号后写回旧目标。 */
export interface EditorScope {
  tenantId: string
  username: string
  session: number
}

export interface EditorScopeDeps {
  tenantId: () => string | undefined
  username: () => string | undefined
  isLoggedIn: () => boolean
  profileLoaded: () => boolean
  canRead: Ref<boolean>
  canMutate: Ref<boolean>
  authSessionCurrent: () => boolean
  currentSession: () => number
  templateDialogVisible: Ref<boolean>
  channelDialogVisible: Ref<boolean>
}

/**
 * 模板与通道两个编辑器共用同一套「上下文是否仍然有效」判定。
 * 返回的方法都读取调用时刻的最新状态，不做缓存。
 */
export function createEditorScopeGuard(deps: EditorScopeDeps) {
  // 与调用方共享可变引用：编辑器开关直接写这两个槽位，用对象包一层保持 let 语义。
  const slots: { template: EditorScope | null; channel: EditorScope | null } = {
    template: null,
    channel: null,
  }

  function contextValid() {
    return (
      Boolean(deps.tenantId()) &&
      Boolean(deps.username()) &&
      deps.isLoggedIn() &&
      deps.profileLoaded() &&
      deps.canRead.value &&
      deps.canMutate.value &&
      deps.authSessionCurrent()
    )
  }

  function newContextScope(): EditorScope | null {
    const tenantId = deps.tenantId()
    const username = deps.username()
    if (!tenantId || !username) return null
    return {
      tenantId,
      username,
      session: deps.currentSession(),
    }
  }

  function contextIsCurrent(scope: EditorScope) {
    return (
      scope.tenantId === deps.tenantId() &&
      scope.username === deps.username() &&
      scope.session === deps.currentSession() &&
      contextValid()
    )
  }

  function editorIsCurrent(scope: EditorScope | null, kind: 'template' | 'channel') {
    const current = kind === 'template' ? slots.template : slots.channel
    const visible =
      kind === 'template' ? deps.templateDialogVisible.value : deps.channelDialogVisible.value
    return scope !== null && scope === current && visible && contextIsCurrent(scope)
  }

  function captureReadSession() {
    return { username: deps.username(), session: deps.currentSession() }
  }

  function readSessionIsCurrent(scope: ReturnType<typeof captureReadSession>) {
    return (
      scope.session === deps.currentSession() &&
      scope.username === deps.username() &&
      deps.isLoggedIn() &&
      deps.profileLoaded() &&
      deps.canRead.value &&
      deps.authSessionCurrent()
    )
  }

  return {
    slots,
    newContextScope,
    contextIsCurrent,
    editorIsCurrent,
    captureReadSession,
    readSessionIsCurrent,
  }
}
