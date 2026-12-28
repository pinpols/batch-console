import { defineStore } from 'pinia'
import { registerTenantContextReader } from '@/utils/tenantContext'
import { ref, watch } from 'vue'
import { currentAuthSession, isSharedAuthRevisionCurrent } from '@/api/authSession'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { readCompositionGuard } from '@/utils/compositionGuard'
import { safeParseJson } from '@/utils/safeJson'

const MAX_RECENT_TENANTS = 5

function loadRecentTenants(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.recentTenants)
    if (!raw) return []
    const parsed = safeParseJson(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, MAX_RECENT_TENANTS)
  } catch {
    return []
  }
}

export const useTenantStore = defineStore('tenant', () => {
  readCompositionGuard()
  const tenantId = ref(localStorage.getItem(STORAGE_KEYS.tenantId) ?? '')
  const recentTenantIds = ref<string[]>(loadRecentTenants())
  const changeGuards = new Map<symbol, { hasChanges: () => boolean; revision: () => number }>()
  let guardRevision = 0
  const revision = ref(0)
  const tenantSwitchPending = ref(false)
  const tenantSwitching = ref(false)
  const tenantSwitchError = ref<{ targetTenantId: string; previousTenantId: string } | null>(null)
  watch(
    tenantId,
    () => {
      revision.value += 1
    },
    { flush: 'sync' },
  )

  function recordRecentTenant(id: string) {
    const val = id.trim()
    if (!val) return
    const next = [val, ...recentTenantIds.value.filter((item) => item !== val)].slice(
      0,
      MAX_RECENT_TENANTS,
    )
    recentTenantIds.value = next
    try {
      localStorage.setItem(STORAGE_KEYS.recentTenants, JSON.stringify(next))
    } catch {
      /* 存储受限时静默降级为内存最近列表 */
    }
  }

  function setTenantSwitching(switching: boolean) {
    tenantSwitching.value = switching
  }

  function setTenantSwitchError(err: { targetTenantId: string; previousTenantId: string } | null) {
    tenantSwitchError.value = err
  }

  function clearTenantSwitchError() {
    tenantSwitchError.value = null
  }

  function setTenantId(id: string) {
    const val = id.trim()
    // 持久化默认租户供新标签和下次加载初始化。
    if (val) {
      localStorage.setItem(STORAGE_KEYS.tenantId, val)
      recordRecentTenant(val)
    } else {
      localStorage.removeItem(STORAGE_KEYS.tenantId)
    }
    tenantId.value = val
  }

  /** 注册当前页面或表单的未保存状态；返回的函数在作用域结束时注销。 */
  function registerTenantChangeGuard(
    hasChanges: () => boolean,
    revision: () => number = () => 0,
  ): () => void {
    const key = Symbol('tenant-change-guard')
    changeGuards.set(key, { hasChanges, revision })
    guardRevision += 1
    return () => {
      if (changeGuards.delete(key)) guardRevision += 1
    }
  }

  /** 仅供交互式切换使用；认证与首次初始化仍使用同步 setTenantId。 */
  async function requestTenantSwitch(
    id: string,
    confirm: () => Promise<boolean>,
    onDraftChanged?: () => void,
    options?: { beforeCommit?: () => Promise<boolean | void> },
  ): Promise<boolean> {
    if (typeof id !== 'string') return false
    const next = id.trim()
    if (
      !next ||
      next === tenantId.value ||
      tenantSwitchPending.value ||
      tenantSwitching.value ||
      !isSharedAuthRevisionCurrent()
    )
      return false
    const expectedTenantRevision = revision.value
    const expectedGuardRevision = guardRevision
    const expectedSession = currentAuthSession()
    tenantSwitchPending.value = true
    try {
      const guards = [...changeGuards.values()]
      const draftRevisions = guards.map((guard) => guard.revision())
      const composition = readCompositionGuard()
      const hasChanges =
        guards.map((guard) => guard.hasChanges()).some(Boolean) || composition.pending
      if (hasChanges && !(await confirm())) return false
      if (
        revision.value !== expectedTenantRevision ||
        currentAuthSession() !== expectedSession ||
        !isSharedAuthRevisionCurrent()
      )
        return false
      if (
        guardRevision !== expectedGuardRevision ||
        guards.some((guard, index) => guard.revision() !== draftRevisions[index]) ||
        readCompositionGuard().revision !== composition.revision
      ) {
        onDraftChanged?.()
        return false
      }
      if (options?.beforeCommit) {
        const proceed = await options.beforeCommit()
        if (proceed === false) return false
      }
      setTenantId(next)
      return true
    } catch {
      // 草稿状态或确认过程异常时不能静默丢弃用户输入。
      return false
    } finally {
      tenantSwitchPending.value = false
    }
  }

  return {
    tenantId,
    recentTenantIds,
    revision,
    tenantSwitchPending,
    tenantSwitching,
    tenantSwitchError,
    setTenantId,
    recordRecentTenant,
    setTenantSwitching,
    setTenantSwitchError,
    clearTenantSwitchError,
    registerTenantChangeGuard,
    requestTenantSwitch,
  }
})

registerTenantContextReader((pinia) => {
  const store = useTenantStore(pinia)
  return { tenantId: store.tenantId, revision: store.revision }
})
