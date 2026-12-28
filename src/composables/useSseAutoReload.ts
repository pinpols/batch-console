import {
  computed,
  getCurrentInstance,
  onActivated,
  onDeactivated,
  onScopeDispose,
  readonly,
  ref,
  watch,
  type DeepReadonly,
  type Ref,
  type WatchSource,
} from 'vue'
import { ElMessage } from 'element-plus'
import { createSseStream } from '@/api/stream'
import {
  cancelTaskPhaseForCurrentPath,
  currentTaskPath,
  finishTaskPhaseForCurrentPath,
  startTaskPhaseForCurrentPath,
} from '@/utils/taskPerformance'
import { i18n } from '@/locales'
import { useAuthStore } from '@/stores/auth'
import { useTenantStore } from '@/stores/tenant'

function tryUseTenantStore(): ReturnType<typeof useTenantStore> | null {
  try {
    return useTenantStore()
  } catch {
    return null
  }
}

type SseStreamType = Parameters<typeof createSseStream>[0]

/**
 * 后端对部分实时流限定角色（与各 *RealtimeController 的 @PreAuthorize 一致）：
 * 告警、Worker 为平台或租户管理员，工作流运行列表仅平台管理员。其他角色连上只会反复 403，
 * 这里不开流，直接退回手动刷新；未列出的域对所有控制台角色开放。
 */
const STREAM_ROLES: Partial<Record<SseStreamType, readonly string[]>> = {
  alerts: ['ROLE_ADMIN', 'ROLE_TENANT_ADMIN'],
  workers: ['ROLE_ADMIN', 'ROLE_TENANT_ADMIN'],
  'workflow-runs': ['ROLE_ADMIN'],
}

/**
 * 实时连接状态,供 LiveStatusBadge 展示:
 * - `connecting` 正在建立流(初始 / scope 切换)
 * - `live` 流已建立,数据实时推送
 * - `reconnecting` 流断开,指数退避自愈中
 * - `polling` 自愈到上限放弃,已退回手动刷新
 */
export type SseConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'polling'

export interface UseSseAutoReloadHandle {
  /** 实时连接状态(只读响应式)。 */
  status: DeepReadonly<Ref<SseConnectionStatus>>
  /** 最近一次数据刷新的时间戳(epoch ms),null 表示尚未刷新。 */
  lastRefreshedAt: DeepReadonly<Ref<number | null>>
  /** 由调用方在手动 / 初始加载完成后调用,刷新 “X 秒前更新” 计时。 */
  markRefreshed: () => void
}

export interface UseSseAutoReloadOptions {
  /** SSE 接入的后端域,对应 `/api/console/stream/{domain}/events` 或 `/api/console/{domain}/events` */
  domain: SseStreamType
  /** 收到事件后重新加载；返回 false 表示未完成有效刷新，不更新时间。 */
  reload: () => void | boolean | Promise<void | boolean>
  /** 当该 watch 源变化时,关闭旧流并以新值重开(常用于 tenantId)。 */
  scope?: WatchSource<unknown>
  /** 去抖窗口(毫秒)。事件密集时在窗口内只触发一次 reload。默认 800ms。 */
  debounceMs?: number
  /** 是否启用。默认 true;传 ref 则运行期生效(false→关流,true→重开)。 */
  enabled?: Ref<boolean> | boolean
  /**
   * 连接失败(ticket 获取 / EventSource onerror)的最大重试次数。
   * 达到上限后停止并调用 `onFallback`。默认 5。
   */
  maxRetries?: number
  /**
   * 到达 maxRetries 仍未恢复时调用(仅触发一次)。
   * 不传则使用默认行为:弹一次 `ElMessage.warning('实时推送暂不可用,请手动刷新')`。
   * 传 `null` 禁用默认行为(完全静默)。
   */
  onFallback?: (() => void) | null
}

function httpStatusOf(error: unknown): number | undefined {
  const status = (error as { response?: { status?: unknown } })?.response?.status
  return typeof status === 'number' ? status : undefined
}

/**
 * 订阅后端 SSE 流并在收到事件时去抖刷新列表。
 * 适用场景:告警、Worker、Workflow 运行、Outbox 等 view 原本靠轮询,
 * 接 SSE 后可几乎实时更新。
 *
 * 关键设计:
 * - **KeepAlive 感知**:DefaultLayout 用 KeepAlive 缓存了 20 个 view 实例。如果只
 *   靠 onScopeDispose,SSE 永远不会在切走时关闭 → 8+ 个 SSE view 切完会撞上
 *   浏览器同源连接上限(HTTP/1.1 ≈ 6),后续请求堆积卡死。
 *   用 onActivated/onDeactivated 在 view 切走/回来时关流/重开。真正销毁(KeepAlive
 *   evict 或非 KeepAlive 路径)走 onScopeDispose 兜底。
 * - **generation guard**:tenantId/scope 快速切换时,旧 ticket/鉴权失败返回后不会污染当前连接代次。
 * - **指数退避自愈**:网络抖动后 SSE onerror → 自动换新 ticket 重连,1s/2s/4s/8s/16s(封顶 30s)。
 *   由于后端 ticket 一次性 + 5min 过期,浏览器原生 EventSource 重连机制用不了(会携带旧 ticket 必 401),
 *   这里必须 `es.close()` + 手动 fetch 新 ticket。
 * - **maxRetries 后 onFallback**:让调用方有机会开启 setInterval 兜底或提示用户。
 *
 * 使用示例:
 * ```ts
 * useSseAutoReload({ domain: 'alerts', reload: load, scope: () => tenant.tenantId })
 * ```
 */
export function useSseAutoReload(options: UseSseAutoReloadOptions): UseSseAutoReloadHandle {
  const { domain, reload, scope, debounceMs = 800, maxRetries = 5 } = options

  const status = ref<SseConnectionStatus>('connecting')
  const lastRefreshedAt = ref<number | null>(null)
  function markRefreshed() {
    lastRefreshedAt.value = Date.now()
  }

  const STABLE_CONNECTION_MS = 10_000

  let sse: EventSource | null = null
  let reloadTimer: ReturnType<typeof setTimeout> | null = null
  let reopenTimer: ReturnType<typeof setTimeout> | null = null
  let stableTimer: ReturnType<typeof setTimeout> | null = null
  let stableResetSettled = false
  let generation = 0
  let retries = 0
  let fallbackNotified = false
  let hadDisconnect = false
  let authDegraded = false
  let resyncTaskPath = ''
  /** KeepAlive 激活态;deactivate 时为 false,期间 maybeOpen() 会跳过。 */
  let isActive = true

  const auth = useAuthStore()
  const tenant = tryUseTenantStore()
  const isTenantReady = computed(() => !tenant?.tenantSwitching && !tenant?.tenantSwitchError)
  const canSubscribe = computed(() => {
    const roles = STREAM_ROLES[domain]
    return !roles || roles.some((role) => auth.hasPermission(role))
  })
  function roleAllowed(): boolean {
    return canSubscribe.value
  }

  function isEnabled(): boolean {
    const e = options.enabled
    if (e == null) return true
    return typeof e === 'boolean' ? e : e.value
  }

  function resetRetryState() {
    retries = 0
    fallbackNotified = false
    authDegraded = false
  }

  function beginDisconnectMetric() {
    if (!resyncTaskPath) resyncTaskPath = currentTaskPath()
    startTaskPhaseForCurrentPath('disconnect-resync', resyncTaskPath)
  }

  function finishDisconnectMetric(outcome: 'success' | 'failure') {
    if (!resyncTaskPath) return
    finishTaskPhaseForCurrentPath('disconnect-resync', outcome, resyncTaskPath)
    resyncTaskPath = ''
  }

  function cancelDisconnectMetric() {
    if (!resyncTaskPath) return
    cancelTaskPhaseForCurrentPath('disconnect-resync', resyncTaskPath)
    resyncTaskPath = ''
  }

  /** scope(常为 tenantId)为空时不开流:空 tenantId 的 events 请求会被 BE 拒为 5xx/400。 */
  function scopeEmpty(): boolean {
    if (!scope) return false
    const v =
      typeof scope === 'function' ? (scope as () => unknown)() : (scope as { value: unknown }).value
    return v == null || v === ''
  }

  function runReload(capturedGeneration: number) {
    if (!isTenantReady.value) return
    void Promise.resolve()
      .then(reload)
      .then((result) => {
        if (capturedGeneration === generation && isTenantReady.value && result !== false) {
          markRefreshed()
        }
      })
      .catch(() => {
        // 错误态由页面负责展示；刷新失败不更新成功时间，也不产生未处理拒绝。
      })
  }

  function schedule() {
    if (reloadTimer) return
    reloadTimer = setTimeout(() => {
      reloadTimer = null
      runReload(generation)
    }, debounceMs)
  }

  function clearStableTimer() {
    if (stableTimer) {
      clearTimeout(stableTimer)
      stableTimer = null
    }
    stableResetSettled = false
  }

  function markLive(capturedGen: number) {
    if (capturedGen !== generation || !isEnabled() || !roleAllowed()) return
    const shouldCatchUp = hadDisconnect
    hadDisconnect = false
    status.value = 'live'
    // 连接刚建立时先不清零重试计数：若 open 后立即断开仍按累计退避直到上限，
    // 只有同一连接持续稳定一段时间后才重置一次退避和 fallback 提示状态；
    // 稳定期内持续收到事件不能反复推迟计时器，否则高频流永远无法清零重试计数。
    if (!stableResetSettled && stableTimer === null) {
      stableTimer = setTimeout(() => {
        stableTimer = null
        if (capturedGen !== generation) return
        stableResetSettled = true
        retries = 0
        fallbackNotified = false
      }, STABLE_CONNECTION_MS)
    }
    // 断线重连成功后补拉一次当前范围数据，避免离线期间错过的事件导致页面长期停留旧快照
    if (shouldCatchUp) {
      finishDisconnectMetric('success')
      runReload(capturedGen)
    }
  }

  function clearReopenTimer() {
    if (reopenTimer) {
      clearTimeout(reopenTimer)
      reopenTimer = null
    }
  }

  function close() {
    generation++
    clearReopenTimer()
    clearStableTimer()
    if (sse) {
      sse.close()
      sse = null
    }
    if (reloadTimer) {
      clearTimeout(reloadTimer)
      reloadTimer = null
    }
  }

  function fireFallback() {
    status.value = 'polling'
    if (fallbackNotified) return
    fallbackNotified = true
    if (options.onFallback === null) return // 显式禁用默认行为
    if (options.onFallback) {
      options.onFallback()
    } else {
      ElMessage.warning({
        message: i18n.global.t('commonAction.sseUnavailable'),
        duration: 5_000,
        showClose: true,
      })
    }
  }

  function scheduleReopen(capturedGen: number) {
    if (capturedGen !== generation) return // 已被 close/切换作废
    clearStableTimer()
    hadDisconnect = true
    beginDisconnectMetric()
    if (retries >= maxRetries) {
      finishDisconnectMetric('failure')
      fireFallback()
      return
    }
    status.value = 'reconnecting'
    clearReopenTimer()
    const delay = Math.min(30_000, 1_000 * 2 ** retries)
    retries += 1
    reopenTimer = setTimeout(() => {
      reopenTimer = null
      void open()
    }, delay)
  }

  async function open() {
    close()
    if (!isEnabled()) {
      status.value = 'polling'
      return
    }
    if (scopeEmpty()) return
    if (!roleAllowed()) {
      // 无权订阅：不请求票据、不重试，状态直接显示为手动刷新
      status.value = 'polling'
      return
    }
    if (status.value !== 'reconnecting') status.value = 'connecting'
    const my = generation
    try {
      const es = await createSseStream(
        domain,
        () => {
          markLive(my)
          schedule()
        },
        () => scheduleReopen(my),
        () => markLive(my),
      )
      if (my !== generation) {
        es.close()
        return
      }
      sse = es
      // 仅当 EventSource 已就绪（readyState === 1）时立即标 live；建连中等待 onopen/ready 再重置退避
      if (es.readyState === 1) {
        markLive(my)
      }
    } catch (err) {
      // 旧 scope/连接代次的换票异常不得改写当前租户的状态或降级标记。
      if (my !== generation) return
      // 无实时流权限时直接降级。继续指数重试只会重复打 401/403 ticket 接口,
      // 普通列表页依然可以通过手动刷新正常使用。
      const errStatus = httpStatusOf(err)
      if (errStatus === 401 || errStatus === 403) {
        finishDisconnectMetric('failure')
        authDegraded = true
        fireFallback()
        return
      }
      scheduleReopen(my)
    }
  }

  /** 仅当 KeepAlive 激活态且租户权限已就绪时才开流。 */
  function maybeOpen() {
    if (!isActive || !isTenantReady.value) {
      close()
      return
    }
    void open()
  }

  if (scope) {
    watch(
      scope,
      () => {
        // 切换租户范围时立即清除上一租户的「刚刚更新」时间戳，避免旧时间残留
        lastRefreshedAt.value = null
        cancelDisconnectMetric()
        resetRetryState()
        hadDisconnect = false
        maybeOpen()
      },
      { immediate: true },
    )
  } else {
    maybeOpen()
  }

  // 租户切换中或权限刷新失败期间暂停实时流与自动重拉；权限就绪后再重新建立连接（不触发额外首查，避免与 useTenantReload 重复）
  watch(isTenantReady, (ready) => {
    if (!ready) {
      cancelDisconnectMetric()
      close()
      return
    }
    resetRetryState()
    hadDisconnect = false
    maybeOpen()
  })

  // 响应式权限监听：运行期撤权立刻关流并切回手动刷新，恢复权限后重开并补拉一次
  watch(canSubscribe, (allowed) => {
    if (!allowed) {
      cancelDisconnectMetric()
      close()
      status.value = 'polling'
      return
    }
    resetRetryState()
    hadDisconnect = true
    maybeOpen()
  })

  // enabled 运行期响应:false → 关流并更新状态,true → 重置重试并重开
  const enabledSource = options.enabled
  if (enabledSource != null && typeof enabledSource !== 'boolean') {
    watch(enabledSource, (on) => {
      if (on) {
        resetRetryState()
        maybeOpen()
      } else {
        cancelDisconnectMetric()
        close()
        status.value = 'polling'
      }
    })
  }

  // 浏览器网络恢复时，对非鉴权降级的当前有效范围尝试重连一次
  const onBrowserOnline = () => {
    if (!isActive || !isEnabled() || scopeEmpty() || !roleAllowed() || authDegraded) return
    if (status.value !== 'polling') return
    retries = Math.max(0, maxRetries - 1)
    fallbackNotified = false
    hadDisconnect = true
    beginDisconnectMetric()
    maybeOpen()
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('online', onBrowserOnline)
  }

  // KeepAlive 生命周期:被缓存(deactivate)立刻关流释放浏览器连接配额;
  // 重新激活时按当前 scope 重开。getCurrentInstance 防止在 effectScope 测试场景下报错。
  if (getCurrentInstance()) {
    onDeactivated(() => {
      isActive = false
      cancelDisconnectMetric()
      close()
    })
    onActivated(() => {
      // 首次 onActivated 紧跟 setup,此时 isActive 已经是 true 且 setup 期 maybeOpen
      // 已开过流;条件分支跳过避免双开。后续从 deactivated 回来才走重开。
      if (isActive) return
      isActive = true
      resetRetryState()
      maybeOpen()
    })
  }

  // onScopeDispose 在组件内会随卸载自动触发，在独立 effectScope 中也可用于测试。
  onScopeDispose(() => {
    cancelDisconnectMetric()
    close()
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('online', onBrowserOnline)
    }
  })

  return {
    status: readonly(status),
    lastRefreshedAt: readonly(lastRefreshedAt),
    markRefreshed,
  }
}
