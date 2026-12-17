import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import {
  DEFAULT_DRAFT_SCHEMA_VERSION,
  DEFAULT_DRAFT_TTL_MS,
  MAX_DRAFTS_PER_PREFIX,
  pruneAllExpiredDrafts,
  pruneDraftPrefix,
} from '@/composables/useLocalPreference'
import { parseJsonSafe } from '@/utils/safeJson'
import type { DesignerSnapshot } from '../types'

export interface DesignerLocalDraft {
  version?: number
  savedAt: number
  expiresAt?: number
  snapshot: DesignerSnapshot
  meta: {
    workflowCode: string
    workflowName: string
  }
  layoutDirection: 'TB' | 'LR'
}

interface DraftStoreAdapter {
  dirty: boolean
  editable: boolean
  nodes: readonly unknown[]
  snapshot: DesignerSnapshot
  meta: {
    workflowCode: string
    workflowName: string
  }
  replaceGraphFromJson: (snap: DesignerSnapshot) => boolean
  setMeta: (patch: { workflowCode?: string; workflowName?: string }) => void
}

const AUTO_SAVE_DELAY_MS = 800

function isValidDraft(raw: unknown): raw is DesignerLocalDraft {
  if (!raw || typeof raw !== 'object') return false
  const candidate = raw as Record<string, unknown>
  if (typeof candidate.savedAt !== 'number' || !Number.isFinite(candidate.savedAt)) return false
  const snap = candidate.snapshot as Record<string, unknown> | null
  if (!snap || typeof snap !== 'object') return false
  if (!Array.isArray(snap.nodes) || !Array.isArray(snap.edges)) return false
  if (candidate.layoutDirection !== 'TB' && candidate.layoutDirection !== 'LR') return false
  return true
}

function readDraftFromStorage(key: string): DesignerLocalDraft | null {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed: unknown = parseJsonSafe(raw)
    if (!isValidDraft(parsed)) {
      removeDraftFromStorage(key)
      return null
    }
    if (parsed.version != null && parsed.version !== DEFAULT_DRAFT_SCHEMA_VERSION) {
      removeDraftFromStorage(key)
      return null
    }
    const expiresAt = parsed.expiresAt ?? parsed.savedAt + DEFAULT_DRAFT_TTL_MS
    if (Date.now() > expiresAt) {
      removeDraftFromStorage(key)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function writeDraftToStorage(key: string, draft: DesignerLocalDraft): boolean {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return false
  pruneDraftPrefix(
    STORAGE_KEYS.designerLocalDraftPrefix,
    MAX_DRAFTS_PER_PREFIX,
    DEFAULT_DRAFT_SCHEMA_VERSION,
  )
  const serialized = JSON.stringify(draft)
  try {
    localStorage.setItem(key, serialized)
    return true
  } catch {
    pruneAllExpiredDrafts()
    try {
      localStorage.setItem(key, serialized)
      return true
    } catch {
      return false
    }
  }
}

function removeDraftFromStorage(key: string) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return
  try {
    localStorage.removeItem(key)
  } catch {
    // 隐私模式或存储受限时忽略清理异常
  }
}

export function formatDraftTime(timestamp: number): string {
  const date = new Date(timestamp)
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

/**
 * 工作流编排设计器本地草稿管理：
 * - 按 `tenantId + workflowId/new` 隔离暂存至 localStorage，不污染后端正式定义；
 * - 画布有未保存改动时节流自动暂存，退出确认时立即同步一次；
 * - 重新进入同页若存在与当前基线不同的本地草稿，提供一键恢复或丢弃；
 * - 成功保存到服务端后自动清理对应本地草稿。
 */
export function useDesignerLocalDraft(options: {
  tenantId: Ref<string>
  workflowId: Ref<number | null>
  layoutDirection: Ref<'TB' | 'LR'>
  store: DraftStoreAdapter
  onRestored?: () => void
}) {
  const { tenantId, workflowId, layoutDirection, store, onRestored } = options
  const pendingDraft = ref<DesignerLocalDraft | null>(null)
  let autoSaveTimer: ReturnType<typeof setTimeout> | null = null

  const draftKey = computed(() => {
    const scope = workflowId.value == null ? 'new' : String(workflowId.value)
    return `${STORAGE_KEYS.designerLocalDraftPrefix}${tenantId.value || 'default'}:${scope}`
  })

  function cancelAutoSave() {
    if (autoSaveTimer != null) {
      clearTimeout(autoSaveTimer)
      autoSaveTimer = null
    }
  }

  function saveCurrentDraft(): boolean {
    cancelAutoSave()
    if (!store.editable || store.nodes.length === 0) return false
    const now = Date.now()
    const payload: DesignerLocalDraft = {
      version: DEFAULT_DRAFT_SCHEMA_VERSION,
      savedAt: now,
      expiresAt: now + DEFAULT_DRAFT_TTL_MS,
      snapshot: store.snapshot,
      meta: {
        workflowCode: store.meta.workflowCode,
        workflowName: store.meta.workflowName,
      },
      layoutDirection: layoutDirection.value,
    }
    return writeDraftToStorage(draftKey.value, payload)
  }

  function checkPendingDraft() {
    const stored = readDraftFromStorage(draftKey.value)
    if (!stored || stored.snapshot.nodes.length === 0) {
      pendingDraft.value = null
      return
    }
    const currentJson = JSON.stringify(store.snapshot)
    const draftJson = JSON.stringify(stored.snapshot)
    if (currentJson === draftJson) {
      removeDraftFromStorage(draftKey.value)
      pendingDraft.value = null
      return
    }
    pendingDraft.value = stored
  }

  function restorePendingDraft(): boolean {
    const draft = pendingDraft.value
    if (!draft) return false
    const applied = store.replaceGraphFromJson(draft.snapshot)
    if (!applied) return false
    layoutDirection.value = draft.layoutDirection
    if (workflowId.value == null && (draft.meta.workflowCode || draft.meta.workflowName)) {
      store.setMeta({
        workflowCode: draft.meta.workflowCode,
        workflowName: draft.meta.workflowName,
      })
    }
    pendingDraft.value = null
    onRestored?.()
    return true
  }

  function discardPendingDraft() {
    cancelAutoSave()
    removeDraftFromStorage(draftKey.value)
    pendingDraft.value = null
  }

  function clearDraftForScope(scope: number | 'new') {
    cancelAutoSave()
    const key = `${STORAGE_KEYS.designerLocalDraftPrefix}${tenantId.value || 'default'}:${scope}`
    removeDraftFromStorage(key)
    if (key === draftKey.value) {
      pendingDraft.value = null
    }
  }

  function clearCurrentDraft() {
    clearDraftForScope(workflowId.value == null ? 'new' : workflowId.value)
  }

  watch(
    () => [store.dirty, store.snapshot, layoutDirection.value] as const,
    ([dirty]) => {
      cancelAutoSave()
      if (!dirty || !store.editable || store.nodes.length === 0) return
      autoSaveTimer = setTimeout(() => {
        saveCurrentDraft()
      }, AUTO_SAVE_DELAY_MS)
    },
    { deep: false },
  )

  onBeforeUnmount(() => {
    cancelAutoSave()
  })

  return {
    draftKey,
    pendingDraft,
    saveCurrentDraft,
    checkPendingDraft,
    restorePendingDraft,
    discardPendingDraft,
    clearCurrentDraft,
    clearDraftForScope,
  }
}
