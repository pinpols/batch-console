import { onMounted, onUnmounted } from 'vue'
import { getMaintenanceStatus } from '@/api/system.maintenance'
import { getSystemStatus } from '@/api/system.status'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { readActiveTenantId } from '@/utils/tenantContext'

/**
 * 启动时 + 30s 轮询拉平台服务状态（含维护态与各组件健康态），写入 appStore。
 *
 * - 登录态下优先调用聚合接口 GET /api/console/system/status，一次同步维护态与组件矩阵；
 *   若接口返回 401/403/404 或未登录（如独立维护页），回退调用公开端点 /api/console/system/maintenance。
 * - 同时被 axios 503 拦截器写入(对端进入维护期的瞬时反馈)
 * - 退出维护期靠这里的轮询发现 enabled=false → banner 自动消失
 * - 失败静默(`_silent: true`),不污染错误 toast
 *
 * 在 App.vue / 顶层布局调用一次即可,SSR 安全(只在 onMounted 启动)。
 */
export function useMaintenancePolling(
  normalIntervalMs = 30_000,
  maintenanceIntervalMs = 10_000,
): void {
  const app = useAppStore()
  const auth = useAuthStore()
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = false

  function schedule() {
    if (stopped) return
    const delay = app.maintenance.enabled
      ? app.maintenance.active
        ? maintenanceIntervalMs
        : Math.min(5_000, maintenanceIntervalMs)
      : normalIntervalMs
    timer = setTimeout(() => void poll(), delay)
  }

  async function poll() {
    try {
      const canPollSystemStatus =
        Boolean(auth.isLoggedIn) && typeof app.setSystemStatus === 'function'
      if (canPollSystemStatus) {
        try {
          const snapshot = await getSystemStatus({
            tenantId: readActiveTenantId() || undefined,
            silent: true,
          })
          if (stopped) return
          app.setSystemStatus(snapshot)
          app.setMaintenance({
            ...snapshot.maintenance,
            adminBypass: snapshot.maintenance.active && auth.hasPermission('ROLE_ADMIN'),
            lastSyncedAt: new Date().toISOString(),
            syncError: null,
            isStale: false,
          })
          return
        } catch (statusError) {
          if (stopped) return
          const httpStatus = (statusError as { response?: { status?: number } })?.response?.status
          if (httpStatus !== 401 && httpStatus !== 403 && httpStatus !== 404) {
            throw statusError
          }
          // 鉴权态切换或旧后端缺少 /system/status 时回退至公开维护端点
        }
      }

      const s = await getMaintenanceStatus()
      if (stopped) return
      app.setMaintenance({
        ...s,
        adminBypass: s.active && auth.hasPermission('ROLE_ADMIN'),
        lastSyncedAt: new Date().toISOString(),
        syncError: null,
        isStale: false,
      })
    } catch (error) {
      if (stopped) return
      const last = app.maintenance.lastSyncedAt
      const staleAfterMs = Math.max(normalIntervalMs * 2, 60_000)
      const syncError = error instanceof Error ? error.message : String(error)
      let isStale = !last
      if (last) {
        const observedAtMs = Date.now()
        const lastSyncedAtMs = Date.parse(last)
        const elapsedSinceSyncMs = observedAtMs - lastSyncedAtMs
        isStale = elapsedSinceSyncMs > staleAfterMs
      }
      app.setMaintenance({
        syncError,
        isStale,
      })
      app.setSystemStatusError?.(syncError)
    } finally {
      schedule()
    }
  }

  onMounted(() => {
    void poll()
  })
  onUnmounted(() => {
    stopped = true
    if (timer) clearTimeout(timer)
  })
}
