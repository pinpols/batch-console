import { watch } from 'vue'
import { useTenantStore } from '@/stores/tenant'
import { logError } from '@/utils/logger'

/**
 * 在组件 setup 时调用 `fn` 一次，并在 `tenant.tenantId` 变化且租户权限核实就绪后再次调用。
 *
 * - 切换期间（`tenant.tenantSwitching === true`）或权限刷新失败待恢复期间
 *   （`tenant.tenantSwitchError != null`）均暂停业务数据重取；
 * - 优先按 `tenant.revision` 去重（兼容无 `revision` 的精简测试桩时退回按 `tenantId`），
 *   确保 A → B（权限失败）→ 返回 A 或回退失败后重试成功时，能够重新拉取一次原租户数据，
 *   避免页面残留空列表。
 */
export function useTenantReload(fn: () => unknown): void {
  const tenant = useTenantStore()
  let lastLoadedKey: string | null = null

  watch(
    () =>
      [
        tenant.tenantId,
        tenant.revision,
        tenant.tenantSwitching,
        Boolean(tenant.tenantSwitchError),
      ] as const,
    ([tenantId, revision, switching, hasAuthError]) => {
      if (!tenantId || switching || hasAuthError) return
      const loadKey = typeof revision === 'number' ? `rev:${revision}` : `id:${tenantId}`
      if (lastLoadedKey === loadKey) return
      lastLoadedKey = loadKey

      const onErr = (e: unknown) =>
        logError(`useTenantReload load failed: ${e instanceof Error ? e.message : String(e)}`, {
          kind: 'tenantReload',
        })
      try {
        const ret = fn() as PromiseLike<unknown> | null | undefined
        if (ret && typeof ret.then === 'function') {
          void Promise.resolve(ret).catch(onErr)
        }
      } catch (e) {
        onErr(e)
      }
    },
    { immediate: true },
  )
}
